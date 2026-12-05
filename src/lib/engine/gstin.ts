export interface GstinCheckResult {
  valid: boolean;
  reason: "OK" | "FORMAT_REGEX_MISMATCH" | "INVALID_CHAR" | "CHECKSUM_MISMATCH";
  expectedCheckDigit: string | null;
  actualCheckDigit: string | null;
  stateCode: string | null;
  stateName: string | null;
}

const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const STATE_NAMES: Record<string, string> = {
  "07": "Delhi",
  "24": "Gujarat",
  "27": "Maharashtra",
  "29": "Karnataka",
  "33": "Tamil Nadu",
  "36": "Telangana",
};

/**
 * Validates a 15-character Indian GSTIN using regex structure and official Base-36 Mod-36 checksum.
 */
export function validateGstinMod36(rawGstin: string): GstinCheckResult {
  const gstin = String(rawGstin || "").trim().toUpperCase();
  const stateCode = gstin.length >= 2 ? gstin.slice(0, 2) : null;
  const stateName = stateCode ? STATE_NAMES[stateCode] ?? `State ${stateCode}` : null;

  if (!GSTIN_REGEX.test(gstin)) {
    return {
      valid: false,
      reason: "FORMAT_REGEX_MISMATCH",
      expectedCheckDigit: null,
      actualCheckDigit: gstin[14] ?? null,
      stateCode,
      stateName,
    };
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARSET.indexOf(gstin[i]);
    if (codePoint < 0) {
      return {
        valid: false,
        reason: "INVALID_CHAR",
        expectedCheckDigit: null,
        actualCheckDigit: gstin[14],
        stateCode,
        stateName,
      };
    }
    const factor = i % 2 === 0 ? 1 : 2;
    const prod = codePoint * factor;
    sum += Math.floor(prod / 36) + (prod % 36);
  }

  const checkVal = (36 - (sum % 36)) % 36;
  const expected = GSTIN_CHARSET[checkVal];
  const actual = gstin[14];

  return {
    valid: actual === expected,
    reason: actual === expected ? "OK" : "CHECKSUM_MISMATCH",
    expectedCheckDigit: expected,
    actualCheckDigit: actual,
    stateCode,
    stateName,
  };
}

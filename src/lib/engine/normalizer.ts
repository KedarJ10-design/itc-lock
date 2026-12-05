export interface NormalizedInvoiceNo {
  raw: string;
  canonicalAlnum: string;
  stripped: string;
  trailingToken: string;
}

export function normalizeInvoiceNo(raw: string): NormalizedInvoiceNo {
  const upper = String(raw || "").trim().toUpperCase();
  const stripped = upper
    .replace(/\b(?:INV|BILL|TAX|GST|FY|2026-27|26-27|2025-26|25-26)\b/g, "")
    .replace(/[^A-Z0-9]/g, "");
  const canonicalAlnum = upper.replace(/[^A-Z0-9]/g, "");
  const trailingMatch = upper.match(/(\d+)$/);
  const trailingToken = trailingMatch
    ? String(parseInt(trailingMatch[1], 10))
    : stripped || canonicalAlnum;

  return { raw: upper, canonicalAlnum, stripped, trailingToken };
}

export function toPaise(rupees: number): number {
  return Math.round(Number(rupees || 0) * 100);
}

export function toRupees(paise: number): number {
  return Math.round(Number(paise || 0)) / 100;
}

export function formatINR(rupees: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function formatINRFromPaise(paise: number): string {
  return formatINR(toRupees(paise));
}

export function dmyToIso(dmy: string): string {
  const m = String(dmy || "").trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dmy || "").trim())) return String(dmy).trim();
  return new Date().toISOString().slice(0, 10);
}

export function isoToUtcMs(isoOrDmy: string): number {
  const iso = dmyToIso(isoOrDmy);
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(isoDate: string, days: number): string {
  const ms = isoToUtcMs(isoDate) + days * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

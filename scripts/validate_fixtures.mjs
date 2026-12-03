import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const TOLERANCE_PAISE = 100; // ±₹1.00

function validateGstinMod36(gstin) {
  if (typeof gstin !== "string" || !GSTIN_REGEX.test(gstin)) {
    return { valid: false, reason: "FORMAT_REGEX_MISMATCH", expected: null, actual: null };
  }
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARSET.indexOf(gstin[i]);
    if (codePoint < 0) {
      return { valid: false, reason: "INVALID_CHAR", expected: null, actual: gstin[14] };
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
    expected,
    actual,
  };
}

function toPaise(rupees) {
  return Math.round(Number(rupees) * 100);
}

function toRupees(paise) {
  return Math.round(paise) / 100;
}

function normalizeInvoiceNo(raw) {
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

function parseDmyDate(dmy) {
  const m = String(dmy || "").match(/^(\d{2})-(\d{2})-(\d{4})$/);
  assert(m, `Invalid DD-MM-YYYY date: ${dmy}`);
  return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

function formatIndianCurrencyCheck(amount) {
  return Number(amount).toLocaleString("en-IN");
}

function formatIndianCurrencyDecimal(amount) {
  return Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertBoundedMatch(haystack, needle, message) {
  const re = new RegExp(`(?<![0-9A-Za-z,])${escapeRegExp(needle)}(?![0-9A-Za-z])`);
  assert(re.test(haystack), message);
}

function parseSampleInvoices() {
  const dir = path.join(ROOT_DIR, "fixtures", "sample_invoices");
  const expectedFiles = [
    "01_sahyadri_exact_match.html",
    "02_deccan_unfiled_36k.html",
    "03_pimpri_format_drift_042.html",
    "04_bengaluru_tax_head_swap.html",
    "05_chakan_b2c_wrong_gstin_28k.html",
  ];

  const invoices = [];
  for (const filename of expectedFiles) {
    const filePath = path.join(dir, filename);
    assert(fs.existsSync(filePath), `Missing sample invoice HTML: ${filePath}`);
    const html = fs.readFileSync(filePath, "utf8");
    const match = html.match(
      /<script\s+type="application\/json"\s+id="invoice-metadata">\s*([\s\S]*?)\s*<\/script>/i
    );
    assert(match, `Missing <script id="invoice-metadata"> in ${filename}`);
    const meta = JSON.parse(match[1]);

    // Verify visible HTML body (stripping <head>, <style>, <script>) agrees with embedded JSON metadata
    const bodyHtml = html
      .replace(/<head[\s\S]*?<\/head>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ");
    const visibleText = bodyHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    assertBoundedMatch(
      visibleText,
      meta.invoiceNumber,
      `${filename}: visible HTML missing invoiceNumber ${meta.invoiceNumber}`
    );
    assertBoundedMatch(
      visibleText,
      meta.invoiceDate,
      `${filename}: visible HTML missing invoiceDate ${meta.invoiceDate}`
    );
    assertBoundedMatch(
      visibleText,
      meta.supplierGstin,
      `${filename}: visible HTML missing supplierGstin ${meta.supplierGstin}`
    );
    assertBoundedMatch(
      visibleText,
      meta.buyerGstin,
      `${filename}: visible HTML missing buyerGstin ${meta.buyerGstin}`
    );
    assertBoundedMatch(
      visibleText,
      meta.hsn,
      `${filename}: visible HTML missing hsn ${meta.hsn}`
    );
    assert(
      new RegExp(`Place of Supply:\\s*[^(]*\\(${escapeRegExp(meta.placeOfSupply)}\\)`).test(visibleText),
      `${filename}: visible HTML missing placeOfSupply (${meta.placeOfSupply})`
    );

    const fmtTaxable = formatIndianCurrencyDecimal(meta.taxableValue);
    const fmtCgst = formatIndianCurrencyDecimal(meta.cgst);
    const fmtSgst = formatIndianCurrencyDecimal(meta.sgst);
    const fmtIgst = formatIndianCurrencyDecimal(meta.igst);
    const fmtTotal = formatIndianCurrencyDecimal(meta.totalAmount);

    assertBoundedMatch(
      visibleText,
      fmtTaxable,
      `${filename}: visible HTML missing formatted taxableValue ${fmtTaxable}`
    );
    assertBoundedMatch(
      visibleText,
      fmtCgst,
      `${filename}: visible HTML missing formatted cgst ${fmtCgst}`
    );
    assertBoundedMatch(
      visibleText,
      fmtSgst,
      `${filename}: visible HTML missing formatted sgst ${fmtSgst}`
    );
    assertBoundedMatch(
      visibleText,
      fmtIgst,
      `${filename}: visible HTML missing formatted igst ${fmtIgst}`
    );
    assertBoundedMatch(
      visibleText,
      formatIndianCurrencyCheck(meta.totalAmount),
      `${filename}: visible HTML missing formatted totalAmount ${formatIndianCurrencyCheck(meta.totalAmount)}`
    );

    // Verify totals block & line-item table row individually so partial edits cannot hide behind another table
    const totalsMatch = bodyHtml.match(/<div\s+class="totals">([\s\S]*?)<\/div>/i);
    assert(totalsMatch, `${filename}: missing .totals block in visible HTML`);
    const totalsText = totalsMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    assert(
      new RegExp(`Taxable Value\\s*₹${escapeRegExp(fmtTaxable)}(?![0-9])`).test(totalsText),
      `${filename}: totals block missing Taxable Value ₹${fmtTaxable}`
    );
    assert(
      new RegExp(`CGST\\s*@\\s*\\d+%\\s*₹${escapeRegExp(fmtCgst)}(?![0-9])`).test(totalsText),
      `${filename}: totals block missing CGST ₹${fmtCgst}`
    );
    assert(
      new RegExp(`SGST\\s*@\\s*\\d+%\\s*₹${escapeRegExp(fmtSgst)}(?![0-9])`).test(totalsText),
      `${filename}: totals block missing SGST ₹${fmtSgst}`
    );
    assert(
      new RegExp(`IGST\\s*@\\s*\\d+%\\s*₹${escapeRegExp(fmtIgst)}(?![0-9])`).test(totalsText),
      `${filename}: totals block missing IGST ₹${fmtIgst}`
    );
    assert(
      new RegExp(`Total Invoice Value\\s*₹${escapeRegExp(fmtTotal)}(?![0-9])`).test(totalsText),
      `${filename}: totals block missing Total Invoice Value ₹${fmtTotal}`
    );

    const tbodyMatch = bodyHtml.match(/<tbody>([\s\S]*?)<\/tbody>/i);
    assert(tbodyMatch, `${filename}: missing <tbody> line-items block in visible HTML`);
    const tbodyText = tbodyMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    for (const [field, val] of [
      ["hsn", meta.hsn],
      ["taxableValue", fmtTaxable],
      ["cgst", fmtCgst],
      ["sgst", fmtSgst],
      ["igst", fmtIgst],
      ["totalAmount", fmtTotal],
    ]) {
      assertBoundedMatch(
        tbodyText,
        val,
        `${filename}: line-item table missing ${field} ${val}`
      );
    }

    // Verify GSTINs via Base-36 Mod-36 checksum
    for (const [label, g] of [
      ["supplierGstin", meta.supplierGstin],
      ["buyerGstin", meta.buyerGstin],
      ...(meta.filedUnderGstinOrType && GSTIN_REGEX.test(meta.filedUnderGstinOrType)
        ? [["filedUnderGstinOrType", meta.filedUnderGstinOrType]]
        : []),
    ]) {
      const check = validateGstinMod36(g);
      assert(check.valid, `${filename} ${label} (${g}) failed Mod-36 checksum: ${JSON.stringify(check)}`);
    }

    // Verify invoice math internally
    assert.equal(
      toPaise(meta.cgst) + toPaise(meta.sgst) + toPaise(meta.igst) + toPaise(meta.cess),
      toPaise(meta.totalGst),
      `${filename}: tax heads do not sum to totalGst`
    );
    assert.equal(
      toPaise(meta.taxableValue) + toPaise(meta.totalGst),
      toPaise(meta.totalAmount),
      `${filename}: taxableValue + totalGst !== totalAmount`
    );

    invoices.push({ filename, ...meta });
  }
  return invoices;
}

function validateGstr2bFile(relPath, expectedBuyerGstin, expectedRtnprd) {
  const fullPath = path.join(ROOT_DIR, relPath);
  assert(fs.existsSync(fullPath), `Missing GSTR-2B fixture: ${fullPath}`);
  const payload = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  const data = payload.data;
  assert(data, `${relPath}: missing top-level data object`);
  assert.equal(data.gstin, expectedBuyerGstin, `${relPath}: buyer gstin mismatch`);
  assert.equal(data.rtnprd, expectedRtnprd, `${relPath}: rtnprd mismatch`);
  assert(Array.isArray(data.docdata?.b2b), `${relPath}: missing docdata.b2b array`);

  const buyerCheck = validateGstinMod36(data.gstin);
  assert(buyerCheck.valid, `${relPath}: buyer GSTIN failed Mod-36 checksum`);

  const avlSum = { txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
  const unavlSum = { txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };

  const entries = [];
  for (const supplier of data.docdata.b2b) {
    const supCheck = validateGstinMod36(supplier.ctin);
    assert(supCheck.valid, `${relPath}: supplier ctin ${supplier.ctin} failed Mod-36 checksum`);
    assert(Array.isArray(supplier.inv) && supplier.inv.length > 0, `${relPath}: ${supplier.ctin} has empty inv[]`);

    for (const inv of supplier.inv) {
      const invDate = inv.dt ?? inv.idt;
      const itcAvl = inv.itcavl ?? inv.itc_avl;
      assert(invDate, `${relPath}: missing dt/idt on ${inv.inum}`);
      assert(itcAvl === "Y" || itcAvl === "N", `${relPath}: invalid itcavl on ${inv.inum}`);

      const computedVal = inv.txval + inv.igst + inv.cgst + inv.sgst + (inv.cess || 0);
      assert.equal(computedVal, inv.val, `${relPath}: ${inv.inum} line taxes + txval !== val`);

      if (Array.isArray(inv.items)) {
        const itemSum = inv.items.reduce(
          (acc, it) => ({
            txval: acc.txval + it.txval,
            igst: acc.igst + it.igst,
            cgst: acc.cgst + it.cgst,
            sgst: acc.sgst + it.sgst,
            cess: acc.cess + (it.cess || 0),
          }),
          { txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 }
        );
        assert.deepEqual(
          itemSum,
          { txval: inv.txval, igst: inv.igst, cgst: inv.cgst, sgst: inv.sgst, cess: inv.cess || 0 },
          `${relPath}: ${inv.inum} items[] sum mismatch`
        );
      }

      const targetSum = itcAvl === "Y" ? avlSum : unavlSum;
      targetSum.txval += inv.txval;
      targetSum.igst += inv.igst;
      targetSum.cgst += inv.cgst;
      targetSum.sgst += inv.sgst;
      targetSum.cess += inv.cess || 0;

      entries.push({
        ctin: supplier.ctin,
        trdnm: supplier.trdnm,
        supprd: supplier.supprd,
        supfildt: supplier.supfildt,
        inum: inv.inum,
        norm: normalizeInvoiceNo(inv.inum),
        dt: invDate,
        val: inv.val,
        pos: inv.pos,
        itcavl: itcAvl,
        rsn: inv.rsn || "",
        txval: inv.txval,
        igst: inv.igst,
        cgst: inv.cgst,
        sgst: inv.sgst,
        cess: inv.cess || 0,
      });
    }
  }

  const summAvl = data.itcsumm?.itcavl?.nonrevsup?.b2b;
  const summUnavl = data.itcsumm?.itcunavl?.nonrevsup?.b2b;
  assert(summAvl, `${relPath}: missing itcsumm.itcavl.nonrevsup.b2b`);
  assert(summUnavl, `${relPath}: missing itcsumm.itcunavl.nonrevsup.b2b`);
  assert.deepEqual(
    summAvl,
    avlSum,
    `${relPath}: itcsumm.itcavl does not equal exact itcavl="Y" b2b[].inv[] sums`
  );
  assert.deepEqual(
    summUnavl,
    unavlSum,
    `${relPath}: itcsumm.itcunavl does not equal exact itcavl="N" b2b[].inv[] sums`
  );

  return { data, entries, itcsumm: { itcavl: summAvl, itcunavl: summUnavl } };
}

function reconcileInvoices(invoices, gstr2bEntries) {
  let clearedPaise = 0;
  let blockedPaise = 0;
  let unfiledBlockedPaise = 0;
  let taxHeadSwapBlockedPaise = 0;
  let b2cBlockedPaise = 0;

  const results = invoices.map((bill) => {
    const billNorm = normalizeInvoiceNo(bill.invoiceNumber);
    const billDateMs = parseDmyDate(bill.invoiceDate);

    // Tier 1: Exact canonical invoice number match for same supplier GSTIN
    let matched = gstr2bEntries.find(
      (e) => e.ctin === bill.supplierGstin && e.norm.canonicalAlnum === billNorm.canonicalAlnum
    );
    let matchTier = matched ? "TIER_1_EXACT" : null;

    // Tier 2: Format-drift soft match (same supplier, trailing numeric token, ±₹1 taxable, ±3 days)
    if (!matched) {
      matched = gstr2bEntries.find((e) => {
        if (e.ctin !== bill.supplierGstin) return false;
        if (e.norm.trailingToken !== billNorm.trailingToken) return false;
        const txDiff = Math.abs(toPaise(bill.taxableValue) - toPaise(e.txval));
        const dayDiff = Math.abs(billDateMs - parseDmyDate(e.dt)) / 86400000;
        return txDiff <= TOLERANCE_PAISE && dayDiff <= 3;
      });
      if (matched) matchTier = "TIER_2_FORMAT_DRIFT";
    }

    const billGstPaise = toPaise(bill.totalGst);
    let status;
    let mismatchCode = null;

    if (!matched) {
      // Missing from Buyer A's GSTR-2B
      if (bill.supplierReportedGstr1Filed && bill.filedUnderGstinOrType !== bill.buyerGstin) {
        status = "FIX_REQUESTED";
        mismatchCode = "B2C_OR_WRONG_GSTIN";
        b2cBlockedPaise += billGstPaise;
      } else {
        status = "GST_HELD";
        mismatchCode = "UNFILED_IN_2B";
        unfiledBlockedPaise += billGstPaise;
      }
      blockedPaise += billGstPaise;
    } else {
      const txDiff = Math.abs(toPaise(bill.taxableValue) - toPaise(matched.txval));
      const valDiff = Math.abs(toPaise(bill.totalAmount) - toPaise(matched.val));
      const cgstDiff = Math.abs(toPaise(bill.cgst) - toPaise(matched.cgst));
      const sgstDiff = Math.abs(toPaise(bill.sgst) - toPaise(matched.sgst));
      const igstDiff = Math.abs(toPaise(bill.igst) - toPaise(matched.igst));
      const totalGst2bPaise = toPaise(matched.cgst + matched.sgst + matched.igst);
      const totalDiff = Math.abs(billGstPaise - totalGst2bPaise);

      if (cgstDiff > TOLERANCE_PAISE || sgstDiff > TOLERANCE_PAISE || igstDiff > TOLERANCE_PAISE || matched.pos !== bill.placeOfSupply) {
        status = "FIX_REQUESTED";
        mismatchCode = "TAX_HEAD_SWAP";
        taxHeadSwapBlockedPaise += billGstPaise;
        blockedPaise += billGstPaise;
      } else if (
        txDiff > TOLERANCE_PAISE ||
        valDiff > TOLERANCE_PAISE ||
        totalDiff > TOLERANCE_PAISE ||
        matched.itcavl !== "Y"
      ) {
        status = "FIX_REQUESTED";
        mismatchCode = "AMOUNT_OR_ITC_INELIGIBLE";
        blockedPaise += billGstPaise;
      } else {
        status = "CLEARED_TO_RELEASE";
        mismatchCode = matchTier === "TIER_2_FORMAT_DRIFT" ? "FORMAT_DRIFT_SOFT_MATCH" : null;
        clearedPaise += billGstPaise;
      }
    }

    return {
      scenarioId: bill.scenarioId,
      invoiceNumber: bill.invoiceNumber,
      supplierGstin: bill.supplierGstin,
      matchedInum: matched ? matched.inum : null,
      status,
      mismatchCode,
      gstRupees: bill.totalGst,
    };
  });

  return {
    results,
    clearedRupees: toRupees(clearedPaise),
    blockedRupees: toRupees(blockedPaise),
    unfiledBlockedRupees: toRupees(unfiledBlockedPaise),
    taxHeadSwapBlockedRupees: toRupees(taxHeadSwapBlockedPaise),
    b2cBlockedRupees: toRupees(b2cBlockedPaise),
  };
}

function main() {
  const BUYER_GSTIN = "27AAKCA1234B1Z8";
  const WRONG_GSTIN = "27AAKCA9999B1Z4";

  assert(validateGstinMod36(BUYER_GSTIN).valid, "Canonical buyer GSTIN invalid");
  assert(validateGstinMod36(WRONG_GSTIN).valid, "Canonical wrong buyer GSTIN invalid");

  const invoices = parseSampleInvoices();
  assert.equal(invoices.length, 5, "Expected exactly 5 sample HTML invoices");

  const totalBase = invoices.reduce((s, x) => s + x.taxableValue, 0);
  const totalGst = invoices.reduce((s, x) => s + x.totalGst, 0);
  const totalGross = invoices.reduce((s, x) => s + x.totalAmount, 0);

  assert.equal(totalBase, 730000, `Expected totalBase=730000, got ${totalBase}`);
  assert.equal(totalGst, 131400, `Expected totalGst=131400, got ${totalGst}`);
  assert.equal(totalGross, 861400, `Expected totalGross=861400, got ${totalGross}`);

  const m1 = validateGstr2bFile("fixtures/gstr2b_month1.json", BUYER_GSTIN, "112026");
  const m2 = validateGstr2bFile("fixtures/gstr2b_month2_resolved.json", BUYER_GSTIN, "122026");

  const reconM1 = reconcileInvoices(invoices, m1.entries);
  const reconM2 = reconcileInvoices(invoices, m2.entries);

  // Verify each scenario's expected state transitions
  for (const inv of invoices) {
    const r1 = reconM1.results.find((r) => r.scenarioId === inv.scenarioId);
    const r2 = reconM2.results.find((r) => r.scenarioId === inv.scenarioId);
    assert.equal(r1.status, inv.expectedMonth1Status, `M1 status mismatch on scenario ${inv.scenarioId}`);
    assert.equal(r2.status, inv.expectedMonth2Status, `M2 status mismatch on scenario ${inv.scenarioId}`);
  }

  // Verify specific deterministic detections
  const s2m1 = reconM1.results.find((r) => r.scenarioId === 2);
  const s2m2 = reconM2.results.find((r) => r.scenarioId === 2);
  assert.equal(s2m1.mismatchCode, "UNFILED_IN_2B");
  assert.equal(s2m2.status, "CLEARED_TO_RELEASE");

  const s3m1 = reconM1.results.find((r) => r.scenarioId === 3);
  assert.equal(s3m1.matchedInum, "42");
  assert.equal(s3m1.mismatchCode, "FORMAT_DRIFT_SOFT_MATCH");

  const s4m1 = reconM1.results.find((r) => r.scenarioId === 4);
  assert.equal(s4m1.mismatchCode, "TAX_HEAD_SWAP");

  const s5m1 = reconM1.results.find((r) => r.scenarioId === 5);
  assert.equal(s5m1.mismatchCode, "B2C_OR_WRONG_GSTIN");

  // Verify canonical Rupee aggregate assertions
  assert.equal(reconM1.clearedRupees, 45000, `Expected m1Cleared=45000, got ${reconM1.clearedRupees}`);
  assert.equal(reconM1.blockedRupees, 86400, `Expected m1Blocked=86400, got ${reconM1.blockedRupees}`);
  assert.equal(reconM1.unfiledBlockedRupees, 36000, `Expected unfiledBlocked=36000, got ${reconM1.unfiledBlockedRupees}`);
  assert.equal(reconM1.taxHeadSwapBlockedRupees, 21600, `Expected taxHeadSwapBlocked=21600, got ${reconM1.taxHeadSwapBlockedRupees}`);
  assert.equal(reconM1.b2cBlockedRupees, 28800, `Expected b2cBlocked=28800, got ${reconM1.b2cBlockedRupees}`);

  assert.equal(reconM2.clearedRupees, 81000, `Expected m2Cleared=81000, got ${reconM2.clearedRupees}`);
  assert.equal(reconM2.blockedRupees, 50400, `Expected m2Blocked=50400, got ${reconM2.blockedRupees}`);

  const unlocked = reconM2.clearedRupees - reconM1.clearedRupees;
  assert.equal(unlocked, 36000, `Expected unlocked=36000, got ${unlocked}`);

  console.log("=== ITC-Lock Fixture & Reconciliation Validation PASSED ===");
  console.log(
    JSON.stringify(
      {
        buyerGstin: BUYER_GSTIN,
        gstinsValidatedMod36: 7,
        invoicesParsed: invoices.length,
        totalBase,
        totalGst,
        totalGross,
        month1: {
          rtnprd: "112026",
          itcsumm: m1.itcsumm,
          m1Cleared: reconM1.clearedRupees,
          m1Blocked: reconM1.blockedRupees,
          unfiledBlocked: reconM1.unfiledBlockedRupees,
          taxHeadSwapBlocked: reconM1.taxHeadSwapBlockedRupees,
          b2cBlocked: reconM1.b2cBlockedRupees,
        },
        month2: {
          rtnprd: "122026",
          itcsumm: m2.itcsumm,
          m2Cleared: reconM2.clearedRupees,
          m2Blocked: reconM2.blockedRupees,
          unlocked,
        },
      },
      null,
      2
    )
  );
}

main();

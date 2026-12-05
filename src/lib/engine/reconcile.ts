import type { DatabaseSync } from "node:sqlite";
import { BUYER_GSTIN } from "@/lib/db";
import { validateGstinMod36 } from "./gstin";
import { dmyToIso, isoToUtcMs, normalizeInvoiceNo, toPaise, toRupees } from "./normalizer";
import { compute180DayTimer, computeVendorScore } from "./timer180";
import type { ImsAction, InvoiceStatus, MismatchImsAnalysis } from "@/lib/types";

const TOLERANCE_PAISE = 100; // ±₹1.00

export interface Gstr2bPayload {
  data: {
    gstin: string;
    rtnprd: string;
    version?: string;
    gendt?: string;
    itcsumm?: unknown;
    docdata: {
      b2b: Array<{
        ctin: string;
        trdnm?: string;
        supprd?: string;
        supfildt?: string;
        inv: Array<{
          inum: string;
          dt?: string;
          idt?: string;
          val: number;
          pos: string;
          rchrg?: string;
          typ?: string;
          itcavl?: string;
          itc_avl?: string;
          rsn?: string;
          txval: number;
          igst: number;
          cgst: number;
          sgst: number;
          cess?: number;
        }>;
      }>;
    };
  };
}

export interface ReconcileSummary {
  returnPeriod: string;
  buyerGstin: string;
  outputGstRupees: number;
  totalInvoicesChecked: number;
  matchedCount: number;
  heldCount: number;
  fixRequestedCount: number;
  clearedCount: number;
  settledCount: number;
  totalItcClearedRupees: number;
  totalItcBlockedRupees: number;
  totalItcUnlockedRupees: number;
  netGstPayableToGovtRupees: number;
  withoutItcLockPayableRupees: number;
  cashProtectedInBuyerBankRupees: number;
  breakdown: {
    unfiledBlockedRupees: number;
    taxHeadSwapBlockedRupees: number;
    b2cBlockedRupees: number;
    otherBlockedRupees: number;
  };
  flaggedInvoiceIds: number[];
}

interface InvoiceRow {
  id: number;
  vendor_id: number;
  buyer_gstin: string;
  raw_invoice_no: string;
  normalized_invoice_no: string;
  trailing_token: string;
  invoice_date: string;
  due_date_180d: string;
  taxable_value_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
  total_gst_paise: number;
  total_invoice_paise: number;
  place_of_supply: string;
  tax_mode: string;
  hsn_summary: string | null;
  supplier_reported_filed: number;
  filed_under_gstin_or_type: string | null;
  status: InvoiceStatus;
  mismatch_code: string | null;
  ims_recommendation: ImsAction;
  vendor_gstin: string;
  vendor_name: string;
}

interface Gstr2bRow {
  id: number;
  return_period: string;
  supplier_gstin: string;
  supplier_name: string | null;
  supplier_filing_date: string | null;
  raw_inum: string;
  normalized_inum: string;
  trailing_token: string;
  dt: string;
  val_paise: number;
  txval_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  cess_paise: number;
  pos: string;
  itcavl: string;
  reason: string | null;
}

export function buildDeterministicImsAnalysis(
  inv: InvoiceRow,
  matched: Gstr2bRow | null,
  mismatchCode: string | null,
  newStatus: InvoiceStatus
): MismatchImsAnalysis {
  const gstRupees = toRupees(inv.total_gst_paise);
  if (newStatus === "CLEARED_TO_RELEASE" || newStatus === "SETTLED") {
    if (mismatchCode === "FORMAT_DRIFT_SOFT_MATCH") {
      return {
        mismatchCategory: "FORMAT_DRIFT",
        rootCauseSummary: `Invoice #${inv.raw_invoice_no} was filed in GSTR-1 by ${inv.vendor_name} as "${matched?.raw_inum}" (trailing token ${inv.trailing_token}), matching taxable value and date within ±₹1 / ±3 days.`,
        buyerCashImpactExplanation: `No ITC loss: deterministic normalizer cleared ₹${gstRupees.toLocaleString("en-IN")} so Buyer A avoids holding a compliant supplier's payment unnecessarily.`,
        imsRecommendedAction: "ACCEPT",
        imsRationale: "Accept in GST IMS; supplier tax liability and place of supply match Buyer A's purchase register.",
        recommendedNextStep: "Safe to release full ₹" + gstRupees.toLocaleString("en-IN") + " GST balance and export UTR.",
        aiSource: "deterministic-fallback",
      };
    }
    return {
      mismatchCategory: "EXACT_MATCH",
      rootCauseSummary: `Exact match found in GSTR-2B (${matched?.raw_inum}) with itcavl="Y" and matching tax heads.`,
      buyerCashImpactExplanation: `Full ₹${gstRupees.toLocaleString("en-IN")} Input Tax Credit is verified to offset Customer C Output GST.`,
      imsRecommendedAction: "ACCEPT",
      imsRationale: "Accept invoice in GST IMS to lock eligible ITC into GSTR-3B.",
      recommendedNextStep: "Disburse retained GST balance and record NEFT/UPI UTR.",
      aiSource: "deterministic-fallback",
    };
  }

  if (mismatchCode === "UNFILED_IN_2B") {
    return {
      mismatchCategory: "UNFILED_VENDOR",
      rootCauseSummary: `${inv.vendor_name} (${inv.vendor_gstin}) has not filed invoice ${inv.raw_invoice_no} in GSTR-1 for this return period, so it is absent from GSTR-2B.`,
      buyerCashImpactExplanation: `Holding ₹${gstRupees.toLocaleString("en-IN")} in Buyer A's bank prevents paying Output GST twice while waiting for supplier filing.`,
      imsRecommendedAction: "KEEP_PENDING",
      imsRationale: "Keep Pending / await GSTR-1 filing so Buyer A does not claim unreflected ITC (violating Section 16(2)(aa)).",
      recommendedNextStep: "Retain ₹" + gstRupees.toLocaleString("en-IN") + " GST; send GSTR-1 filing reminder notice.",
      aiSource: "deterministic-fallback",
    };
  }

  if (mismatchCode === "TAX_HEAD_SWAP") {
    return {
      mismatchCategory: "TAX_HEAD_SWAP",
      rootCauseSummary: `Inter-state supply (${inv.vendor_gstin.slice(0, 2)} → POS ${inv.place_of_supply}) was billed as IGST ₹${gstRupees.toLocaleString("en-IN")}, but supplier filed CGST+SGST in GSTR-1 (pos=${matched?.pos}, itcavl="${matched?.itcavl}").`,
      buyerCashImpactExplanation: `Even though total tax is ₹${gstRupees.toLocaleString("en-IN")}, CGST+SGST of another state is 100% ineligible ITC — holding ₹${gstRupees.toLocaleString("en-IN")} protects Buyer A from DRC-01C scrutiny.`,
      imsRecommendedAction: "REJECT",
      imsRationale: "MUST click REJECT in GST IMS immediately so wrong CGST+SGST does not auto-accept; vendor must amend via GSTR-1 Table 9A.",
      recommendedNextStep: "Reject in IMS and send Table 9A amendment notice in English/Marathi.",
      aiSource: "deterministic-fallback",
    };
  }

  if (mismatchCode === "B2C_OR_WRONG_GSTIN") {
    return {
      mismatchCategory: "B2C_OR_WRONG_GSTIN",
      rootCauseSummary: `${inv.vendor_name} reported GSTR-1 as filed, but invoice ${inv.raw_invoice_no} does not appear under Buyer A (${inv.buyer_gstin}) — likely uploaded under B2C or wrong GSTIN (${inv.filed_under_gstin_or_type || "UNKNOWN"}).`,
      buyerCashImpactExplanation: `₹${gstRupees.toLocaleString("en-IN")} ITC is invisible to Buyer A on gst.gov.in; retaining GST protects working capital until Table 9A/9B amendment.`,
      imsRecommendedAction: "KEEP_PENDING",
      imsRationale: "Invoice is absent from Buyer A's IMS dashboard; request supplier GSTR-1 Table 9A/9B B2B amendment.",
      recommendedNextStep: "Send Marathi/English correction notice citing wrong recipient GSTIN and hold ₹" + gstRupees.toLocaleString("en-IN") + ".",
      aiSource: "deterministic-fallback",
    };
  }

  return {
    mismatchCategory: "AMOUNT_MISMATCH",
    rootCauseSummary: `Invoice ${inv.raw_invoice_no} failed validation (${mismatchCode || "AMOUNT_OR_ITC_INELIGIBLE"}).`,
    buyerCashImpactExplanation: `₹${gstRupees.toLocaleString("en-IN")} retained inside Buyer A's bank account pending supplier amendment.`,
    imsRecommendedAction: "REJECT",
    imsRationale: "Reject or Keep Pending in GST IMS until supplier corrects GSTIN / taxable amounts.",
    recommendedNextStep: "Issue vendor fix notice before releasing held GST.",
    aiSource: "deterministic-fallback",
  };
}

export function runDeterministicReconciliation(
  db: DatabaseSync,
  payload: Gstr2bPayload,
  outputGstPaise = 15000000
): ReconcileSummary {
  const data = payload?.data;
  if (!data || !data.rtnprd || !Array.isArray(data.docdata?.b2b)) {
    throw new Error("Invalid GSTR-2B JSON: expected data.rtnprd and data.docdata.b2b[]");
  }

  const returnPeriod = String(data.rtnprd);
  const buyerGstin = String(data.gstin || BUYER_GSTIN).toUpperCase();

  // Compute previous cleared total before this run to report "+₹36,000 Unlocked" accurately
  const prevRow = db
    .prepare(
      `SELECT COALESCE(SUM(total_gst_paise), 0) AS prev_cleared
       FROM invoices WHERE status IN ('CLEARED_TO_RELEASE', 'SETTLED')`
    )
    .get() as { prev_cleared: number };
  const prevClearedPaise = Number(prevRow?.prev_cleared || 0);

  // Replace GSTR-2B entries for this return period
  db.prepare("DELETE FROM gstr2b_entries WHERE return_period = ?").run(returnPeriod);

  const insert2b = db.prepare(`
    INSERT INTO gstr2b_entries (
      return_period, supplier_gstin, supplier_name, supplier_filing_date,
      raw_inum, normalized_inum, trailing_token, dt,
      val_paise, txval_paise, cgst_paise, sgst_paise, igst_paise, cess_paise,
      pos, rchrg, inv_typ, itcavl, reason, raw_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const inserted2bRows: Gstr2bRow[] = [];
  for (const sup of data.docdata.b2b) {
    const ctin = String(sup.ctin || "").trim().toUpperCase();
    for (const inv of sup.inv || []) {
      const norm = normalizeInvoiceNo(inv.inum);
      const dt = inv.dt ?? inv.idt ?? "";
      const itcavl = String(inv.itcavl ?? inv.itc_avl ?? "Y").toUpperCase();
      const info = insert2b.run(
        returnPeriod,
        ctin,
        sup.trdnm ?? null,
        sup.supfildt ?? null,
        inv.inum,
        norm.canonicalAlnum,
        norm.trailingToken,
        dt,
        toPaise(inv.val),
        toPaise(inv.txval),
        toPaise(inv.cgst),
        toPaise(inv.sgst),
        toPaise(inv.igst),
        toPaise(inv.cess ?? 0),
        String(inv.pos || "").padStart(2, "0"),
        inv.rchrg ?? "N",
        inv.typ ?? "R",
        itcavl === "N" ? "N" : "Y",
        inv.rsn ?? null,
        JSON.stringify(inv)
      );
      inserted2bRows.push({
        id: Number(info.lastInsertRowid),
        return_period: returnPeriod,
        supplier_gstin: ctin,
        supplier_name: sup.trdnm ?? null,
        supplier_filing_date: sup.supfildt ?? null,
        raw_inum: inv.inum,
        normalized_inum: norm.canonicalAlnum,
        trailing_token: norm.trailingToken,
        dt,
        val_paise: toPaise(inv.val),
        txval_paise: toPaise(inv.txval),
        cgst_paise: toPaise(inv.cgst),
        sgst_paise: toPaise(inv.sgst),
        igst_paise: toPaise(inv.igst),
        cess_paise: toPaise(inv.cess ?? 0),
        pos: String(inv.pos || "").padStart(2, "0"),
        itcavl: itcavl === "N" ? "N" : "Y",
        reason: inv.rsn ?? null,
      });
    }
  }

  const invoices = db
    .prepare(
      `SELECT i.*, v.gstin AS vendor_gstin, v.trade_name AS vendor_name
       FROM invoices i JOIN vendors v ON v.id = i.vendor_id
       ORDER BY i.id ASC`
    )
    .all() as unknown as InvoiceRow[];

  const updateInvoiceStmt = db.prepare(`
    UPDATE invoices
    SET status = ?, mismatch_code = ?, ims_recommendation = ?, ai_diagnosis_json = ?, updated_at = datetime('now')
    WHERE id = ?
  `);
  const insertLedgerStmt = db.prepare(`
    INSERT INTO retention_ledger (invoice_id, entry_type, amount_paise, payment_reference, bank_note)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertAuditStmt = db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  let matchedCount = 0;
  let heldCount = 0;
  let fixRequestedCount = 0;
  let clearedCount = 0;
  let settledCount = 0;
  let clearedPaise = 0;
  let blockedPaise = 0;
  let unfiledBlockedPaise = 0;
  let taxHeadSwapBlockedPaise = 0;
  let b2cBlockedPaise = 0;
  let otherBlockedPaise = 0;
  const flaggedInvoiceIds: number[] = [];

  for (const inv of invoices) {
    // Keep already settled payouts intact unless invalid
    if (inv.status === "SETTLED") {
      settledCount++;
      matchedCount++;
      clearedPaise += inv.total_gst_paise;
      continue;
    }

    const supCheck = validateGstinMod36(inv.vendor_gstin);
    const buyerCheck = validateGstinMod36(inv.buyer_gstin);

    let newStatus: InvoiceStatus = inv.status;
    let mismatchCode: string | null = null;
    let matched: Gstr2bRow | null = null;
    let imsRec: ImsAction = "NONE";

    if (!supCheck.valid || !buyerCheck.valid) {
      newStatus = "FIX_REQUESTED";
      mismatchCode = "INVALID_GSTIN_CHECKSUM";
      imsRec = "REJECT";
      fixRequestedCount++;
      blockedPaise += inv.total_gst_paise;
      otherBlockedPaise += inv.total_gst_paise;
      flaggedInvoiceIds.push(inv.id);
    } else {
      // Tier 1: Exact canonical match
      matched =
        inserted2bRows.find(
          (e) =>
            e.supplier_gstin === inv.vendor_gstin &&
            e.normalized_inum === inv.normalized_invoice_no
        ) || null;
      let matchTier: "TIER_1_EXACT" | "TIER_2_FORMAT_DRIFT" | null = matched
        ? "TIER_1_EXACT"
        : null;

      // Tier 2: Format drift soft match
      if (!matched) {
        const invMs = isoToUtcMs(inv.invoice_date);
        matched =
          inserted2bRows.find((e) => {
            if (e.supplier_gstin !== inv.vendor_gstin) return false;
            if (e.trailing_token !== inv.trailing_token) return false;
            const txDiff = Math.abs(inv.taxable_value_paise - e.txval_paise);
            const dayDiff = Math.abs(invMs - isoToUtcMs(dmyToIso(e.dt))) / 86400000;
            return txDiff <= TOLERANCE_PAISE && dayDiff <= 3;
          }) || null;
        if (matched) matchTier = "TIER_2_FORMAT_DRIFT";
      }

      if (!matched) {
        if (
          inv.supplier_reported_filed === 1 &&
          inv.filed_under_gstin_or_type &&
          inv.filed_under_gstin_or_type !== inv.buyer_gstin
        ) {
          newStatus = "FIX_REQUESTED";
          mismatchCode = "B2C_OR_WRONG_GSTIN";
          imsRec = "KEEP_PENDING";
          fixRequestedCount++;
          b2cBlockedPaise += inv.total_gst_paise;
        } else {
          newStatus = "GST_HELD";
          mismatchCode = "UNFILED_IN_2B";
          imsRec = "KEEP_PENDING";
          heldCount++;
          unfiledBlockedPaise += inv.total_gst_paise;
        }
        blockedPaise += inv.total_gst_paise;
        flaggedInvoiceIds.push(inv.id);
      } else {
        matchedCount++;
        const txDiff = Math.abs(inv.taxable_value_paise - matched.txval_paise);
        const valDiff = Math.abs(inv.total_invoice_paise - matched.val_paise);
        const cgstDiff = Math.abs(inv.cgst_paise - matched.cgst_paise);
        const sgstDiff = Math.abs(inv.sgst_paise - matched.sgst_paise);
        const igstDiff = Math.abs(inv.igst_paise - matched.igst_paise);
        const total2bGst = matched.cgst_paise + matched.sgst_paise + matched.igst_paise;
        const totalDiff = Math.abs(inv.total_gst_paise - total2bGst);

        if (
          cgstDiff > TOLERANCE_PAISE ||
          sgstDiff > TOLERANCE_PAISE ||
          igstDiff > TOLERANCE_PAISE ||
          matched.pos !== inv.place_of_supply
        ) {
          newStatus = "FIX_REQUESTED";
          mismatchCode = "TAX_HEAD_SWAP";
          imsRec = "REJECT";
          fixRequestedCount++;
          taxHeadSwapBlockedPaise += inv.total_gst_paise;
          blockedPaise += inv.total_gst_paise;
          flaggedInvoiceIds.push(inv.id);
        } else if (
          txDiff > TOLERANCE_PAISE ||
          valDiff > TOLERANCE_PAISE ||
          totalDiff > TOLERANCE_PAISE ||
          matched.itcavl !== "Y"
        ) {
          newStatus = "FIX_REQUESTED";
          mismatchCode = "AMOUNT_OR_ITC_INELIGIBLE";
          imsRec = "REJECT";
          fixRequestedCount++;
          otherBlockedPaise += inv.total_gst_paise;
          blockedPaise += inv.total_gst_paise;
          flaggedInvoiceIds.push(inv.id);
        } else {
          newStatus = "CLEARED_TO_RELEASE";
          mismatchCode = matchTier === "TIER_2_FORMAT_DRIFT" ? "FORMAT_DRIFT_SOFT_MATCH" : null;
          imsRec = "ACCEPT";
          clearedCount++;
          clearedPaise += inv.total_gst_paise;
        }
      }
    }

    const fallbackDiag = buildDeterministicImsAnalysis(inv, matched, mismatchCode, newStatus);

    updateInvoiceStmt.run(
      newStatus,
      mismatchCode,
      imsRec,
      JSON.stringify(fallbackDiag),
      inv.id
    );

    if (inv.status !== newStatus) {
      if (newStatus === "CLEARED_TO_RELEASE" && (inv.status === "GST_HELD" || inv.status === "FIX_REQUESTED")) {
        insertLedgerStmt.run(
          inv.id,
          "GST_RELEASED",
          inv.total_gst_paise,
          null,
          `GSTR-2B (${returnPeriod}) verified invoice ${inv.raw_invoice_no}; ITC unlocked for release`
        );
      }

      insertAuditStmt.run(
        "INVOICE",
        inv.id,
        "SYSTEM_ENGINE",
        "RECONCILE_TRANSITION",
        inv.status,
        newStatus,
        JSON.stringify({
          returnPeriod,
          mismatchCode,
          matchedInum: matched?.raw_inum ?? null,
          gstRupees: toRupees(inv.total_gst_paise),
        })
      );
    }
  }

  // Recompute vendor compliance scores deterministically
  const vendors = db.prepare("SELECT id, avg_filing_delay_days FROM vendors").all() as Array<{
    id: number;
    avg_filing_delay_days: number;
  }>;
  const updateVendorStmt = db.prepare(
    "UPDATE vendors SET compliance_score = ?, total_invoices = ?, clean_filed_count = ?, updated_at = datetime('now') WHERE id = ?"
  );
  for (const v of vendors) {
    const stats = db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status IN ('CLEARED_TO_RELEASE', 'SETTLED') THEN 1 ELSE 0 END) AS clean,
           SUM(CASE WHEN status IN ('GST_HELD', 'FIX_REQUESTED') THEN 1 ELSE 0 END) AS held
         FROM invoices WHERE vendor_id = ?`
      )
      .get(v.id) as { total: number; clean: number; held: number };

    const { score } = computeVendorScore({
      totalInvoices: Number(stats.total || 0),
      cleanFiledCount: Number(stats.clean || 0),
      avgFilingDelayDays: Number(v.avg_filing_delay_days || 0),
      activeHeldOrFixCount: Number(stats.held || 0),
    });
    updateVendorStmt.run(score, Number(stats.total || 0), Number(stats.clean || 0), v.id);
  }

  const unlockedPaise = Math.max(0, clearedPaise - prevClearedPaise);
  const netPayablePaise = Math.max(0, outputGstPaise - clearedPaise);

  const summary: ReconcileSummary = {
    returnPeriod,
    buyerGstin,
    outputGstRupees: toRupees(outputGstPaise),
    totalInvoicesChecked: invoices.length,
    matchedCount,
    heldCount,
    fixRequestedCount,
    clearedCount,
    settledCount,
    totalItcClearedRupees: toRupees(clearedPaise),
    totalItcBlockedRupees: toRupees(blockedPaise),
    totalItcUnlockedRupees: toRupees(unlockedPaise),
    netGstPayableToGovtRupees: toRupees(netPayablePaise),
    withoutItcLockPayableRupees: toRupees(outputGstPaise),
    cashProtectedInBuyerBankRupees: toRupees(blockedPaise),
    breakdown: {
      unfiledBlockedRupees: toRupees(unfiledBlockedPaise),
      taxHeadSwapBlockedRupees: toRupees(taxHeadSwapBlockedPaise),
      b2cBlockedRupees: toRupees(b2cBlockedPaise),
      otherBlockedRupees: toRupees(otherBlockedPaise),
    },
    flaggedInvoiceIds,
  };

  db.prepare(
    `INSERT INTO reconciliation_runs (
      return_period, buyer_gstin, output_gst_paise,
      total_invoices_checked, matched_count, held_count, fix_requested_count, cleared_count,
      total_itc_cleared_paise, total_itc_blocked_paise, total_itc_unlocked_paise, run_summary_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    returnPeriod,
    buyerGstin,
    outputGstPaise,
    invoices.length,
    matchedCount,
    heldCount,
    fixRequestedCount,
    clearedCount + settledCount,
    clearedPaise,
    blockedPaise,
    unlockedPaise,
    JSON.stringify(summary)
  );

  return summary;
}

export function getDashboardSnapshot(
  db: DatabaseSync,
  outputGstRupees = 150000,
  simulateDayOffset = 0
) {
  const outputGstPaise = toPaise(outputGstRupees);

  const invoices = db
    .prepare(
      `SELECT
         i.*,
         v.gstin AS vendor_gstin,
         v.trade_name AS vendor_name,
         v.state_code AS vendor_state_code,
         v.preferred_language AS vendor_lang,
         v.compliance_score AS vendor_score
       FROM invoices i
       JOIN vendors v ON v.id = i.vendor_id
       ORDER BY i.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const latestRun = db
    .prepare("SELECT * FROM reconciliation_runs ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined;

  const latestPeriod = latestRun ? String(latestRun.return_period) : "112026";

  const gstr2bEntries = db
    .prepare("SELECT * FROM gstr2b_entries WHERE return_period = ? ORDER BY id ASC")
    .all(latestPeriod) as Array<Record<string, unknown>>;

  let totalBasePaise = 0;
  let totalGstPaise = 0;
  let clearedPaise = 0;
  let blockedPaise = 0;
  let settledPaise = 0;

  const enrichedInvoices = invoices.map((inv) => {
    const status = String(inv.status) as InvoiceStatus;
    const baseP = Number(inv.taxable_value_paise);
    const gstP = Number(inv.total_gst_paise);
    totalBasePaise += baseP;
    totalGstPaise += gstP;

    if (status === "CLEARED_TO_RELEASE" || status === "SETTLED") {
      clearedPaise += gstP;
      if (status === "SETTLED") settledPaise += gstP;
    } else if (status === "GST_HELD" || status === "FIX_REQUESTED") {
      blockedPaise += gstP;
    }

    const timer = compute180DayTimer(
      String(inv.invoice_date),
      "2026-12-05",
      simulateDayOffset
    );

    const matched2b = gstr2bEntries.find(
      (e) =>
        String(e.supplier_gstin) === String(inv.vendor_gstin) &&
        (String(e.normalized_inum) === String(inv.normalized_invoice_no) ||
          String(e.trailing_token) === String(inv.trailing_token))
    );

    let aiDiagnosis: MismatchImsAnalysis | null = null;
    if (inv.ai_diagnosis_json) {
      try {
        aiDiagnosis = JSON.parse(String(inv.ai_diagnosis_json));
      } catch {
        aiDiagnosis = null;
      }
    }

    return {
      id: Number(inv.id),
      vendorId: Number(inv.vendor_id),
      vendorName: String(inv.vendor_name),
      vendorGstin: String(inv.vendor_gstin),
      vendorStateCode: String(inv.vendor_state_code),
      vendorLang: String(inv.vendor_lang),
      vendorScore: Number(inv.vendor_score),
      buyerGstin: String(inv.buyer_gstin),
      rawInvoiceNo: String(inv.raw_invoice_no),
      normalizedInvoiceNo: String(inv.normalized_invoice_no),
      trailingToken: String(inv.trailing_token),
      invoiceDate: String(inv.invoice_date),
      dueDate180d: String(inv.due_date_180d),
      taxableValueRupees: toRupees(baseP),
      cgstRupees: toRupees(Number(inv.cgst_paise)),
      sgstRupees: toRupees(Number(inv.sgst_paise)),
      igstRupees: toRupees(Number(inv.igst_paise)),
      totalGstRupees: toRupees(gstP),
      totalInvoiceRupees: toRupees(Number(inv.total_invoice_paise)),
      placeOfSupply: String(inv.place_of_supply),
      taxMode: String(inv.tax_mode),
      hsnSummary: inv.hsn_summary ? String(inv.hsn_summary) : "",
      sourceType: String(inv.source_type),
      filedUnderGstinOrType: inv.filed_under_gstin_or_type ? String(inv.filed_under_gstin_or_type) : null,
      status,
      mismatchCode: inv.mismatch_code ? String(inv.mismatch_code) : null,
      imsRecommendation: String(inv.ims_recommendation) as ImsAction,
      aiDiagnosis,
      timer180: timer,
      matched2b: matched2b
        ? {
            rawInum: String(matched2b.raw_inum),
            dt: String(matched2b.dt),
            pos: String(matched2b.pos),
            itcavl: String(matched2b.itcavl),
            txvalRupees: toRupees(Number(matched2b.txval_paise)),
            cgstRupees: toRupees(Number(matched2b.cgst_paise)),
            sgstRupees: toRupees(Number(matched2b.sgst_paise)),
            igstRupees: toRupees(Number(matched2b.igst_paise)),
            valRupees: toRupees(Number(matched2b.val_paise)),
            reason: matched2b.reason ? String(matched2b.reason) : null,
          }
        : null,
    };
  });

  const vendors = db
    .prepare("SELECT * FROM vendors ORDER BY compliance_score ASC, id ASC")
    .all() as Array<Record<string, unknown>>;

  const enrichedVendors = vendors.map((v) => ({
    id: Number(v.id),
    gstin: String(v.gstin),
    tradeName: String(v.trade_name),
    stateCode: String(v.state_code),
    preferredLanguage: String(v.preferred_language),
    complianceScore: Number(v.compliance_score),
    totalInvoices: Number(v.total_invoices),
    cleanFiledCount: Number(v.clean_filed_count),
    avgFilingDelayDays: Number(v.avg_filing_delay_days),
  }));

  const ledger = db
    .prepare(
      `SELECT l.*, i.raw_invoice_no, v.trade_name AS vendor_name
       FROM retention_ledger l
       JOIN invoices i ON i.id = l.invoice_id
       JOIN vendors v ON v.id = i.vendor_id
       ORDER BY l.id DESC LIMIT 40`
    )
    .all() as Array<Record<string, unknown>>;

  const auditLogs = db
    .prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40")
    .all() as Array<Record<string, unknown>>;

  const netPayableWithItcLock = toRupees(Math.max(0, outputGstPaise - clearedPaise));
  const lastUnlocked = latestRun ? toRupees(Number(latestRun.total_itc_unlocked_paise || 0)) : 0;

  return {
    buyer: {
      gstin: BUYER_GSTIN,
      name: "Pune Precision Auto Components Pvt Ltd",
      location: "Chinchwad East, Pune (State 27)",
    },
    latestPeriod,
    simulateDayOffset,
    bacImpact: {
      outputGstFromCRupees: outputGstRupees,
      totalBaseRupees: toRupees(totalBasePaise),
      totalGstRupees: toRupees(totalGstPaise),
      verifiedItcRupees: toRupees(clearedPaise),
      blockedHeldRupees: toRupees(blockedPaise),
      settledRupees: toRupees(settledPaise),
      netGstPayableToGovtRupees: netPayableWithItcLock,
      cashProtectedInBuyerBankRupees: toRupees(blockedPaise),
      lastRunUnlockedRupees: lastUnlocked,
    },
    invoices: enrichedInvoices,
    vendors: enrichedVendors,
    ledger: ledger.map((l) => ({
      id: Number(l.id),
      invoiceId: Number(l.invoice_id),
      invoiceNo: String(l.raw_invoice_no),
      vendorName: String(l.vendor_name),
      entryType: String(l.entry_type),
      amountRupees: toRupees(Number(l.amount_paise)),
      paymentReference: l.payment_reference ? String(l.payment_reference) : null,
      bankNote: l.bank_note ? String(l.bank_note) : "",
      createdAt: String(l.created_at),
    })),
    auditLogs: auditLogs.map((a) => ({
      id: Number(a.id),
      entityType: String(a.entity_type),
      entityId: Number(a.entity_id),
      actor: String(a.actor),
      action: String(a.action),
      fromState: a.from_state ? String(a.from_state) : null,
      toState: a.to_state ? String(a.to_state) : null,
      detailsJson: String(a.details_json),
      createdAt: String(a.created_at),
    })),
    latestRunSummary: latestRun?.run_summary_json
      ? JSON.parse(String(latestRun.run_summary_json))
      : null,
  };
}

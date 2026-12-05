import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { clearAllTables, getDb, getFixturesDir } from "@/lib/db";
import { addDaysIso, dmyToIso, normalizeInvoiceNo, toPaise } from "./normalizer";
import { runDeterministicReconciliation, type Gstr2bPayload } from "./reconcile";

export interface SampleInvoiceMeta {
  scenarioId: number;
  scenarioKey: string;
  supplierName: string;
  supplierGstin: string;
  buyerName: string;
  buyerGstin: string;
  invoiceNumber: string;
  invoiceDate: string;
  placeOfSupply: string;
  hsn: string;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalGst: number;
  totalAmount: number;
  supplierReportedGstr1Filed: boolean;
  filedUnderGstinOrType: string | null;
  expectedMonth1Status: string;
  expectedMonth2Status: string;
}

const SAMPLE_FILES = [
  "01_sahyadri_exact_match.html",
  "02_deccan_unfiled_36k.html",
  "03_pimpri_format_drift_042.html",
  "04_bengaluru_tax_head_swap.html",
  "05_chakan_b2c_wrong_gstin_28k.html",
];

const VENDOR_DEFAULTS: Record<string, { lang: "mr" | "hi" | "en"; delayDays: number }> = {
  "27AABCS4512D1ZS": { lang: "mr", delayDays: 0 },
  "27AADCM7823E1ZI": { lang: "mr", delayDays: 18 },
  "27AAHPM9104F1ZR": { lang: "mr", delayDays: 2 },
  "29AAJCB3318G1ZP": { lang: "en", delayDays: 8 },
  "27AAKPM6641H1ZG": { lang: "mr", delayDays: 14 },
};

export function loadSampleInvoices(): Array<{ filename: string; html: string; meta: SampleInvoiceMeta }> {
  const dir = path.join(getFixturesDir(), "sample_invoices");
  return SAMPLE_FILES.map((filename) => {
    const html = fs.readFileSync(path.join(dir, filename), "utf8");
    const match = html.match(
      /<script\s+type="application\/json"\s+id="invoice-metadata">\s*([\s\S]*?)\s*<\/script>/i
    );
    if (!match) throw new Error(`Missing metadata JSON in ${filename}`);
    const meta = JSON.parse(match[1]) as SampleInvoiceMeta;
    return { filename, html, meta };
  });
}

export function loadPresetGstr2b(preset: "month1" | "month2"): Gstr2bPayload {
  const file =
    preset === "month2" ? "gstr2b_month2_resolved.json" : "gstr2b_month1.json";
  const raw = fs.readFileSync(path.join(getFixturesDir(), file), "utf8");
  return JSON.parse(raw) as Gstr2bPayload;
}

export function resetAndSeedUnverified(db: DatabaseSync): void {
  clearAllTables(db);
  const samples = loadSampleInvoices();

  const insertVendor = db.prepare(`
    INSERT INTO vendors (gstin, trade_name, legal_name, state_code, preferred_language, avg_filing_delay_days)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertInvoice = db.prepare(`
    INSERT INTO invoices (
      vendor_id, buyer_gstin, raw_invoice_no, normalized_invoice_no, trailing_token,
      invoice_date, due_date_180d, taxable_value_paise, cgst_paise, sgst_paise, igst_paise,
      cess_paise, total_gst_paise, total_invoice_paise, place_of_supply, tax_mode,
      hsn_summary, source_type, supplier_reported_filed, filed_under_gstin_or_type,
      gemini_confidence, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNVERIFIED')
  `);
  const insertLedger = db.prepare(`
    INSERT INTO retention_ledger (invoice_id, entry_type, amount_paise, payment_reference, bank_note)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const { meta } of samples) {
    const vConf = VENDOR_DEFAULTS[meta.supplierGstin] || { lang: "mr", delayDays: 5 };
    const vInfo = insertVendor.run(
      meta.supplierGstin,
      meta.supplierName,
      meta.supplierName,
      meta.supplierGstin.slice(0, 2),
      vConf.lang,
      vConf.delayDays
    );
    const vendorId = Number(vInfo.lastInsertRowid);
    const norm = normalizeInvoiceNo(meta.invoiceNumber);
    const isoDate = dmyToIso(meta.invoiceDate);
    const due180 = addDaysIso(isoDate, 180);
    const taxMode = meta.igst > 0 ? "INTER_IGST" : "INTRA_CGST_SGST";

    const invInfo = insertInvoice.run(
      vendorId,
      meta.buyerGstin,
      meta.invoiceNumber,
      norm.canonicalAlnum,
      norm.trailingToken,
      isoDate,
      due180,
      toPaise(meta.taxableValue),
      toPaise(meta.cgst),
      toPaise(meta.sgst),
      toPaise(meta.igst),
      toPaise(meta.cess || 0),
      toPaise(meta.totalGst),
      toPaise(meta.totalAmount),
      meta.placeOfSupply,
      taxMode,
      meta.hsn,
      "HTML_SAMPLE",
      meta.supplierReportedGstr1Filed ? 1 : 0,
      meta.filedUnderGstinOrType ?? null,
      0.99
    );
    const invId = Number(invInfo.lastInsertRowid);

    insertLedger.run(
      invId,
      "BASE_PAID",
      toPaise(meta.taxableValue),
      `NEFT-PPAC-${100 + invId}`,
      `Base amount paid to ${meta.supplierName}; GST retained in Buyer A bank pending GSTR-2B`
    );
    insertLedger.run(
      invId,
      "GST_HELD",
      toPaise(meta.totalGst),
      null,
      `Pre-payment GST retention lock active in Buyer A bank (180d due ${due180})`
    );
    insertAudit.run(
      "INVOICE",
      invId,
      "SYSTEM_ENGINE",
      "BILL_INGESTED_SPLIT_CREATED",
      null,
      "UNVERIFIED",
      JSON.stringify({
        invoiceNumber: meta.invoiceNumber,
        baseRupees: meta.taxableValue,
        gstHeldRupees: meta.totalGst,
      })
    );
  }
}

export function ensureSeeded(): DatabaseSync {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM invoices").get() as { cnt: number };
  if (Number(row?.cnt || 0) === 0) {
    resetAndSeedUnverified(db);
    const month1 = loadPresetGstr2b("month1");
    runDeterministicReconciliation(db, month1, 15000000);
  }
  return db;
}

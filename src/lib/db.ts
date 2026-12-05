import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const BUYER_GSTIN = "27AAKCA1234B1Z8";
export const BUYER_NAME = "Pune Precision Auto Components Pvt Ltd";

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS vendors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gstin TEXT NOT NULL UNIQUE,
  trade_name TEXT NOT NULL,
  legal_name TEXT,
  state_code TEXT NOT NULL,
  preferred_language TEXT NOT NULL DEFAULT 'mr' CHECK (preferred_language IN ('mr', 'hi', 'en')),
  whatsapp_number TEXT,
  email TEXT,
  compliance_score INTEGER NOT NULL DEFAULT 100 CHECK (compliance_score BETWEEN 0 AND 100),
  total_invoices INTEGER NOT NULL DEFAULT 0,
  clean_filed_count INTEGER NOT NULL DEFAULT 0,
  avg_filing_delay_days REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id),
  buyer_gstin TEXT NOT NULL,
  raw_invoice_no TEXT NOT NULL,
  normalized_invoice_no TEXT NOT NULL,
  trailing_token TEXT NOT NULL,
  invoice_date TEXT NOT NULL,
  due_date_180d TEXT NOT NULL,
  taxable_value_paise INTEGER NOT NULL,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  cess_paise INTEGER NOT NULL DEFAULT 0,
  total_gst_paise INTEGER NOT NULL,
  total_invoice_paise INTEGER NOT NULL,
  place_of_supply TEXT NOT NULL,
  tax_mode TEXT NOT NULL CHECK (tax_mode IN ('INTRA_CGST_SGST', 'INTER_IGST')),
  hsn_summary TEXT,
  source_type TEXT NOT NULL DEFAULT 'WHATSAPP_IMAGE' CHECK (
    source_type IN ('WHATSAPP_IMAGE', 'PDF_UPLOAD', 'HTML_SAMPLE', 'MANUAL')
  ),
  supplier_reported_filed INTEGER NOT NULL DEFAULT 0 CHECK (supplier_reported_filed IN (0, 1)),
  filed_under_gstin_or_type TEXT,
  gemini_confidence REAL,
  gemini_extraction_json TEXT,
  status TEXT NOT NULL DEFAULT 'UNVERIFIED' CHECK (
    status IN ('UNVERIFIED', 'GST_HELD', 'FIX_REQUESTED', 'CLEARED_TO_RELEASE', 'SETTLED')
  ),
  mismatch_code TEXT,
  ims_recommendation TEXT NOT NULL DEFAULT 'NONE' CHECK (
    ims_recommendation IN ('ACCEPT', 'REJECT', 'KEEP_PENDING', 'NONE')
  ),
  ai_diagnosis_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(vendor_id, raw_invoice_no)
);

CREATE TABLE IF NOT EXISTS gstr2b_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_period TEXT NOT NULL,
  supplier_gstin TEXT NOT NULL,
  supplier_name TEXT,
  supplier_filing_date TEXT,
  raw_inum TEXT NOT NULL,
  normalized_inum TEXT NOT NULL,
  trailing_token TEXT NOT NULL,
  dt TEXT NOT NULL,
  val_paise INTEGER NOT NULL,
  txval_paise INTEGER NOT NULL,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  cess_paise INTEGER NOT NULL DEFAULT 0,
  pos TEXT NOT NULL,
  rchrg TEXT NOT NULL DEFAULT 'N',
  inv_typ TEXT NOT NULL DEFAULT 'R',
  itcavl TEXT NOT NULL DEFAULT 'Y',
  reason TEXT,
  raw_json TEXT NOT NULL,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(return_period, supplier_gstin, raw_inum)
);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_period TEXT NOT NULL,
  buyer_gstin TEXT NOT NULL,
  output_gst_paise INTEGER NOT NULL DEFAULT 15000000,
  total_invoices_checked INTEGER NOT NULL,
  matched_count INTEGER NOT NULL,
  held_count INTEGER NOT NULL,
  fix_requested_count INTEGER NOT NULL,
  cleared_count INTEGER NOT NULL,
  total_itc_cleared_paise INTEGER NOT NULL,
  total_itc_blocked_paise INTEGER NOT NULL,
  total_itc_unlocked_paise INTEGER NOT NULL DEFAULT 0,
  run_summary_json TEXT NOT NULL,
  executed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS retention_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('BASE_PAID', 'GST_HELD', 'GST_RELEASED', 'GST_SETTLED')),
  amount_paise INTEGER NOT NULL,
  payment_reference TEXT,
  bank_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  actor TEXT NOT NULL CHECK (actor IN ('SYSTEM_ENGINE', 'GEMINI_3_5_FLASH', 'GEMINI_3_5_FLASH_LITE', 'USER_CA')),
  action TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_gstr2b_lookup ON gstr2b_entries(return_period, supplier_gstin, trailing_token);
CREATE INDEX IF NOT EXISTS idx_ledger_invoice ON retention_ledger(invoice_id);
`;

const globalForDb = globalThis as unknown as {
  __itcLockDb?: DatabaseSync;
  __itcLockInitialized?: boolean;
};

export function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH?.trim();
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
  }
  return path.resolve(process.cwd(), "data", "itc-lock.db");
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__itcLockDb) {
    const dbPath = resolveDbPath();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    db.exec(SCHEMA_SQL);
    globalForDb.__itcLockDb = db;
  }
  return globalForDb.__itcLockDb;
}

export function clearAllTables(db: DatabaseSync): void {
  db.exec(`
    DELETE FROM audit_logs;
    DELETE FROM retention_ledger;
    DELETE FROM reconciliation_runs;
    DELETE FROM gstr2b_entries;
    DELETE FROM invoices;
    DELETE FROM vendors;
    DELETE FROM sqlite_sequence;
  `);
}

export function getFixturesDir(): string {
  return path.resolve(process.cwd(), "fixtures");
}

# ITC-Lock — Technical Architecture & Dec 5 Pune Metro Sprint Blueprint

> **CRITICAL RULE COMPLIANCE:** *"Plan and sketch beforehand, but the prototype must be built on 5 Dec."*
> This file is the **authoritative pre-event engineering blueprint** for the Saturday, Dec 5, 2026 sprint aboard the Pune Metro Pink Line. No prototype application source files (`app/`, `src/`, `*.db`, `@google/genai` runtime code) exist prior to Dec 5.

---

## 1. High-Level System Architecture

ITC-Lock is engineered as a **single-container Next.js 15 (App Router, TypeScript, Tailwind CSS) + Node 22 built-in SQLite (`node:sqlite`, WAL mode, integer paise) + Gemini 3.5 Flash (`@google/genai`)** application deployed to **Google Cloud Run** (`asia-south1`, port `8080`).

### Architectural Boundary: Deterministic Financial Core vs. Gemini 2.5 Flash

To eliminate LLM arithmetic hallucinations and maintain CA-grade auditability:
- **Deterministic Code (Zero LLM Math):** Owns GSTIN Mod-36 checksums, invoice-number normalization, integer-paise `±₹1` (`±100 paise`) reconciliation, tax-head checks, B→A→C cash-offset arithmetic, Vendor Compliance Scores, Section 16(2) 180-day timers, and the 5-state Payment-Hold State Machine.
- **Gemini 2.5 Flash (`@google/genai` Structured Outputs):** Owns only unstructured reasoning that regex/SQL cannot solve — multimodal extraction from WhatsApp photos/PDFs of Indian supplier bills, HSN/tax-slab anomaly checks, GST Invoice Management System (IMS: `ACCEPT` / `REJECT` / `KEEP_PENDING`) root-cause rationale, and Marathi / Hindi / English GSTR-1 Table 9A/9B recovery notices.

```mermaid
flowchart TB
    User["SMB Owner / CA (Browser)"] -->|"Upload Bill (Img/PDF) & GSTR-2B JSON"| NextUI["Next.js 15 App Router UI (4 Screens)"]
    NextUI -->|"REST API Routes"| DetEngine["Deterministic Financial Engine (TS)"]
    NextUI -->|"/api/invoices/extract & /api/notices"| Gemini["Gemini 2.5 Flash (@google/genai Structured JSON)"]

    subgraph Core["Deterministic Boundary (Zero LLM Math)"]
        DetEngine --> GSTIN["15-Char GSTIN Mod-36 Checksum"]
        DetEngine --> Norm["Invoice No. Normalizer (INV/26-27/042 <-> 42)"]
        DetEngine --> Recon["GSTR-2B Reconciler (±₹1 & Tax-Head Check)"]
        DetEngine --> Timer["Sec 16(2) 180-Day Timer & Score"]
        DetEngine --> SM["Payment-Hold State Machine"]
    end

    subgraph AI["Gemini 2.5 Flash Boundary (Unstructured Reasoning)"]
        Gemini --> Ext["1. Multimodal Bill Extractor + HSN Check"]
        Gemini --> IMS["2. Mismatch & GST IMS Action Reasoner"]
        Gemini --> Notice["3. Marathi / Hindi / English Table 9A/9B Notices"]
    end

    DetEngine <-->|"better-sqlite3 (WAL, Paise)"| DB[("SQLite DB: 6 Tables + Retention Ledger")]
    Gemini -->|"Validated responseSchema JSON"| DetEngine
    Fixtures["fixtures/ (Offline Pune B2B Demo Pack)"] -->|"Auto-Seed on Cold Boot"| DB
```

### Offline & Cold-Boot Metro Resilience
Because the live build runs on a moving Pune Metro train and Cloud Run containers start fresh per revision, the Dec 5 runtime will auto-initialize SQLite at `DATABASE_PATH` (default `/tmp/itc-lock.db` in production, `./data/itc-lock.db` locally) and auto-seed the 5 canonical Pune B2B bills from `fixtures/sample_invoices/` if `invoices` is empty. If train cellular connectivity temporarily drops during a Gemini call, extraction/notice routes gracefully fall back to deterministic template/metadata handlers so the demo never stalls.

---

## 2. Complete SQLite Database Schema (6 Tables — Integer Paise)

All monetary amounts are stored strictly as **64-bit integer `paise`** (`1 INR = 100 paise`) to prevent IEEE-754 floating-point drift during `±₹1` (`±100 paise`) checks.

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- 1. Vendors & Compliance Reliability Tracking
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

-- 2. Purchase Invoices & Payment-Hold State
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id),
  buyer_gstin TEXT NOT NULL,
  raw_invoice_no TEXT NOT NULL,
  normalized_invoice_no TEXT NOT NULL,
  trailing_token TEXT NOT NULL,
  invoice_date TEXT NOT NULL,          -- ISO YYYY-MM-DD
  due_date_180d TEXT NOT NULL,         -- ISO YYYY-MM-DD (invoice_date + 180 days)
  taxable_value_paise INTEGER NOT NULL,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  cess_paise INTEGER NOT NULL DEFAULT 0,
  total_gst_paise INTEGER NOT NULL,
  total_invoice_paise INTEGER NOT NULL,
  place_of_supply TEXT NOT NULL,       -- 2-digit state code e.g. '27'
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
  mismatch_code TEXT,                  -- NULL | FORMAT_DRIFT_SOFT_MATCH | UNFILED_IN_2B | TAX_HEAD_SWAP | B2C_OR_WRONG_GSTIN | AMOUNT_OR_ITC_INELIGIBLE | INVALID_GSTIN_CHECKSUM
  ims_recommendation TEXT NOT NULL DEFAULT 'NONE' CHECK (
    ims_recommendation IN ('ACCEPT', 'REJECT', 'KEEP_PENDING', 'NONE')
  ),
  ai_diagnosis_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(vendor_id, raw_invoice_no)
);

-- 3. Imported Official GSTN GSTR-2B B2B Entries
CREATE TABLE IF NOT EXISTS gstr2b_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_period TEXT NOT NULL,         -- MMYYYY e.g. '112026'
  supplier_gstin TEXT NOT NULL,
  supplier_name TEXT,
  supplier_filing_date TEXT,           -- DD-MM-YYYY
  raw_inum TEXT NOT NULL,
  normalized_inum TEXT NOT NULL,
  trailing_token TEXT NOT NULL,
  dt TEXT NOT NULL,                    -- Canonical GSTR-2B date DD-MM-YYYY (parser accepts dt ?? idt)
  val_paise INTEGER NOT NULL,
  txval_paise INTEGER NOT NULL,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  cess_paise INTEGER NOT NULL DEFAULT 0,
  pos TEXT NOT NULL,
  rchrg TEXT NOT NULL DEFAULT 'N',
  inv_typ TEXT NOT NULL DEFAULT 'R',
  itcavl TEXT NOT NULL DEFAULT 'Y',    -- Parser accepts itcavl ?? itc_avl
  reason TEXT,
  raw_json TEXT NOT NULL,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(return_period, supplier_gstin, raw_inum)
);

-- 4. Reconciliation Run Snapshots
CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_period TEXT NOT NULL,
  buyer_gstin TEXT NOT NULL,
  output_gst_paise INTEGER NOT NULL DEFAULT 15000000, -- ₹1,50,000 configurable Customer C Output GST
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

-- 5. Buyer-Bank Retention Ledger (Zero RBI Escrow Custody)
CREATE TABLE IF NOT EXISTS retention_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('BASE_PAID', 'GST_HELD', 'GST_RELEASED', 'GST_SETTLED')),
  amount_paise INTEGER NOT NULL,
  payment_reference TEXT,
  bank_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Immutable Audit Trail
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,           -- 'INVOICE' | 'VENDOR' | 'RECONCILIATION' | 'NOTICE'
  entity_id INTEGER NOT NULL,
  actor TEXT NOT NULL CHECK (actor IN ('SYSTEM_ENGINE', 'GEMINI_2_5_FLASH', 'USER_CA')),
  action TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_gstr2b_lookup ON gstr2b_entries(return_period, supplier_gstin, trailing_token);
CREATE INDEX IF NOT EXISTS idx_ledger_invoice ON retention_ledger(invoice_id);
```

---

## 3. Exact Deterministic Reconciliation Rules

### 3.1 15-Character GSTIN Format & Official Base-36 Mod-36 Checksum

- **Regex:** `/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/`
- **Alphabet:** `CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"` (code points `0..35`)
- **Algorithm:**
  1. For `i = 0..13`: `factor = (i % 2 === 0) ? 1 : 2`.
  2. `prod = CHARSET.indexOf(gstin[i]) * factor`.
  3. `sum += Math.floor(prod / 36) + (prod % 36)`.
  4. `checkVal = (36 - (sum % 36)) % 36`.
  5. Valid iff `gstin[14] === CHARSET[checkVal]`.
- **Rule:** Any failed supplier or buyer GSTIN immediately routes the invoice to `FIX_REQUESTED` (`INVALID_GSTIN_CHECKSUM`).

### 3.2 Two-Tier Invoice-Number Normalizer (`normalizeInvoiceNo(raw)`)

1. Uppercase and trim `raw`.
2. Compute `canonicalAlnum`: strip all non-alphanumeric chars (`[^A-Z0-9]`). E.g. `SFA/26-27/101` → `SFA2627101`.
3. Compute `trailingToken`: extract trailing digits via `/(\d+)$/` and parse as base-10 integer string to strip leading zeros (`"INV/26-27/042"` → `"42"`). Fallback to stripped alphanumeric string if no trailing digits exist.
4. **Tier 1 (Exact Match):** `bill.supplierGstin === entry.supplierGstin && bill.canonicalAlnum === entry.canonicalAlnum`.
5. **Tier 2 (Format-Drift Soft Match):** `bill.supplierGstin === entry.supplierGstin && bill.trailingToken === entry.trailingToken` **AND** `Math.abs(bill.taxableValuePaise - entry.txvalPaise) <= 100` (`±₹1`) **AND** `|bill.date - entry.dt| <= 3 days`. Tags `mismatch_code = "FORMAT_DRIFT_SOFT_MATCH"` while clearing ITC (`CLEARED_TO_RELEASE`), preventing false holds on `INV/26-27/042` ↔ `42`.

### 3.3 Monetary Tolerance (`±₹1`) & Tax-Head Swap Verification (Tier-1 & Tier-2)

- Constant: `TOLERANCE_PAISE = 100` (`±₹1.00`).
- **Expected Tax Mode:**
  - Intra-state (`supplierGstin.slice(0,2) === placeOfSupply`): expects `cgst > 0 && sgst > 0 && igst === 0`.
  - Inter-state (`supplierGstin.slice(0,2) !== placeOfSupply`): expects `igst > 0 && cgst === 0 && sgst === 0`.
- **Mandatory Verification on BOTH Tier-1 Exact and Tier-2 Soft Matches vs. GSTR-2B:**
  - Even if total GST matches (`|bill.totalGst - 2b.totalGst| <= 100`), if **any individual tax head** differs by `> 100 paise` (`|bill.cgst - 2b.cgst| > 100 || |bill.sgst - 2b.sgst| > 100 || |bill.igst - 2b.igst| > 100`) OR `2b.pos !== bill.placeOfSupply`, classify as **`TAX_HEAD_SWAP` → `FIX_REQUESTED`** (e.g., Bengaluru KA `29` → Pune MH `27` bill `BMC/26-27/219` with `igst: 21600`, where GSTR-2B shows `cgst: 10800, sgst: 10800, pos: "29", itcavl: "N"`).
  - For **every** matched GSTR-2B entry (both Tier-1 exact and Tier-2 format-drift matches), verify **all monetary totals** within `±100 paise`: `txval` (`|bill.taxableValue - 2b.txval| <= 100`), `val` (`|bill.totalAmount - 2b.val| <= 100`), `cgst`, `sgst`, `igst`, and `totalGst` (`|bill.totalGst - (2b.cgst + 2b.sgst + 2b.igst)| <= 100`).
  - If all checks pass within `±100 paise` and `itcavl === "Y"`, mark `CLEARED_TO_RELEASE`; if `txval`, `val`, or `totalGst` deviates by `> 100 paise` or `itcavl !== "Y"`, classify as **`AMOUNT_OR_ITC_INELIGIBLE` → `FIX_REQUESTED`**.

### 3.4 Missing-Invoice Differentiation (`UNFILED_IN_2B` vs `B2C_OR_WRONG_GSTIN`)

When an invoice has no Tier-1 or Tier-2 match in Buyer A's `gstr2b_entries` for `return_period`:
- If supplier has **not** filed GSTR-1 for the period (`supplier_reported_filed === 0` and zero rows for `supplier_gstin`), classify as **`UNFILED_IN_2B` → `GST_HELD`** (e.g., Deccan `DIC/26-27/088`, blocking `₹36,000` in Month 1 until Month 2 filing).
- If supplier **did** file GSTR-1 (`supplier_reported_filed === 1`) or filed under B2C / a different buyer GSTIN (`filed_under_gstin_or_type !== buyer_gstin`, e.g., Chakan `CPS/26-27/315` filed under `27AAKCA9999B1Z4`), classify as **`B2C_OR_WRONG_GSTIN` → `FIX_REQUESTED`** (blocks `₹28,800` and triggers Table 9A/9B amendment notice).

### 3.5 B→A→C Cash-Offset Impact Calculator

Given configurable Customer C Output GST `outputGstFromC_paise` (default `15,000,000` = `₹1,50,000`):
- `verifiedItc_paise = Σ total_gst_paise` for invoices in `('CLEARED_TO_RELEASE', 'SETTLED')`
- `blockedItc_paise = Σ total_gst_paise` for invoices in `('GST_HELD', 'FIX_REQUESTED')`
- `netGstPayableToGovt_paise = Math.max(0, outputGstFromC_paise - verifiedItc_paise)`
- `cashProtectedInBuyersBank_paise = blockedItc_paise` *(money retained in Buyer A's own bank account instead of leaking to uncompliant suppliers)*
- `workingCapitalBleedAvoided_paise = blockedItc_paise`

### 3.6 Vendor Compliance Reliability Score (`0–100`)

```typescript
const cleanRatio = totalInvoices > 0 ? cleanFiledCount / totalInvoices : 1;
const delayPenalty = Math.min(30, avgFilingDelayDays * 1.5);
const activeHoldPenalty = Math.min(30, activeHeldOrFixCount * 15);
const score = Math.round(Math.max(0, Math.min(100, cleanRatio * 70 + (30 - delayPenalty) - activeHoldPenalty)));
```

- **Tier A (`85–100`):** Trusted — Auto-release eligible once matched.
- **Tier B (`65–84`):** Watch — Pre-payment GST retention recommended.
- **Tier C (`<65`):** High Risk — Mandatory GST retention before disbursement.

### 3.7 Section 16(2) 180-Day Payment-Rule Safety Timer

Under CGST Act Section 16(2) second proviso (Rule 37), recipient must pay supplier within 180 days of invoice date or reverse ITC with interest:
- `daysElapsed = Math.floor((referenceDateUtc - invoiceDateUtc) / 86400000)`
- `daysRemaining = 180 - daysElapsed`
- **Severity Bands:**
  - `0–149 days`: `SAFE_GREEN`
  - `150–164 days`: `WARNING_AMBER` *(Alert owner & CA)*
  - `165–179 days`: `CRITICAL_RED` *(Mandatory vendor escalation)*
  - `>= 180 days`: `OVERDUE_REVERSAL_RISK` *(Section 16(2) Rule 37 compliance flag)*

---

## 4. Payment-Hold State Machine

```mermaid
stateDiagram-v2
    [*] --> UNVERIFIED : Bill ingested (BASE_PAID + GST_HELD logged)
    UNVERIFIED --> CLEARED_TO_RELEASE : Exact match or FORMAT_DRIFT_SOFT_MATCH in GSTR-2B (itcavl=Y)
    UNVERIFIED --> GST_HELD : UNFILED_IN_2B (Supplier absent in GSTR-2B)
    UNVERIFIED --> FIX_REQUESTED : INVALID_GSTIN, TAX_HEAD_SWAP, AMOUNT_MISMATCH, or B2C/Wrong GSTIN
    GST_HELD --> FIX_REQUESTED : Follow-up reveals B2C or wrong recipient GSTIN
    GST_HELD --> CLEARED_TO_RELEASE : Next-month GSTR-2B confirms invoice (+₹36,000 unlocked)
    FIX_REQUESTED --> CLEARED_TO_RELEASE : Amended GSTR-2B (Table 9A/9B) matches cleanly
    CLEARED_TO_RELEASE --> SETTLED : Owner/CA disburses held GST from Buyer A bank (UTR logged)
    SETTLED --> [*]
```

| From State | To State | Deterministic Guard / Trigger | Retention Ledger Entry |
|---|---|---|---|
| `*` | `UNVERIFIED` | Bill ingested & split-payment initialized | `BASE_PAID` (`taxable_value`) + `GST_HELD` (`total_gst`) |
| `UNVERIFIED` | `CLEARED_TO_RELEASE` | Tier-1 or Tier-2 match, `itcavl === 'Y'`, tax heads & totals within `±₹1` | `GST_RELEASED` (`total_gst`) |
| `UNVERIFIED` | `GST_HELD` | `UNFILED_IN_2B` | Remains `GST_HELD` in Buyer A's bank |
| `UNVERIFIED` | `FIX_REQUESTED` | `INVALID_GSTIN_CHECKSUM`, `TAX_HEAD_SWAP`, `B2C_OR_WRONG_GSTIN`, or `AMOUNT_OR_ITC_INELIGIBLE` | Remains `GST_HELD`; unlocks Notice Studio |
| `GST_HELD` | `CLEARED_TO_RELEASE` | Month 2 GSTR-2B upload confirms `itcavl === 'Y'` match | `GST_RELEASED` (`+₹36,000` for `DIC/26-27/088`) |
| `FIX_REQUESTED` | `CLEARED_TO_RELEASE` | Amended GSTR-2B matches GSTIN, tax heads, `±₹1` | `GST_RELEASED` |
| `CLEARED_TO_RELEASE` | `SETTLED` | User records NEFT/UPI UTR disbursement | `GST_SETTLED` (`payment_reference`) |

---

## 5. Strict Gemini 3.5 Flash Structured Output Schemas (`@google/genai`)

All Gemini calls use `gemini-3.5-flash-lite` (primary for sub-4s live latency) with `gemini-3.5-flash` secondary fallback and `config: { responseMimeType: "application/json", responseSchema: ... }` via `@google/genai`'s `Type` builder.

### Schema 1: `BillExtractionSchema` (Multimodal Bill Extractor + HSN Sanity Check)

```typescript
import { Type } from "@google/genai";

export const BillExtractionSchema = {
  type: Type.OBJECT,
  properties: {
    supplierName: { type: Type.STRING },
    supplierGstin: { type: Type.STRING },
    buyerGstin: { type: Type.STRING },
    invoiceNumber: { type: Type.STRING },
    invoiceDate: { type: Type.STRING, description: "ISO YYYY-MM-DD" },
    placeOfSupplyStateCode: { type: Type.STRING, description: "2-digit GST state code" },
    hsnCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
    taxableValue: { type: Type.NUMBER },
    cgstAmount: { type: Type.NUMBER },
    sgstAmount: { type: Type.NUMBER },
    igstAmount: { type: Type.NUMBER },
    cessAmount: { type: Type.NUMBER },
    totalAmount: { type: Type.NUMBER },
    taxSlabAnomalyFlag: { type: Type.BOOLEAN },
    taxSlabAnomalyReason: { type: Type.STRING },
    extractionConfidence: { type: Type.NUMBER },
    rawLineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          hsn: { type: Type.STRING },
          qty: { type: Type.NUMBER },
          rate: { type: Type.NUMBER },
          gstPercent: { type: Type.NUMBER },
          taxableAmount: { type: Type.NUMBER },
        },
        required: ["description", "hsn", "taxableAmount"],
      },
    },
  },
  required: [
    "supplierName",
    "supplierGstin",
    "buyerGstin",
    "invoiceNumber",
    "invoiceDate",
    "placeOfSupplyStateCode",
    "taxableValue",
    "cgstAmount",
    "sgstAmount",
    "igstAmount",
    "totalAmount",
    "taxSlabAnomalyFlag",
    "extractionConfidence",
  ],
};
```

### Schema 2: `MismatchImsAnalysisSchema` (Mismatch Root-Cause & GST IMS Guidance)

```typescript
export const MismatchImsAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    mismatchCategory: {
      type: Type.STRING,
      enum: [
        "EXACT_MATCH",
        "FORMAT_DRIFT",
        "UNFILED_VENDOR",
        "TAX_HEAD_SWAP",
        "B2C_OR_WRONG_GSTIN",
        "AMOUNT_MISMATCH",
      ],
    },
    rootCauseSummary: { type: Type.STRING },
    buyerCashImpactExplanation: { type: Type.STRING },
    imsRecommendedAction: {
      type: Type.STRING,
      enum: ["ACCEPT", "REJECT", "KEEP_PENDING"],
    },
    imsRationale: { type: Type.STRING },
    recommendedNextStep: { type: Type.STRING },
  },
  required: [
    "mismatchCategory",
    "rootCauseSummary",
    "buyerCashImpactExplanation",
    "imsRecommendedAction",
    "imsRationale",
    "recommendedNextStep",
  ],
};
```

### Schema 3: `MultilingualNoticeSchema` (Marathi / Hindi / English GSTR-1 Table 9A/9B Notices)

```typescript
export const MultilingualNoticeSchema = {
  type: Type.OBJECT,
  properties: {
    language: { type: Type.STRING, enum: ["mr", "hi", "en"] },
    subject: { type: Type.STRING },
    whatsappMessage: { type: Type.STRING },
    formalEmailBody: { type: Type.STRING },
    requiredVendorActionChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
    legalReference: { type: Type.STRING },
    paymentHoldNoticeLine: { type: Type.STRING },
  },
  required: [
    "language",
    "subject",
    "whatsappMessage",
    "formalEmailBody",
    "requiredVendorActionChecklist",
    "legalReference",
    "paymentHoldNoticeLine",
  ],
};
```

---

## 6. Planned Dec 5 REST API Reference

| Endpoint | Method | Purpose | Deterministic / AI |
|---|---|---|---|
| `/api/health` | `GET` | Cloud Run liveness & SQLite row counts | Deterministic |
| `/api/dashboard?period=112026&outputGst=150000` | `GET` | B→A→C KPIs, retention totals, 180-day watchlist | Deterministic |
| `/api/invoices/extract` | `POST` | Upload WhatsApp/PDF/HTML bill → structured extraction + split-pay preview | Gemini 2.5 Flash + Mod-36 validator |
| `/api/reconcile` | `POST` | Ingest `gstr2b_month1.json` / `gstr2b_month2_resolved.json` → run state transitions | Deterministic + Gemini IMS analysis |
| `/api/notices` | `POST` | Generate Marathi (`mr`), Hindi (`hi`), or English (`en`) Table 9A/9B hold notice | Gemini 2.5 Flash |
| `/api/ledger/release` | `POST` | Mark `CLEARED_TO_RELEASE` invoice as `SETTLED` with NEFT/UPI UTR | Deterministic |

---

## 7. 4-Screen Wireframe Specifications (Canonical Pune B2B Demo)

### Screen 1: B→A→C Cash-Offset Command Center (`/`)
- **Top Header:** Buyer A badge `Pune Precision Auto Components Pvt Ltd (27AAKCA1234B1Z8)`, Return Period switcher (`Month 1: 112026` ↔ `Month 2: 122026 Resolved`), editable **Output GST Collected from Customer C** (`₹1,50,000`).
- **4 KPI Cards (Month 1 vs Month 2):**
  - `Output GST from Customer C`: `₹1,50,000`
  - `Verified ITC Offset`: **`₹45,000`** (Month 1: S1 `₹18,000` + S3 `₹27,000`) → **`₹81,000`** (Month 2: **`+₹36,000` unlocked!**)
  - `GST Retained Safely in Your Bank`: **`₹86,400`** (Month 1: S2 `₹36,000` + S4 `₹21,600` + S5 `₹28,800`) → **`₹50,400`** (Month 2)
  - `Net Cash Payable to Govt`: `₹1,05,000` (M1) → `₹69,000` (M2)
- **B→A→C Cash-Flow Strip & Section 16(2) 180-Day Countdown Watchlist:** Live days-remaining progress bars for all held invoices.

### Screen 2: Bill Ingestion & Gemini Multimodal Extractor (`/ingest`)
- **Left Pane:** Drag-and-drop WhatsApp photo / PDF uploader + 1-click **"Load 5 Pune B2B Demo Bills"** (`01`–`05`).
- **Right Pane:** Parsed `BillExtractionSchema` preview, instant **Mod-36 GSTIN Checksum Badge**, HSN/tax-slab anomaly check, and **Pre-Payment Split Box** (`Pay Base Immediately: ₹X` | `Retain GST in Buyer Bank: ₹Y`).

### Screen 3: GSTR-2B / IMS Reconciliation Workbench (`/reconcile`)
- **Action Bar:** Upload `GSTR-2B JSON` or 1-click load `gstr2b_month1.json` / `gstr2b_month2_resolved.json`.
- **Reconciliation Table:** Displays all 5 bills side-by-side against GSTR-2B, deterministic state badge (`CLEARED_TO_RELEASE`, `GST_HELD`, `FIX_REQUESTED`), diff explanation (`FORMAT_DRIFT_SOFT_MATCH` on `INV/26-27/042` ↔ `42`, `TAX_HEAD_SWAP` on `BMC/26-27/219`, `B2C_OR_WRONG_GSTIN` on `CPS/26-27/315`), and Gemini IMS action pill (`ACCEPT` / `REJECT` / `KEEP_PENDING`).
- **Signature Demo Action:** Clicking **"Upload Month 2 GSTR-2B (Resolved)"** transitions Deccan (`DIC/26-27/088`) from `GST_HELD` → `CLEARED_TO_RELEASE` and fires toast **`+₹36,000 ITC Unlocked!`**.

### Screen 4: Vendor Compliance Ledger & Multilingual Notice Studio (`/vendors`)
- **Left Pane:** Vendor Compliance Reliability Scorecards (`0–100`, Grade A/B/C), retention ledger entries (`BASE_PAID`, `GST_HELD`, `GST_RELEASED`, `GST_SETTLED`), and immutable audit log.
- **Right Pane:** 1-click Notice Studio with **`मराठी (Marathi)` | `हिंदी (Hindi)` | `English`** tabs, WhatsApp message preview citing CGST Table 9A/9B / GSTR-1 filing, and 1-click Copy / Share.

---

## 8. Dec 5 Pune Metro Train Sprint Runbook (10:30 AM – 2:00 PM IST)

| Time Window (IST) | Location / Leg | Milestone | Concrete Tasks & Exit Check |
|---|---|---|---|
| **10:30 – 11:00 AM** | Station Pre-Boarding | Environment Ready | Verify `.env` (`GEMINI_API_KEY`), Node v22, Docker, `gcloud`, and `node scripts/validate_fixtures.mjs` passing offline. |
| **11:00 – 11:45 AM** | Metro Leg 1 (Civil Court → Maan) | Scaffold + SQLite + Deterministic Engine | `npx create-next-app@latest` (TS + Tailwind), install `better-sqlite3` & `@google/genai`, create 6-table DDL + `fixtures/` cold-boot seeder, implement `gstin.ts`, `normalizer.ts`, `reconcile.ts`, `stateMachine.ts`, `timer180.ts`. |
| **11:45 AM – 12:30 PM** | Metro Turnaround | REST APIs + Gemini 2.5 Flash | Implement `/api/health`, `/api/dashboard`, `/api/invoices/extract`, `/api/reconcile`, `/api/notices`, `/api/ledger/release` with strict `responseSchema` + offline fallback. |
| **12:30 – 1:15 PM** | Metro Leg 2 (Maan → Civil Court) | 4-Screen UI & Demo Flow | Wire `/`, `/ingest`, `/reconcile`, `/vendors`; verify `₹86,400` blocked → Month 2 **`+₹36,000` unlock** → Marathi/Hindi/English notice generation. |
| **1:15 – 1:45 PM** | Metro Bhavan | Cloud Run Build & Deploy | Write production multi-stage `Dockerfile` (`output: "standalone"`), run `gcloud run deploy itc-lock --source . --region asia-south1 --port 8080 --allow-unauthenticated --set-env-vars ...`. |
| **1:45 – 2:00 PM** | Before Code Freeze | E2E Verification & Stage 2 Submit | Verify `https://<cloud-run-url>/api/health` returns `200 OK`, smoke-test all 5 scenarios in browser, submit Stage 2 (`<250`-word pitch + live Cloud Run URL). |

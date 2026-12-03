# ITC-Lock

**Pre-payment GST retention and GSTR-2B/IMS reconciliation engine for Indian SMBs (`₹20L–₹5Cr` turnover), stopping Input Tax Credit (ITC) cash leakage before money leaves the buyer's bank account.** Built for **DevFest Pune 2026 — Build with Gemini: Pune Metro Edition** (*Local Business and Creator Tools* track) by solo developer **Kedar Jadhav**.

> **CRITICAL HACKATHON RULE COMPLIANCE:** *"Plan and sketch beforehand, but the prototype must be built on 5 Dec."*
> This repository intentionally contains **only** rule-compliant pre-event artifacts: architectural blueprints, Stage 1 Luma submission copy, Google Cloud setup guide, verified synthetic GSTR-2B & Indian GST invoice fixtures, an offline fixture validator, and the organizer-requested `cloudrun-smoke-test/` healthcheck container. **Zero prototype application code** (`Next.js` app, `SQLite` runtime, or `@google/genai` runtime code) exists prior to Saturday, Dec 5, 2026.

---

## Table of Contents

- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Architecture](#architecture)
- [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Testing](#testing)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Contributing & Dec 5 Sprint Roadmap](#contributing--dec-5-sprint-roadmap)
- [License](#license)

---

## Key Features

- **Solves the Real `B → A → C` ITC Cash-Offset Problem:** When Business A buys from Supplier B (`₹1,00,000` base + `₹18,000` GST = `₹1,18,000`), A does not get a direct cash refund from the government. When A later sells to Customer C and collects `₹25,000` Output GST, A can offset the `₹18,000` ITC and remit only net `₹7,000`—**strictly if** Supplier B filed accurately in GSTR-1 so it appears in A's official `GSTR-2B`. If B delays, omits, swaps `IGST` for `CGST+SGST`, or tags B2C/wrong GSTIN, A's `₹18,000` ITC is blocked and A pays the full `₹25,000` in cash while chasing B.
- **Zero-Escrow Split-Payment Retention:** Money never leaves Buyer A's custody or enters a third-party pool (zero RBI Payment Aggregator / escrow license required). A pays the **Base Amount** to Supplier B immediately and retains only the **GST amount** inside A's *own* bank account via a deterministic retention ledger until GSTR-2B clears it.
- **Strict Deterministic Core vs. Gemini 2.5 Flash Boundary:**
  - *Deterministic Financial Engine:* 15-character GSTIN Base-36 Mod-36 checksum validation, two-tier invoice-number normalization (`INV/26-27/042` ↔ `42`), `±₹1` (`±100 paise`) GSTR-2B reconciliation, tax-head validation, Vendor Compliance Reliability Score (`0–100`), Section 16(2) 180-day payment timer, and 5-state Payment-Hold State Machine (`UNVERIFIED → GST_HELD → FIX_REQUESTED → CLEARED_TO_RELEASE → SETTLED`).
  - *Gemini 2.5 Flash (`@google/genai` Structured Outputs):* Multimodal extraction from unstructured Indian WhatsApp/PDF supplier bills, HSN/tax-slab anomaly detection, GST Invoice Management System (`IMS`: `ACCEPT` / `REJECT` / `KEEP_PENDING`) root-cause analysis, and multilingual **Marathi / Hindi / English** GSTR-1 Table 9A/9B vendor recovery notices.
- **Section 16(2) 180-Day Safety Timer:** Built-in statutory countdown (`0–149d` Green, `150–164d` Amber CA alert, `165–179d` Red escalation, `≥180d` Rule 37 reversal warning) ensures retained GST never triggers accidental ITC reversal under the second proviso to Section 16(2).
- **Offline Pune B2B Demo Pack (`fixtures/`):** 5 realistic Indian GST scenarios totaling `₹7,30,000` base / `₹1,31,400` GST (`₹86,400` blocked in Month 1 → **`+₹36,000` unlocked** in Month 2), mathematically verified by [`scripts/validate_fixtures.mjs`](./scripts/validate_fixtures.mjs).

---

## Tech Stack

### Active Today (Pre-Event Readiness & Verification)

- **Runtime:** Node.js `v22.17.1+` (zero-dependency ESM scripts and healthcheck server)
- **Fixtures & Validation:** Official GSTN `GSTR-2B` JSON (`data.docdata.b2b[]`), printable HTML Indian GST Tax Invoices, Base-36 Mod-36 checksum validator
- **Container & Cloud Readiness:** Docker (`node:22-alpine`), Google Cloud Run (`asia-south1`, port `8080`)

### Planned for Dec 5 Prototype Sprint

- **Framework:** Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Database:** Embedded SQLite via `better-sqlite3` (`WAL` mode, all monetary values in integer `paise`, cold-boot auto-seeded from `fixtures/`)
- **AI Core:** `@google/genai` SDK calling `gemini-2.5-flash` with strict `responseMimeType: "application/json"` and `responseSchema`
- **Deployment Target:** Single-container Docker image on Google Cloud Run (`asia-south1`)

---

## Prerequisites

Assuming a fresh Windows, macOS, or Linux machine:

- **Node.js 22.x or higher** (`node -v` → `v22.17.1+` verified)
- **Git 2.48 or higher** (`git --version`)
- **Google Cloud Account** with an active Billing Account and **`gcloud` CLI** (for Cloud Run deployment — see [`GCP_SETUP_GUIDE.md`](./GCP_SETUP_GUIDE.md))
- **Google AI Studio API Key** (`GEMINI_API_KEY` from `https://aistudio.google.com/app/apikey` — required for the Dec 5 sprint)
- **Docker 24+ (Optional locally):** Only needed if building containers locally; Google Cloud Build builds containers remotely via `gcloud run deploy --source .`

---

## Getting Started

### 1. Clone the Repository

Clone the pre-event repository onto your local machine:

```bash
git clone git@github.com:KedarJ10-design/itc-lock.git
cd itc-lock
```

*(Or via HTTPS if SSH keys are not yet configured: `git clone https://github.com/KedarJ10-design/itc-lock.git`)*

### 2. Environment Setup

Copy the example environment file to create your local `.env` (already ignored by `.gitignore`):

```bash
# macOS / Linux / Git Bash
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

Configure the variables in `.env` (details in [Environment Variables](#environment-variables)):

| Variable | Description | Example |
|---|---|---|
| `PORT` | HTTP server port (`8080` required by Cloud Run) | `8080` |
| `GEMINI_API_KEY` | Google AI Studio key for `gemini-2.5-flash` (Dec 5 sprint) | `AIzaSy...` |
| `NODE_ENV` | Node runtime environment | `development` |
| `DATABASE_PATH` | SQLite file path for Dec 5 prototype | `./data/itc-lock.db` |

### 3. Validate Fixtures & Deterministic Math

Run the zero-dependency fixture validator to verify both GSTR-2B JSON files, all 5 printable Indian GST HTML invoices, all 7 Base-36 Mod-36 GSTIN checksums, and Month 1 → Month 2 Rupee reconciliation totals:

```bash
node scripts/validate_fixtures.mjs
```

Expected output (exit code `0`):

```text
=== ITC-Lock Fixture & Reconciliation Validation PASSED ===
{
  "buyerGstin": "27AAKCA1234B1Z8",
  "gstinsValidatedMod36": 7,
  "invoicesParsed": 5,
  "totalBase": 730000,
  "totalGst": 131400,
  "totalGross": 861400,
  "month1": {
    "rtnprd": "112026",
    "itcsumm": {
      "itcavl": {
        "txval": 250000,
        "igst": 0,
        "cgst": 22500,
        "sgst": 22500,
        "cess": 0
      },
      "itcunavl": {
        "txval": 120000,
        "igst": 0,
        "cgst": 10800,
        "sgst": 10800,
        "cess": 0
      }
    },
    "m1Cleared": 45000,
    "m1Blocked": 86400,
    "unfiledBlocked": 36000,
    "taxHeadSwapBlocked": 21600,
    "b2cBlocked": 28800
  },
  "month2": {
    "rtnprd": "122026",
    "itcsumm": {
      "itcavl": {
        "txval": 450000,
        "igst": 0,
        "cgst": 40500,
        "sgst": 40500,
        "cess": 0
      },
      "itcunavl": {
        "txval": 120000,
        "igst": 0,
        "cgst": 10800,
        "sgst": 10800,
        "cess": 0
      }
    },
    "m2Cleared": 81000,
    "m2Blocked": 50400,
    "unlocked": 36000
  }
}
```

### 4. Start the Local Cloud Run Smoke-Test Server

Verify the pre-event Cloud Run healthcheck container entrypoint locally on port `8080`:

```bash
node cloudrun-smoke-test/server.mjs
```

In a second terminal, query `/` or `/health`:

```bash
curl http://localhost:8080/health
```

Expected `200 OK` JSON response:

```json
{
  "status": "ok",
  "service": "itc-lock-smoke",
  "phase": "pre-event-readiness",
  "compliance": "Plan and sketch beforehand; prototype built on 5 Dec",
  "port": 8080,
  "timestamp": "2026-12-03T14:40:00.000Z"
}
```

---

## Architecture

For complete SQLite DDL, Gemini 2.5 Flash JSON schemas, 4-screen UI wireframes, and the minute-by-minute Dec 5 Pune Metro sprint schedule, read **[`ARCHITECTURE.md`](./ARCHITECTURE.md)**. For Stage 1 Luma submission text and Jury Q&A defense, read **[`SUBMISSION_STAGE1.md`](./SUBMISSION_STAGE1.md)**.

### Directory Structure

```text
itc-lock/
├── README.md                                  # Project overview, setup, testing, & deployment guide
├── SUBMISSION_STAGE1.md                       # Copy-paste Luma Stage 1 fields, <250w Stage 2 pitch, & Jury Q&A
├── ARCHITECTURE.md                            # Complete Dec 5 blueprint, 6-table DDL, Gemini schemas, & sprint runbook
├── GCP_SETUP_GUIDE.md                         # Windows gcloud / Cloud Shell, API enablement, & Cloud Run deploy steps
├── .gitignore                                 # Secrets, node_modules, .next, *.db, OS/IDE ignores
├── .env.example                               # PORT, GEMINI_API_KEY, DATABASE_PATH template
├── fixtures/
│   ├── gstr2b_month1.json                     # Official GSTN data.docdata.b2b JSON (Month 1: 112026)
│   ├── gstr2b_month2_resolved.json            # Official GSTN data.docdata.b2b JSON (Month 2: 122026 — unlocks +₹36,000)
│   └── sample_invoices/
│       ├── README.md                          # Guide to the 5 Pune B2B test scenarios & Rupee totals
│       ├── 01_sahyadri_exact_match.html       # Scenario 1: Exact match (₹1,00,000 + ₹18,000 = ₹1,18,000)
│       ├── 02_deccan_unfiled_36k.html         # Scenario 2: Unfiled M1 → Unlocked M2 (₹2,00,000 + ₹36,000 = ₹2,36,000)
│       ├── 03_pimpri_format_drift_042.html    # Scenario 3: INV/26-27/042 ↔ 42 drift (₹1,50,000 + ₹27,000 = ₹1,77,000)
│       ├── 04_bengaluru_tax_head_swap.html    # Scenario 4: Inter-state IGST vs CGST+SGST swap (₹1,20,000 + ₹21,600)
│       └── 05_chakan_b2c_wrong_gstin_28k.html # Scenario 5: B2C / wrong GSTIN blocking ₹28,800 (₹1,60,000 + ₹28,800)
├── scripts/
│   └── validate_fixtures.mjs                  # Zero-dep ESM validator (Mod-36 GSTINs, itcsumm, Rupee reconciliation)
└── cloudrun-smoke-test/
    ├── server.mjs                             # Minimal Node 22 HTTP healthcheck on PORT || 8080 (/ and /health)
    └── Dockerfile                             # node:22-alpine container exposing 8080
```

*(Note: `app/`, `src/`, `package.json`, `*.db`, and `@google/genai` runtime files are intentionally absent until Saturday, Dec 5, 2026.)*

### System & Boundary Diagram (Deterministic vs. Gemini 2.5 Flash)

```mermaid
flowchart TB
    User["SMB Owner / CA (Browser)"] -->|"Bill Photo/PDF & GSTR-2B JSON"| NextUI["Next.js 15 App Router (Dec 5)"]
    NextUI -->|"REST API"| DetEngine["Deterministic Financial Engine (TS)"]
    NextUI -->|"Unstructured Tasks"| Gemini["Gemini 2.5 Flash (@google/genai JSON)"]

    subgraph Core["Deterministic Boundary (Zero LLM Math)"]
        DetEngine --> GSTIN["15-Char GSTIN Mod-36 Checksum"]
        DetEngine --> Norm["Invoice No. Normalizer (042 <-> 42)"]
        DetEngine --> Recon["±₹1 & Tax-Head Reconciler"]
        DetEngine --> Timer["Sec 16(2) 180-Day Safety Timer"]
        DetEngine --> SM["5-State Payment-Hold Machine"]
    end

    subgraph AI["Gemini 2.5 Flash Boundary"]
        Gemini --> Ext["Bill OCR + HSN Anomaly Check"]
        Gemini --> IMS["IMS Action Reasoner (Accept/Reject/Pending)"]
        Gemini --> Notice["Marathi / Hindi / English Table 9A/9B Notices"]
    end

    DetEngine <-->|"better-sqlite3 (WAL, Paise)"| DB[("SQLite 6-Table Ledger")]
    Gemini -->|"Validated responseSchema"| DetEngine
    Fixtures["fixtures/ Pune B2B Demo Pack"] -->|"Offline Validation & Dec 5 Seed"| DB
```

### Request Lifecycle & Data Flow

1. **Bill Intake (`/ingest`):** Buyer A uploads a WhatsApp photo, PDF, or sample HTML bill. Gemini 2.5 Flash extracts structured invoice fields (`BillExtractionSchema`), and deterministic code validates both GSTINs via Base-36 Mod-36 checksum before computing the split payment: **Pay Base Now** (`taxableValue`) vs. **Retain GST in Buyer Bank** (`totalGst`).
2. **Ledger Initialization:** Invoice enters `UNVERIFIED`; `retention_ledger` records `BASE_PAID` and `GST_HELD` inside Buyer A's own bank ledger.
3. **GSTR-2B Reconciliation (`/reconcile`):** Buyer A uploads official `GSTR-2B JSON` (`data.docdata.b2b`). Deterministic engine runs Tier-1 exact match and Tier-2 format-drift soft match (`±₹1`, `±3 days`), verifies `cgst`/`sgst`/`igst` and `pos`, and transitions states:
   - Exact or format-drift match with `itcavl === "Y"` → `CLEARED_TO_RELEASE`
   - Absent & unfiled in GSTR-1 → `GST_HELD` (`UNFILED_IN_2B`)
   - Tax-head swap, invalid GSTIN, or B2C/wrong recipient GSTIN → `FIX_REQUESTED`
4. **AI Mismatch & Multilingual Recovery (`/vendors`):** Gemini 2.5 Flash explains root cause + IMS recommendation (`ACCEPT` / `REJECT` / `KEEP_PENDING`) and drafts a 1-click Marathi/Hindi/English WhatsApp/email notice citing CGST Table 9A/9B.
5. **Month 2 Unlock:** Re-running reconciliation with `gstr2b_month2_resolved.json` transitions `DIC/26-27/088` from `GST_HELD` → `CLEARED_TO_RELEASE`, unlocking **`+₹36,000`** for safe release.

### Key Components & Planned Database Schema

| Table | Purpose (Dec 5 SQLite WAL Schema) |
|---|---|
| `vendors` | Supplier GSTIN, state code, preferred notice language (`mr`/`hi`/`en`), `compliance_score` (`0–100`) |
| `invoices` | Raw & normalized invoice numbers, `due_date_180d`, integer-`paise` tax breakup, Payment-Hold `status`, `ims_recommendation` |
| `gstr2b_entries` | Imported official GSTN `docdata.b2b` documents (`return_period`, `ctin`, `inum`, `dt`, `itcavl`, `paise` amounts) |
| `reconciliation_runs` | Period snapshots storing `output_gst_paise`, `total_itc_cleared_paise`, `total_itc_blocked_paise`, `total_itc_unlocked_paise` |
| `retention_ledger` | Zero-escrow buyer-bank ledger (`BASE_PAID`, `GST_HELD`, `GST_RELEASED`, `GST_SETTLED` + UTR reference) |
| `audit_logs` | Immutable audit trail attributing every action to `SYSTEM_ENGINE`, `GEMINI_2_5_FLASH`, or `USER_CA` |

---

## Environment Variables

### Required

| Variable | Description | How to Get |
|---|---|---|
| `PORT` | HTTP listening port (`8080` injected automatically by Cloud Run) | Set to `8080` locally |
| `GEMINI_API_KEY` | Google AI Studio key for `@google/genai` `gemini-2.5-flash` (used Dec 5) | Create at [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) |

### Optional

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | Runtime environment mode | `development` |
| `DATABASE_PATH` | SQLite database file path (Dec 5 prototype) | `./data/itc-lock.db` (locally) / `/tmp/itc-lock.db` (Cloud Run) |

### Environment-Specific Configuration

**Development (`.env`):**

```env
PORT=8080
GEMINI_API_KEY=your_google_ai_studio_api_key_here
NODE_ENV=development
DATABASE_PATH=./data/itc-lock.db
```

**Production (Google Cloud Run):**

```env
PORT=8080
NODE_ENV=production
DATABASE_PATH=/tmp/itc-lock.db
GEMINI_API_KEY=<injected via --set-env-vars or Secret Manager>
```

---

## Available Scripts

| Command | Description |
|---|---|
| `node scripts/validate_fixtures.mjs` | Validates all 7 GSTIN Mod-36 checksums, `itcsumm` sums, 5 HTML invoices, and Month 1 / Month 2 Rupee reconciliation totals |
| `node cloudrun-smoke-test/server.mjs` | Starts the pre-event Cloud Run healthcheck HTTP server on `0.0.0.0:8080` (`/` and `/health`) |
| `docker build -t itc-lock-smoke ./cloudrun-smoke-test` | Builds the `node:22-alpine` smoke-test container image locally |
| `gcloud run deploy itc-lock-smoke --source ./cloudrun-smoke-test --region asia-south1 --allow-unauthenticated` | Builds via Cloud Build and deploys the pre-event readiness check to Google Cloud Run (Mumbai) |

---

## Testing

### Running Verification Checks

```bash
# 1. Run deterministic fixture & reconciliation suite (must exit 0)
node scripts/validate_fixtures.mjs

# 2. Verify Cloud Run smoke-test endpoints locally (PowerShell one-liner)
$p = Start-Process node -ArgumentList "cloudrun-smoke-test/server.mjs" -PassThru; Start-Sleep -Seconds 1; Invoke-RestMethod http://localhost:8080/health; Stop-Process -Id $p.Id
```

### Fixture Scenarios Verified (`fixtures/sample_invoices/`)

| Scenario | Supplier & Invoice | Base (₹) | GST (₹) | M1 Outcome | M2 Outcome |
|---|---|---:|---:|---|---|
| **1. Exact Match** | Sahyadri Fasteners (`SFA/26-27/101`) | `1,00,000` | `18,000` | `CLEARED_TO_RELEASE` | `CLEARED_TO_RELEASE` |
| **2. Unfiled Vendor** | Deccan Coatings (`DIC/26-27/088`) | `2,00,000` | `36,000` | `GST_HELD` (**Blocks ₹36,000**) | `CLEARED_TO_RELEASE` (**Unlocks +₹36,000**) |
| **3. Format Drift** | Pimpri CNC (`INV/26-27/042` ↔ `42`) | `1,50,000` | `27,000` | `CLEARED_TO_RELEASE` (`FORMAT_DRIFT_SOFT_MATCH`) | `CLEARED_TO_RELEASE` |
| **4. Tax-Head Swap** | Bengaluru Micro-Controls (`BMC/26-27/219`) | `1,20,000` | `21,600` | `FIX_REQUESTED` (`TAX_HEAD_SWAP`: Bill IGST vs 2B CGST+SGST) | `FIX_REQUESTED` |
| **5. B2C / Wrong GSTIN** | Chakan Packaging (`CPS/26-27/315`) | `1,60,000` | `28,800` | `FIX_REQUESTED` (**Blocks ₹28,800** — `27AAKCA9999B1Z4`) | `FIX_REQUESTED` |

Total Base: **`₹7,30,000`** | Total GST: **`₹1,31,400`** | Month 1 Cleared/Blocked: **`₹45,000` / `₹86,400`** | Month 2 Cleared/Blocked: **`₹81,000` / `₹50,400`** (`+₹36,000` unlocked).

---

## Deployment

Full step-by-step instructions (including installing `gcloud` on Windows, Cloud Shell fallback, enabling APIs, and obtaining `GEMINI_API_KEY`) are in **[`GCP_SETUP_GUIDE.md`](./GCP_SETUP_GUIDE.md)**.

### Docker (Local Smoke-Test Verification)

```bash
docker build -t itc-lock-smoke ./cloudrun-smoke-test
docker run --rm -p 8080:8080 itc-lock-smoke
```

### Google Cloud Run (`asia-south1`)

```bash
# Enable required Google Cloud services (once per project)
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Deploy pre-event smoke test
gcloud run deploy itc-lock-smoke \
  --source ./cloudrun-smoke-test \
  --region asia-south1 \
  --allow-unauthenticated
```

---

## Troubleshooting

### Port `8080` Already in Use

**Error:** `Error: listen EADDRINUSE: address already in use 0.0.0.0:8080`

**Solution:** Run with a custom local port (`PORT=8081 node cloudrun-smoke-test/server.mjs` in bash, or `$env:PORT=8081; node cloudrun-smoke-test/server.mjs` in PowerShell). Keep `PORT=8080` in `Dockerfile` for Cloud Run.

### `gcloud run deploy` Fails with Permission or API Error

**Error:** `PERMISSION_DENIED` or `API [run.googleapis.com / cloudbuild.googleapis.com] not enabled`

**Solution:** Verify an active Billing Account is linked to your GCP project in Console → Billing, then run:
```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

### GitHub SSH Push Fails on Windows (`MSYS2` or `main` vs `master`)

**Error:** `NtCreateDirectoryObject ... 0xC0000022` or `src refspec main does not match any`

**Solution:**
1. Ensure local branch is named `main`: `git branch -M main`
2. Force Git on Windows to use native Windows OpenSSH:
   ```powershell
   $env:GIT_SSH_COMMAND = "C:/Windows/System32/OpenSSH/ssh.exe"
   git push -u origin main
   ```

### GSTIN Checksum Validation Failure in `validate_fixtures.mjs`

**Error:** `AssertionError: ... failed Mod-36 checksum`

**Solution:** Indian GSTINs enforce a weighted Base-36 Mod-36 check digit at index `14`. If editing any synthetic PAN or state prefix in `fixtures/`, recompute the 15th character using the Mod-36 algorithm documented in [`ARCHITECTURE.md`](./ARCHITECTURE.md#31-15-character-gstin-format--official-base-36-mod-36-checksum).

---

## Contributing & Dec 5 Sprint Roadmap

Built as a solo entry by **Kedar Jadhav** ([Portfolio](https://kdresume.vercel.app/) | [GitHub](https://github.com/KedarJ10-design)) for **DevFest Pune 2026**.

- **Dec 3 (Pre-Event — Complete):** Architecture blueprint, Stage 1 Luma copy, GCP/Gemini setup guide, verified Pune B2B fixtures + validator, and Cloud Run smoke-test container.
- **Dec 5 (11:00 AM–2:00 PM IST Pune Metro Sprint):** Build Next.js 15 + SQLite (`paise` ledger) + `@google/genai` (`gemini-2.5-flash`) 4-screen prototype, deploy live container to Cloud Run (`asia-south1`), and submit Stage 2.

---

## License

MIT License — created for DevFest Pune 2026 (*Build with Gemini: Pune Metro Edition*).

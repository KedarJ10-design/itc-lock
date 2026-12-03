# Sample Indian GST Tax Invoices (Pune B2B Demo Pack)

This directory contains **5 self-contained, printable HTML-to-PDF Indian GST Tax Invoices** representing the 5 core B→A→C Input Tax Credit (ITC) reconciliation scenarios for **Buyer A (`Pune Precision Auto Components Pvt Ltd`, GSTIN `27AAKCA1234B1Z8`, Maharashtra `27`)**.

Each HTML file renders a realistic GST Tax Invoice (with HSN summary, GSTINs, Place of Supply, CGST/SGST/IGST breakup, and bank split-payment note) **and** embeds a `<script type="application/json" id="invoice-metadata">` block matching the visible invoice so [`scripts/validate_fixtures.mjs`](../../scripts/validate_fixtures.mjs) can deterministically verify both GSTR-2B fixtures and invoice math offline.

## Scenario Matrix

| # | File | Supplier B (GSTIN) | Invoice No & Date | Base (₹) | Tax Breakup (₹) | Gross (₹) | Month 1 (`112026`) | Month 2 (`122026`) |
|---|---|---|---|---:|---|---:|---|---|
| **1** | [`01_sahyadri_exact_match.html`](./01_sahyadri_exact_match.html) | Sahyadri Fasteners & Alloys LLP (`27AABCS4512D1ZS`) | `SFA/26-27/101` (`05-11-2026`) | `1,00,000` | CGST `9,000` + SGST `9,000` (`18,000`) | `1,18,000` | `CLEARED_TO_RELEASE` (Exact match) | `CLEARED_TO_RELEASE` |
| **2** | [`02_deccan_unfiled_36k.html`](./02_deccan_unfiled_36k.html) | Deccan Industrial Coatings Pvt Ltd (`27AADCM7823E1ZI`) | `DIC/26-27/088` (`10-11-2026`) | `2,00,000` | CGST `18,000` + SGST `18,000` (`36,000`) | `2,36,000` | `GST_HELD` (**Unfiled — blocks ₹36,000**) | `CLEARED_TO_RELEASE` (**Unlocks +₹36,000!**) |
| **3** | [`03_pimpri_format_drift_042.html`](./03_pimpri_format_drift_042.html) | Pimpri CNC Tooling Works (`27AAHPM9104F1ZR`) | `INV/26-27/042` (`12-11-2026`) | `1,50,000` | CGST `13,500` + SGST `13,500` (`27,000`) | `1,77,000` | `CLEARED_TO_RELEASE` (`FORMAT_DRIFT_SOFT_MATCH` ↔ `inum: "42"`) | `CLEARED_TO_RELEASE` |
| **4** | [`04_bengaluru_tax_head_swap.html`](./04_bengaluru_tax_head_swap.html) | Bengaluru Micro-Controls Pvt Ltd (`29AAJCB3318G1ZP`) | `BMC/26-27/219` (`15-11-2026`) | `1,20,000` | Bill: IGST `21,600` (`pos: "27"`) | `1,41,600` | `FIX_REQUESTED` (`TAX_HEAD_SWAP` — 2B filed CGST `10,800` + SGST `10,800`, `pos: "29"`, `itcavl: "N"`) | `FIX_REQUESTED` |
| **5** | [`05_chakan_b2c_wrong_gstin_28k.html`](./05_chakan_b2c_wrong_gstin_28k.html) | Chakan Packaging Solutions (`27AAKPM6641H1ZG`) | `CPS/26-27/315` (`18-11-2026`) | `1,60,000` | CGST `14,400` + SGST `14,400` (`28,800`) | `1,88,800` | `FIX_REQUESTED` (`B2C_OR_WRONG_GSTIN` `27AAKCA9999B1Z4` — **blocks ₹28,800**) | `FIX_REQUESTED` |

## Aggregate Totals

- **Total Taxable Base:** `₹7,30,000`
- **Total GST:** `₹1,31,400`
- **Total Gross Invoice Value:** `₹8,61,400`
- **Month 1 Cleared ITC:** `₹45,000` (Scenario 1 `₹18,000` + Scenario 3 `₹27,000`)
- **Month 1 Blocked / Retained in Buyer Bank:** `₹86,400` (Scenario 2 `₹36,000` + Scenario 4 `₹21,600` + Scenario 5 `₹28,800`)
- **Month 2 Cleared ITC:** `₹81,000` (**`+₹36,000` unlocked** when Deccan files `DIC/26-27/088`)
- **Month 2 Remaining Blocked:** `₹50,400` (Scenario 4 `₹21,600` + Scenario 5 `₹28,800`)

## Printing to PDF (Optional for Multimodal Gemini Testing on Dec 5)

Open any `.html` file in Chrome/Edge and press `Ctrl+P` → **Save as PDF** (A4, Background graphics enabled) to test Gemini 2.5 Flash multimodal PDF/screenshot extraction on Dec 5.

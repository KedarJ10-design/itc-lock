# ITC-Lock — Stage 1 & Stage 2 Hackathon Submission Copy (`DevFest Pune 2026`)

> **CRITICAL RULE COMPLIANCE:** *"Plan and sketch beforehand, but the prototype must be built on 5 Dec."*
> This document contains the exact copy-paste responses for **Stage 1 (Due Thu, Dec 3, 2026 at 11:59 PM IST)** on Luma (`https://luma.com/p0js3216`), the **Stage 2 `<250`-word pitch** for Saturday, Dec 5, 2026, competitive positioning, and a 5-point Jury Q&A Defense Cheat Sheet.

---

## 1. Exact Luma Stage 1 Form Fields (`https://luma.com/p0js3216`)

| Luma Form Field | Exact Copy-Paste Value |
|---|---|
| **Team Size** | `1` *(Solo — Kedar Jadhav)* |
| **Pick one challenge theme** | `Local Business and Creator Tools` |
| **More details about your solution** | *(Copy the full Stage 1 block in Section 2 below)* |
| **Live Cloud Run URL and Source Repository** | `https://github.com/KedarJ10-design/itc-lock` *(Note: Per the "prototype must be built on 5 Dec" rule, this repository currently holds our pre-event architecture, GSTR-2B/invoice demo fixtures, fixture validator, and organizer-requested Cloud Run readiness smoke-test; the full live Cloud Run prototype URL will be built and deployed during the Dec 5 Pune Metro sprint.)* |
| **Additional links** | `https://kdresume.vercel.app/`<br>`https://github.com/KedarJ10-design/Team7`<br>`https://github.com/KedarJ10-design/mahayatri_2.0` |

---

## 2. Copy-Paste Text for `"More details about your solution"` (Stage 1)

```text
ITC-Lock — Pre-Payment GST Retention & GSTR-2B/IMS Reconciliation Engine for Indian SMBs

The Real B → A → C Working-Capital Problem:
When a GST-registered Indian SMB (Business A, ₹20L–₹5Cr turnover) buys from Supplier B for ₹1,00,000 + ₹18,000 GST (₹1,18,000 total), A does not get a direct cash refund from the government. Later, when A sells to Customer C and collects ₹25,000 Output GST, A offsets the ₹18,000 Input Tax Credit (ITC) paid to B and remits only net ₹7,000 to the government — STRICTLY IF Supplier B files the invoice accurately in GSTR-1 so it appears in A's official GSTR-2B. If B delays, omits the invoice, swaps IGST for CGST+SGST, or enters a wrong GSTIN/B2C tag, A's ₹18,000 ITC is blocked. A must pay the full ₹25,000 in cash while chasing B, who already received ₹1,18,000.

Our Non-Wrapper Solution (Zero RBI Escrow Custody):
ITC-Lock puts a deterministic pre-payment split-payment gate before cash leaves A's bank account. Business A pays Base ₹1,00,000 to Supplier B immediately and retains only the ₹18,000 GST inside A's OWN bank account via a retention ledger (zero RBI escrow/PA custody required), governed by a Section 16(2) 180-day payment-rule safety timer (Day 150/165 alerts) and a 5-state Payment-Hold State Machine (UNVERIFIED → GST_HELD → FIX_REQUESTED → CLEARED_TO_RELEASE → SETTLED).

Strict Gemini 2.5 Flash vs. Deterministic Financial Engine Boundary:
- Deterministic TypeScript + SQLite Engine: 15-character GSTIN Mod-36 checksum validation, two-tier invoice-number normalization (INV/26-27/042 ↔ 42), ±₹1 integer-paise GSTR-2B JSON reconciliation, tax-head validation, Vendor Compliance Reliability Score, 180-day safety timer, and state transitions.
- Gemini 2.5 Flash (@google/genai Structured Outputs): Scoped strictly to unstructured intelligence deterministic code cannot do — multimodal extraction from chaotic Indian WhatsApp/PDF supplier bills, HSN/tax-slab anomaly checks, mismatch & GST Invoice Management System (IMS: ACCEPT / REJECT / KEEP_PENDING) guidance, and multilingual Marathi / Hindi / English GSTR-1 Table 9A/9B vendor recovery notices.

Why We Win & Dec 5 Build Plan:
Enterprise tools (ClearTax MaxITC) lock payment holds behind expensive SAP/Oracle ERPs; SMB tools (TallyPrime, Zoho Books, Vyapar) reconcile only POST-payment after cash has already leaked. ITC-Lock works alongside Tally and CAs with zero ERP replacement. Our pre-event repo contains the full architecture, verified Pune B2B GSTR-2B fixtures, and Cloud Run smoke-test; on Dec 5 aboard the Pune Metro, we will build and deploy the single-container Next.js 15 + SQLite + Gemini 2.5 Flash prototype to Google Cloud Run (asia-south1).
```

---

## 3. Stage 2 Condensed Pitch (`<250` Words — Ready for Dec 5)

> Word count below: **194 words** (strictly under the 250-word Stage 2 limit).

```text
Indian SMBs (₹20L–₹5Cr) lose working capital every month to the B→A→C GST trap: Business A pays Supplier B ₹1,00,000 + ₹18,000 GST (₹1,18,000), expecting to offset that ₹18,000 Input Tax Credit (ITC) against ₹25,000 Output GST collected from Customer C and remit only net ₹7,000. If B delays GSTR-1 filing, swaps IGST for CGST+SGST, or files under B2C/wrong GSTIN, A's ₹18,000 ITC is blocked—forcing A to pay ₹25,000 in cash while chasing B.

ITC-Lock solves this with a zero-escrow Pre-Payment GST Retention & GSTR-2B/IMS Reconciliation Engine. Buyer A pays Base immediately and retains GST inside A's own bank account until GSTR-2B verifies the credit, protected by a Section 16(2) 180-day safety timer and a 5-state Payment-Hold State Machine.

Our deterministic TypeScript + SQLite (integer-paise) engine handles 15-character GSTIN Mod-36 checksums, invoice-number normalization (INV/26-27/042 ↔ 42), ±₹1/tax-head reconciliation, and Vendor Compliance Scores. Gemini 2.5 Flash handles only unstructured tasks via strict JSON schemas: multimodal WhatsApp/PDF bill extraction, HSN slab checks, GST IMS (Accept/Reject/Keep Pending) reasoning, and Marathi/Hindi/English Table 9A/9B vendor notices.

Unlike post-payment tools (TallyPrime, Zoho Books, Vyapar) or SAP-only ClearTax MaxITC, ITC-Lock protects SMB cash before it leaves the bank—deployed on Google Cloud Run.
```

---

## 4. Competitive Positioning Matrix

| Capability | ClearTax MaxITC | TallyPrime / Zoho Books / Vyapar / Munim | **ITC-Lock (Ours)** |
|---|---|---|---|
| **Target Customer** | Large Enterprises (SAP / Oracle ERPs) | General SMBs & Accountants | **₹20L–₹5Cr Indian SMBs + CAs** |
| **ERP Lock-In / Pricing** | Quote-based enterprise rollout | Full accounting suite migration/entry | **Zero ERP lock-in; works alongside Tally & CAs** |
| **When ITC Check Runs** | Enterprise ERP workflow only | **Post-payment** (after 100% cash ₹1,18,000 is already wired!) | **Pre-payment split gate** (Pay Base ₹1,00,000 now, Retain GST ₹18,000 in A's bank) |
| **Escrow / Regulatory Overhead** | Custom ERP payment hold | None (no hold workflow) | **Zero RBI escrow custody** (cash stays in Buyer A's own bank account) |
| **WhatsApp / PDF Bill Intake** | Enterprise OCR / ERP feed | Manual voucher entry | **Gemini 2.5 Flash multimodal structured extraction** |
| **GST IMS Action Guidance** | Enterprise IMS module | Manual GST portal review | **AI-guided `ACCEPT` / `REJECT` / `KEEP_PENDING` + rationale** |
| **Vendor Follow-Up** | English email templates | Manual phone/WhatsApp chasing | **1-click Marathi / Hindi / English GSTR-1 Table 9A/9B notices** |
| **Section 16(2) 180-Day Guard** | Custom ERP rule | Manual aging check | **Automated Day 150 / 165 / 180 safety timer** |

---

## 5. Jury Q&A Defense Cheat Sheet (5 High-Probability Questions)

1. **Q: "Doesn't ClearTax MaxITC, TallyPrime, or Zoho Books already do GSTR-2B reconciliation?"**
   - **Defense:** TallyPrime, Zoho Books, and Vyapar reconcile **post-payment**—meaning the SMB has already transferred the full ₹1,18,000 to the supplier and discovers the blocked ₹18,000 weeks later when filing GSTR-3B. ClearTax MaxITC supports payment holds only inside SAP/Oracle enterprise ERPs. ITC-Lock brings **pre-payment GST retention** to ₹20L–₹5Cr SMBs receiving chaotic WhatsApp bills—without replacing Tally or their CA.

2. **Q: "If you hold ₹18,000 of GST, do you need an RBI Payment Aggregator or Escrow license?"**
   - **Defense:** **Zero RBI escrow custody.** ITC-Lock never collects, holds, pools, or routes funds. It is a deterministic split-payment instruction and retention ledger: Buyer A pays the Base amount (`₹1,00,000`) via their own bank/NEFT/UPI and **keeps the GST (`₹18,000`) inside Buyer A's own bank account** until GSTR-2B clears it.

3. **Q: "Under GST Section 16(2) second proviso (Rule 37), if a buyer doesn't pay the supplier within 180 days, ITC must be reversed with interest. Won't holding GST trigger reversal?"**
   - **Defense:** That is why every held invoice in ITC-Lock has a built-in **Section 16(2) 180-Day Safety Timer**: `SAFE_GREEN` (0–149 days), `WARNING_AMBER` (Day 150 alert to CA), `CRITICAL_RED` (Day 165 escalation), and `OVERDUE_REVERSAL_RISK` (Day 180 mandatory review). The buyer protects cash during the normal 15–45 day filing cycle without ever breaching the 180-day statutory deadline.

4. **Q: "Is ITC-Lock just a Gemini API wrapper?"**
   - **Defense:** No—financial math and compliance state transitions are **100% deterministic TypeScript + SQLite (integer paise)** so LLMs never hallucinate Rupee totals. Deterministic code executes the 15-character GSTIN Mod-36 checksum, two-tier invoice normalizer (`INV/26-27/042` ↔ `42`), `±₹1` tolerance, tax-head check (`IGST` vs `CGST+SGST`), Vendor Compliance Score, 180-day timer, and 5-state Payment-Hold State Machine. Gemini 2.5 Flash is strictly scoped via `responseSchema` to multimodal WhatsApp bill extraction, HSN slab sanity checks, IMS action reasoning, and Marathi/Hindi/English vendor notices.

5. **Q: "How do you get GSTR-2B data if you don't integrate a paid GSP API?"**
   - **Defense:** Every GST-registered Indian SMB and CA can download their official `GSTR-2B JSON` (`data.docdata.b2b`) directly from `gst.gov.in` in two clicks at zero cost. ITC-Lock parses that exact official GSTN JSON structure natively while exposing a clean adapter boundary for Sandbox/GSP APIs later.

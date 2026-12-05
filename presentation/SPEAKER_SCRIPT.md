# ITC-Lock — 2-Minute Jury Speaker Script & 1:30 PM Submission Guide

> **Deck File:** [`presentation/ITC-Lock_DevFest_Pune_2026.pptx`](./ITC-Lock_DevFest_Pune_2026.pptx)  
> **Judging Weights:** Impact **40%** · Technical Depth & Execution **30%** · Creativity **20%** · Presentation **10%**  
> **Target Timing:** **2:00 minutes** (leaves room for 1–2 sharp jury questions!)

---

## 1. Timed 2-Minute Stage Script (Slide-by-Slide)

### **[0:00 – 0:15] Slide 1 (Cover) + Slide 2 (`B → A → C` Trap)**
> "Hi judges! Imagine you run a small manufacturing or trading business in Pune—Business **A**. You buy ₹1,00,000 of parts from Supplier **B**, pay ₹18,000 GST—₹1,18,000 total. You don't get a cash refund from the government. Instead, when you sell to Customer **C** and collect ₹25,000 Output GST, you offset that ₹18,000 credit and pay only ₹7,000—**strictly if** B files GSTR-1 so it lands in your GSTR-2B. If B delays or makes a mistake, your ₹18,000 is blocked and you pay the full ₹25,000 in cash while chasing B who already has your money."

### **[0:15 – 0:30] Slide 3 (Market Gap)**
> "Why don't existing tools stop this? Enterprise suites like ClearTax MaxITC lock payment holds behind SAP or Oracle. SMB tools like TallyPrime, Zoho, and Vyapar only reconcile **post-payment**—after the cash has already left your bank."

### **[0:30 – 0:50] Slide 4 (Zero-Escrow Solution & Section 16(2) Guard)**
> "**ITC-Lock** puts a deterministic pre-payment gate *before* cash leaves the bank. Business **A** pays Base ₹1,00,000 immediately and **retains the ₹18,000 GST inside their own bank account** until GSTR-2B confirms it. Zero RBI escrow custody, zero `gst.gov.in` passwords needed, and a built-in **180-day Section 16(2) safety timer** with Day 150/165/180 alerts so the buyer never triggers Rule 37 reversal."

### **[0:50 – 1:10] Slide 5 (Non-Wrapper Architecture)**
> "And this is **not** a Gemini wrapper. Financial math never touches an LLM: our deterministic Next.js 15 + SQLite engine stores values in integer *paise*, runs official 15-digit GSTIN Mod-36 checksums, normalizes invoice format drift like `INV/26-27/042` vs `42`, and catches IGST vs CGST+SGST swaps. **Gemini 3.5 Flash** handles strictly what code cannot: multimodal WhatsApp/PDF bill extraction, HSN slab checks, GST IMS (`Accept / Reject / Keep Pending`) diagnosis, and 1-click Marathi, Hindi, or English vendor fix notices."

### **[1:10 – 1:50] Slide 6 — Switch to Live Cloud Run App! (40-Second Live Click Sequence)**
1. **Click 1 — Month 1 Upload (`gstr2b_month1.json`):**  
   > "Watch it live on Cloud Run. Here are 5 real-format Pune supplier bills totaling ₹1,31,400 GST. When I upload Month 1 GSTR-2B, ITC-Lock clears ₹45,000—including Pimpri Precision's `INV/26-27/042` format drift—and **protects ₹86,400** in cash across 3 risky bills."
2. **Click 2 — Click Bengaluru Micro Components (`TAX_HEAD_SWAP`):**  
   > "Notice this Bengaluru-to-Pune bill: total GST matches (₹21,600), so naive checks pass it. Our engine catches the IGST vs CGST+SGST swap, and Gemini 3.5 Flash tells the owner to click **REJECT** in GST IMS and generates a Marathi/English Table 9A notice."
3. **Click 3 — Month 2 Upload (`gstr2b_month2_resolved.json`):**  
   > "Next month, Deccan Hydraulics finally files GSTR-1. Watch what happens when I upload Month 2 GSTR-2B—**₹36,000 flips green and unlocks automatically** into the release queue."

### **[1:50 – 2:00] Slide 7 (Impact & Close)**
> "ITC-Lock works alongside Tally and CAs from Day 1, saving ₹1–5 lakhs in working capital per quarter for India's 1.4 crore GST SMBs. Thank you—happy to take questions!"

---

## 2. 30-Second Checklist at 1:30 PM Tomorrow (Metro Bhavan)

After running `gcloud run deploy itc-lock --source . --region asia-south1 ...`:
1. Open your live Cloud Run URL in Chrome, run Month 1 → Month 2 demo, and capture **2 screenshots** (`Win + Shift + S`):
   - Screenshot 1: Main **Payment & GST-Hold Dashboard** (`₹86,400` protected + `B → A → C` summary).
   - Screenshot 2: **IMS Diagnosis / Marathi Notice** OR **Month 2 `₹36,000` Unlocked** modal/view.
2. Open [`presentation/ITC-Lock_DevFest_Pune_2026.pptx`](./ITC-Lock_DevFest_Pune_2026.pptx) in PowerPoint or upload it to Google Drive → Open with Google Slides:
   - Replace the `[Add Cloud Run URL at 1:30 PM]` text on **Slide 1** and **Slide 6** with your real `https://itc-lock-...run.app` URL.
   - Paste Screenshot 1 & Screenshot 2 over the two dashed frames on **Slide 6**.
3. Export as PDF (if Luma asks for file upload) OR share Google Slides link (`Anyone with the link can view`) and submit on `https://luma.link/rVy8PSS7qO` **before 2:00 PM IST**!

"""Build the 7-slide ITC-Lock Jury Presentation Deck for DevFest Pune 2026."""

from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)
FONT = "Segoe UI"

C = {
    "hero_bg": RGBColor(0x0B, 0x12, 0x20),
    "hero_card": RGBColor(0x13, 0x1E, 0x35),
    "hero_border": RGBColor(0x26, 0x35, 0x52),
    "bg": RGBColor(0xF8, 0xFA, 0xFC),
    "white": RGBColor(0xFF, 0xFF, 0xFF),
    "navy": RGBColor(0x0F, 0x17, 0x2A),
    "slate": RGBColor(0x33, 0x41, 0x55),
    "muted": RGBColor(0x64, 0x74, 0x8B),
    "light_muted": RGBColor(0x94, 0xA3, 0xB8),
    "border": RGBColor(0xCB, 0xD5, 0xE1),
    "emerald": RGBColor(0x05, 0x96, 0x69),
    "emerald_bright": RGBColor(0x10, 0xB9, 0x81),
    "emerald_soft": RGBColor(0xEC, 0xFD, 0xF5),
    "amber": RGBColor(0xD9, 0x77, 0x06),
    "amber_bright": RGBColor(0xF5, 0x9E, 0x0B),
    "amber_soft": RGBColor(0xFF, 0xFB, 0xEB),
    "crimson": RGBColor(0xDC, 0x26, 0x26),
    "crimson_soft": RGBColor(0xFE, 0xF2, 0xF2),
    "blue": RGBColor(0x25, 0x63, 0xEB),
    "blue_soft": RGBColor(0xEF, 0xF6, 0xFF),
    "row_alt": RGBColor(0xF1, 0xF5, 0xF9),
}


def set_bg(slide, color):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_box(
    slide,
    left,
    top,
    width,
    height,
    *,
    fill=None,
    border=None,
    border_pt=1.0,
    rounded=False,
    dashed=False,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    if rounded:
        shp.adjustments[0] = 0.04
    if fill is not None:
        shp.fill.solid()
        shp.fill.fore_color.rgb = fill
    else:
        shp.fill.background()
    if border is not None:
        shp.line.color.rgb = border
        shp.line.width = Pt(border_pt)
        if dashed:
            shp.line.dash_style = MSO_LINE_DASH_STYLE.DASH
    else:
        shp.line.fill.background()
    return shp


def add_text(
    slide,
    left,
    top,
    width,
    height,
    text="",
    *,
    size=14,
    color=C["slate"],
    bold=False,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    margin_lr=0.05,
    margin_tb=0.03,
):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(margin_lr)
    tf.margin_right = Inches(margin_lr)
    tf.margin_top = Inches(margin_tb)
    tf.margin_bottom = Inches(margin_tb)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name = FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def add_bullets(slide, left, top, width, height, items, *, size=13, color=C["slate"], lead_color=None, space_after=6):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.05)
    tf.margin_right = Inches(0.05)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    resolved_lead = lead_color if lead_color is not None else (C["white"] if color == C["white"] else C["navy"])
    for idx, item in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        if isinstance(item, tuple):
            lead, body = item
            r1 = p.add_run()
            r1.text = f"• {lead}: "
            r1.font.name = FONT
            r1.font.size = Pt(size)
            r1.font.bold = True
            r1.font.color.rgb = resolved_lead
            r2 = p.add_run()
            r2.text = body
            r2.font.name = FONT
            r2.font.size = Pt(size)
            r2.font.color.rgb = color
        else:
            r = p.add_run()
            r.text = f"• {item}"
            r.font.name = FONT
            r.font.size = Pt(size)
            r.font.color.rgb = color
    return tb


def add_header_footer(slide, slide_num, kicker, title, subtitle):
    set_bg(slide, C["bg"])
    add_box(slide, 0, 0, 13.333, 0.08, fill=C["emerald"])
    add_text(slide, 0.65, 0.24, 9.0, 0.28, kicker.upper(), size=11, color=C["emerald"], bold=True)
    add_text(slide, 0.65, 0.50, 12.0, 0.50, title, size=26, color=C["navy"], bold=True)
    add_text(slide, 0.65, 1.00, 12.0, 0.34, subtitle, size=13, color=C["muted"])
    add_box(slide, 0.65, 6.96, 12.033, 0.015, fill=C["border"])
    add_text(
        slide,
        0.65,
        7.04,
        9.5,
        0.30,
        "ITC-Lock  ·  DevFest Pune 2026 — Build with Gemini: Pune Metro Edition  ·  Local Business & Creator Tools",
        size=10,
        color=C["muted"],
    )
    add_text(slide, 11.4, 7.04, 1.28, 0.30, f"Slide {slide_num} / 7", size=10, color=C["muted"], bold=True, align=PP_ALIGN.RIGHT)


def add_pill(slide, left, top, width, height, text, *, fill, text_color=C["white"], size=11):
    add_box(slide, left, top, width, height, fill=fill, rounded=True)
    add_text(slide, left, top, width, height, text, size=size, color=text_color, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)


def build_slide_1(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(s, C["hero_bg"])
    add_box(s, 0, 0, 0.14, 7.5, fill=C["emerald_bright"])

    add_pill(s, 0.75, 0.72, 4.65, 0.40, "DEVFEST PUNE 2026  ·  PUNE METRO EDITION", fill=C["hero_card"], text_color=C["emerald_bright"], size=11)
    add_pill(s, 5.58, 0.72, 3.65, 0.40, "TRACK 04: LOCAL BUSINESS & CREATOR TOOLS", fill=C["hero_card"], text_color=C["amber_bright"], size=11)

    add_text(s, 0.75, 1.50, 11.6, 1.05, "ITC-Lock", size=58, color=C["white"], bold=True)
    add_text(
        s,
        0.75,
        2.62,
        11.5,
        0.95,
        "Pre-Payment GST Retention & GSTR-2B / IMS Reconciliation Engine for Indian SMBs",
        size=25,
        color=C["emerald_bright"],
        bold=True,
    )
    add_text(
        s,
        0.75,
        3.56,
        11.2,
        0.75,
        "Stop Input Tax Credit (ITC) cash leakage before money leaves the buyer's bank account — built on deterministic ledger rules and Gemini 3.5 Flash.",
        size=16,
        color=C["light_muted"],
    )

    meta_cards = [
        ("SOLO BUILDER", "Kedar Jadhav", "kdresume.vercel.app"),
        ("CORE STACK", "Next.js 15 + SQLite", "Gemini 3.5 Flash · Cloud Run"),
        ("SOURCE REPOSITORY", "github.com/KedarJ10-design/itc-lock", "Public Blueprint & Dec 5 Live Build"),
        ("LIVE DEMO URL (DEC 5)", "[Add Cloud Run URL at 1:30 PM]", "Region: asia-south1 (Mumbai)"),
    ]
    x = 0.75
    for label, val, sub in meta_cards:
        add_box(s, x, 5.05, 2.86, 1.48, fill=C["hero_card"], border=C["hero_border"], border_pt=1.2, rounded=True)
        add_text(s, x + 0.16, 5.18, 2.54, 0.25, label, size=10, color=C["emerald_bright"], bold=True)
        add_text(s, x + 0.16, 5.48, 2.54, 0.52, val, size=14, color=C["white"], bold=True)
        add_text(s, x + 0.16, 6.06, 2.54, 0.35, sub, size=11, color=C["light_muted"])
        x += 3.02

    add_text(s, 0.75, 6.88, 11.8, 0.32, "No RBI escrow custody · Zero ERP replacement · Works alongside Tally & CAs", size=12, color=C["light_muted"])


def build_slide_2(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    add_header_footer(
        s,
        2,
        "Problem  ·  Impact (40% Rubric Weight)",
        "The Real B → A → C GST Working-Capital Trap",
        "Indian SMBs don't get a cash refund from the government — they offset Input GST against Output GST only if suppliers file GSTR-1.",
    )

    nodes = [
        ("1. SUPPLIER B (Vendor)", "Sells goods/services to A\nBill: ₹1,00,000 + ₹18,000 GST\nTotal Paid Upfront: ₹1,18,000", C["white"], C["navy"], C["border"]),
        ("2. INDIAN SMB A (Buyer)", "Collects Output GST from C\nMust offset ₹18,000 ITC from B\nagainst ₹25,000 Output GST", C["emerald_soft"], C["emerald"], C["emerald"]),
        ("3. CUSTOMER C & GOVT", "C pays ₹25,000 Output GST\nIf B filed GSTR-2B → A pays ₹7,000\nIf B defaulted → A pays ₹25,000!", C["crimson_soft"], C["crimson"], C["crimson"]),
    ]
    x = 0.65
    for idx, (head, body, bg, accent, bdr) in enumerate(nodes):
        add_box(s, x, 1.62, 3.65, 2.30, fill=bg, border=bdr, border_pt=1.5, rounded=True)
        add_box(s, x, 1.62, 3.65, 0.44, fill=accent)
        add_text(s, x + 0.14, 1.68, 3.37, 0.34, head, size=13, color=C["white"], bold=True)
        add_text(s, x + 0.16, 2.18, 3.33, 1.60, body, size=14, color=C["navy"], bold=False)
        if idx < 2:
            add_text(s, x + 3.68, 2.45, 0.50, 0.50, "→", size=28, color=C["navy"], bold=True, align=PP_ALIGN.CENTER)
        x += 4.19

    # Bottom two cards
    add_box(s, 0.65, 4.22, 5.88, 2.42, fill=C["crimson_soft"], border=C["crimson"], border_pt=1.2, rounded=True)
    add_text(s, 0.85, 4.38, 5.48, 0.34, "WHY SMBS BLEED CASH EVERY MONTH", size=13, color=C["crimson"], bold=True)
    add_bullets(
        s,
        0.85,
        4.78,
        5.48,
        1.75,
        [
            ("Upfront 100% Payout", "A wires full ₹1,18,000 on delivery before B files GSTR-1."),
            ("Silent Portal Traps", "B files late, tags B2C instead of B2B, or swaps IGST for CGST+SGST."),
            ("Zero Leverage", "Once B has all ₹1,18,000, A & their CA waste weeks chasing fixes."),
        ],
        size=13,
    )

    add_box(s, 6.80, 4.22, 5.88, 2.42, fill=C["white"], border=C["border"], border_pt=1.2, rounded=True)
    add_text(s, 7.00, 4.38, 5.48, 0.34, "GROUND REALITY IN PUNE (₹20L–₹5Cr SMBS)", size=13, color=C["navy"], bold=True)
    add_bullets(
        s,
        7.00,
        4.78,
        5.48,
        1.75,
        [
            ("Target Segment", "PCMC/Chakan auto-ancillaries, traders, agencies & CAs."),
            ("Messy Intake", "Bills arrive as unstructured WhatsApp photos and varied PDFs."),
            ("₹1L–₹5L+ Stuck", "Across 15–50 monthly suppliers, blocked ITC crushes liquidity."),
        ],
        size=13,
    )


def build_slide_3(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    add_header_footer(
        s,
        3,
        "Market Gap",
        "Why ClearTax, Tally & Zoho Books Miss Small SMBs",
        "Enterprise ERPs enforce payment holds; everyday SMB tools only reconcile post-payment after cash has already leaked.",
    )

    rows, cols = 6, 4
    tbl_shape = s.shapes.add_table(rows, cols, Inches(0.65), Inches(1.58), Inches(12.03), Inches(4.25))
    tbl = tbl_shape.table
    col_widths = [Inches(2.35), Inches(2.90), Inches(3.28), Inches(3.50)]
    for i, w in enumerate(col_widths):
        tbl.columns[i].width = w

    headers = ["Capability", "ClearTax MaxITC", "TallyPrime / Zoho / Vyapar", "ITC-Lock (Ours)"]
    data = [
        ["Target & Pricing", "Large SAP / Oracle Enterprises (Quote-based)", "General SMBs (₹500–₹900/mo)", "₹20L–₹5Cr Indian SMBs & CAs (Zero ERP lock-in)"],
        ["When Check Runs", "Enterprise ERP approval flow", "POST-payment (after ₹1,18,000 wired!)", "PRE-payment split gate (before payout leaves bank)"],
        ["Money Custody", "ERP disbursement block", "None (no GST hold workflow)", "Zero RBI escrow — GST stays in Buyer A's bank"],
        ["Bill Intake", "ERP / enterprise OCR feed", "Manual voucher entry required", "Gemini 3.5 Flash WhatsApp/PDF structured parser"],
        ["IMS & Vendor Chase", "Enterprise module + English email", "Manual GST portal & phone chasing", "Guided IMS action + Marathi / Hindi / English notice"],
    ]

    for c_idx, h in enumerate(headers):
        cell = tbl.cell(0, c_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = C["emerald"] if c_idx == 3 else C["navy"]
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        r = p.add_run()
        r.text = h
        r.font.name = FONT
        r.font.size = Pt(13)
        r.font.bold = True
        r.font.color.rgb = C["white"]

    for r_idx, row in enumerate(data, start=1):
        for c_idx, val in enumerate(row):
            cell = tbl.cell(r_idx, c_idx)
            cell.fill.solid()
            if c_idx == 3:
                cell.fill.fore_color.rgb = C["emerald_soft"]
            elif r_idx % 2 == 1:
                cell.fill.fore_color.rgb = C["white"]
            else:
                cell.fill.fore_color.rgb = C["row_alt"]
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            r = p.add_run()
            r.text = val
            r.font.name = FONT
            r.font.size = Pt(12)
            r.font.bold = (c_idx in (0, 3))
            r.font.color.rgb = C["emerald"] if c_idx == 3 else (C["crimson"] if (c_idx == 2 and r_idx == 2) else C["navy"] if c_idx == 0 else C["slate"])

    add_box(s, 0.65, 6.02, 12.03, 0.72, fill=C["blue_soft"], border=C["blue"], border_pt=1.2, rounded=True)
    add_text(
        s,
        0.85,
        6.14,
        11.6,
        0.48,
        "Positioning: Works alongside Tally and existing CAs — requires zero gst.gov.in passwords (uses standard GSTR-2B JSON export).",
        size=14,
        color=C["navy"],
        bold=True,
        valign=MSO_ANCHOR.MIDDLE,
    )


def build_slide_4(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    add_header_footer(
        s,
        4,
        "Solution & Compliance",
        "Zero-Escrow Split Retention & Section 16(2) Safety Guard",
        "Money never leaves Buyer A's bank account — eliminating RBI Payment Aggregator licensing while protecting 180-day ITC compliance.",
    )

    # Top Split-Payment Visual
    add_box(s, 0.65, 1.54, 3.20, 1.52, fill=C["white"], border=C["border"], border_pt=1.5, rounded=True)
    add_text(s, 0.82, 1.68, 2.86, 0.28, "INCOMING SUPPLIER BILL", size=11, color=C["muted"], bold=True)
    add_text(s, 0.82, 1.98, 2.86, 0.45, "₹1,18,000 Total", size=24, color=C["navy"], bold=True)
    add_text(s, 0.82, 2.52, 2.86, 0.36, "₹1,00,000 Base + ₹18,000 GST (18%)", size=12, color=C["slate"])

    add_text(s, 3.88, 2.02, 0.50, 0.50, "→", size=28, color=C["navy"], bold=True, align=PP_ALIGN.CENTER)

    add_box(s, 4.42, 1.54, 3.85, 1.52, fill=C["emerald_soft"], border=C["emerald"], border_pt=1.5, rounded=True)
    add_text(s, 4.60, 1.68, 3.50, 0.28, "PAY IMMEDIATELY (NEFT / UPI)", size=11, color=C["emerald"], bold=True)
    add_text(s, 4.60, 1.98, 3.50, 0.45, "₹1,00,000 Base", size=24, color=C["emerald"], bold=True)
    add_text(s, 4.60, 2.52, 3.50, 0.36, "Supplier gets full goods/service value on Day 1", size=12, color=C["slate"])

    add_box(s, 8.48, 1.54, 4.20, 1.52, fill=C["amber_soft"], border=C["amber"], border_pt=1.5, rounded=True)
    add_text(s, 8.66, 1.68, 3.85, 0.28, "RETAINED IN BUYER A'S OWN BANK", size=11, color=C["amber"], bold=True)
    add_text(s, 8.66, 1.98, 3.85, 0.45, "₹18,000 GST-Hold", size=24, color=C["amber"], bold=True)
    add_text(s, 8.66, 2.52, 3.85, 0.36, "Zero RBI escrow · Unlocks when GSTR-2B clears", size=12, color=C["slate"])

    # Middle 5-State Machine
    add_text(s, 0.65, 3.28, 12.0, 0.32, "DETERMINISTIC 5-STATE PAYMENT-HOLD STATE MACHINE", size=12, color=C["navy"], bold=True)
    states = [
        ("UNVERIFIED", "Bill ingested", C["row_alt"], C["navy"]),
        ("GST_HELD", "Missing in 2B", C["amber_soft"], C["amber"]),
        ("FIX_REQUESTED", "Notice sent", C["crimson_soft"], C["crimson"]),
        ("CLEARED_TO_RELEASE", "2B verified", C["emerald_soft"], C["emerald"]),
        ("SETTLED", "GST released", C["blue_soft"], C["blue"]),
    ]
    sx = 0.65
    for idx, (st, sub, bg, fg) in enumerate(states):
        add_box(s, sx, 3.66, 2.15, 0.98, fill=bg, border=fg, border_pt=1.3, rounded=True)
        add_text(s, sx + 0.08, 3.78, 1.99, 0.34, st, size=11, color=fg, bold=True, align=PP_ALIGN.CENTER)
        add_text(s, sx + 0.08, 4.18, 1.99, 0.30, sub, size=11, color=C["slate"], align=PP_ALIGN.CENTER)
        if idx < 4:
            add_text(s, sx + 2.15, 3.92, 0.32, 0.40, "→", size=18, color=C["navy"], bold=True, align=PP_ALIGN.CENTER)
        sx += 2.47

    # Bottom Section 16(2) 180-Day Timer
    add_box(s, 0.65, 4.92, 12.03, 1.80, fill=C["white"], border=C["border"], border_pt=1.2, rounded=True)
    add_text(s, 0.85, 5.06, 11.6, 0.32, "SECTION 16(2) SECOND PROVISO (RULE 37) — AUTOMATED 180-DAY STATUTORY TIMER", size=12, color=C["navy"], bold=True)
    timers = [
        ("Days 0 – 149", "SAFE_GREEN — Standard retention window", C["emerald"]),
        ("Day 150", "WARNING_AMBER — Auto-alert buyer & CA", C["amber"]),
        ("Day 165", "CRITICAL_RED — Urgent payout/reversal review", C["crimson"]),
        ("Day 180", "OVERDUE_REVERSAL_RISK — Mandatory Rule 37 guard", C["navy"]),
    ]
    tx = 0.85
    for badge, desc, col in timers:
        add_box(s, tx, 5.48, 2.80, 1.05, fill=C["bg"], border=col, border_pt=1.2, rounded=True)
        add_text(s, tx + 0.12, 5.56, 2.56, 0.32, badge, size=13, color=col, bold=True)
        add_text(s, tx + 0.12, 5.90, 2.56, 0.56, desc, size=11, color=C["slate"])
        tx += 2.94


def build_slide_5(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    add_header_footer(
        s,
        5,
        "Architecture  ·  Tech Depth (30%) & Creativity (20%)",
        "Non-Wrapper Architecture: Deterministic Engine + Gemini 3.5 Flash",
        "LLMs never do Rupee math. Deterministic TypeScript + SQLite owns financial truth; Gemini 3.5 Flash owns unstructured intelligence.",
    )

    # Left Card: Deterministic Core
    add_box(s, 0.65, 1.54, 5.85, 4.45, fill=C["white"], border=C["emerald"], border_pt=1.6, rounded=True)
    add_box(s, 0.65, 1.54, 5.85, 0.48, fill=C["emerald"])
    add_text(s, 0.85, 1.62, 5.45, 0.34, "DETERMINISTIC FINANCIAL ENGINE (ZERO LLM MATH)", size=13, color=C["white"], bold=True)
    add_bullets(
        s,
        0.85,
        2.16,
        5.45,
        3.65,
        [
            ("Single-Container Stack", "Next.js 15 App Router + SQLite (better-sqlite3, WAL mode) deployed on Google Cloud Run (asia-south1)."),
            ("Integer-Paise Ledger", "6 tables storing money in 64-bit integer paise (no float drift) with offline cold-boot fixture seeding."),
            ("GSTIN Mod-36 Checksum", "Validates 15-char Indian GSTIN format & Base-36 check digit."),
            ("2-Tier Invoice Normalizer", "Matches INV/26-27/042 ↔ 42 within ±₹1 & ±3 days to prevent false holds."),
            ("Tax-Head Swap Detector", "Catches IGST vs CGST+SGST & Place-of-Supply mismatches even when totals match."),
            ("Score & 180-Day Guard", "Tracks Vendor Reliability Score (0–100) + Section 16(2) countdown."),
        ],
        size=12,
        space_after=7,
    )

    # Right Card: Gemini 3.5 Flash Core
    add_box(s, 6.83, 1.54, 5.85, 4.45, fill=C["white"], border=C["blue"], border_pt=1.6, rounded=True)
    add_box(s, 6.83, 1.54, 5.85, 0.48, fill=C["blue"])
    add_text(s, 7.03, 1.62, 5.45, 0.34, "GEMINI 3.5 FLASH (@google/genai STRICT JSON)", size=13, color=C["white"], bold=True)
    add_bullets(
        s,
        7.03,
        2.16,
        5.45,
        3.65,
        [
            ("1. Multimodal Bill Extractor", "Reads chaotic WhatsApp photos & PDFs into strict responseSchema JSON + flags HSN tax-slab anomalies."),
            ("2. Mismatch & IMS Reasoner", "Diagnoses why deterministic diff failed & recommends GST portal IMS action: ACCEPT, REJECT, or KEEP_PENDING."),
            ("3. Multilingual Vendor Notices", "Generates 1-click Marathi, Hindi, or English GSTR-1 Table 9A / 9B fix messages quoting exact held ₹."),
            ("Offline Metro Fallback", "Gracefully falls back to deterministic templates if cellular signal drops inside metro tunnels."),
        ],
        size=12,
        space_after=10,
    )

    # Bottom Data Flow Bar
    add_box(s, 0.65, 6.14, 12.03, 0.64, fill=C["row_alt"], border=C["border"], border_pt=1.2, rounded=True)
    add_text(
        s,
        0.82,
        6.23,
        11.7,
        0.46,
        "Data Flow:  Bill Photo / PDF  →  Gemini 3.5 Flash JSON  →  Deterministic Engine + GSTR-2B JSON  →  Retention Ledger & Fix Notice",
        size=13,
        color=C["navy"],
        bold=True,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )


def build_slide_6(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    add_header_footer(
        s,
        6,
        "Live Demo Proof  ·  Presentation (10% Rubric Weight)",
        "Pune B2B Reconciliation Flow: Month 1 Hold → Month 2 Auto-Unlock",
        "Verified against our offline Pune B2B GSTR-2B fixtures across 5 real-world supplier scenarios (₹7,30,000 Base / ₹1,31,400 Total GST).",
    )

    kpis = [
        ("MONTH 1 CLEARED", "₹45,000 ITC", "Sahyadri (Exact) + Pimpri (Format Drift 042)", C["emerald_soft"], C["emerald"]),
        ("MONTH 1 PROTECTED", "₹86,400 HELD", "Unfiled ₹36k + Tax-Head Swap ₹21.6k + B2C ₹28.8k", C["crimson_soft"], C["crimson"]),
        ("MONTH 2 AUTO-UNLOCK", "+₹36,000 RELEASED", "Deccan Hydraulics files GSTR-1 → flips GREEN live", C["blue_soft"], C["blue"]),
    ]
    kx = 0.65
    for label, big, sub, bg, col in kpis:
        add_box(s, kx, 1.54, 3.85, 1.30, fill=bg, border=col, border_pt=1.4, rounded=True)
        add_text(s, kx + 0.16, 1.64, 3.53, 0.24, label, size=11, color=col, bold=True)
        add_text(s, kx + 0.16, 1.90, 3.53, 0.44, big, size=22, color=C["navy"], bold=True)
        add_text(s, kx + 0.16, 2.38, 3.53, 0.38, sub, size=11, color=C["slate"])
        kx += 4.09

    # Two Screenshot Placeholders for 1:30 PM Tomorrow
    slots = [
        ("SCREENSHOT SLOT 1 — PAYMENT & GST-HOLD DASHBOARD", "Drop live Cloud Run screenshot here at 1:30 PM Dec 5\n(Showing ₹86,400 protected + B → A → C cash offset card)"),
        ("SCREENSHOT SLOT 2 — GEMINI IMS DIAGNOSIS & MARATHI NOTICE", "Drop live Cloud Run screenshot here at 1:30 PM Dec 5\n(Showing Tax-Head Swap IMS: REJECT + Month 2 ₹36k unlock)"),
    ]
    sx = 0.65
    for title, hint in slots:
        add_box(s, sx, 3.04, 5.88, 3.02, fill=C["white"], border=C["muted"], border_pt=1.5, rounded=True, dashed=True)
        add_text(s, sx + 0.25, 3.95, 5.38, 0.36, title, size=13, color=C["navy"], bold=True, align=PP_ALIGN.CENTER)
        add_text(s, sx + 0.25, 4.38, 5.38, 0.72, hint, size=12, color=C["muted"], align=PP_ALIGN.CENTER)
        sx += 6.15

    add_box(s, 0.65, 6.20, 12.03, 0.56, fill=C["navy"], rounded=True)
    add_text(
        s,
        0.85,
        6.28,
        11.6,
        0.40,
        "Live Cloud Run URL: [Paste https://itc-lock-xxxx.asia-south1.run.app at 1:30 PM]   ·   GitHub: github.com/KedarJ10-design/itc-lock",
        size=13,
        color=C["white"],
        bold=True,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )


def build_slide_7(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(s, C["hero_bg"])
    add_box(s, 0, 0, 13.333, 0.08, fill=C["emerald_bright"])

    add_text(s, 0.70, 0.34, 9.0, 0.28, "IMPACT, SCALABILITY & ROADMAP", size=11, color=C["emerald_bright"], bold=True)
    add_text(s, 0.70, 0.64, 11.9, 0.54, "Protecting Working Capital for 1.4 Crore+ Indian GST Businesses", size=27, color=C["white"], bold=True)
    add_text(s, 0.70, 1.20, 11.8, 0.36, "Built to work alongside existing Tally & CA workflows from Day 1 — zero migration friction.", size=14, color=C["light_muted"])

    # Left Card: Impact & Adoption
    add_box(s, 0.70, 1.80, 5.80, 3.85, fill=C["hero_card"], border=C["hero_border"], border_pt=1.3, rounded=True)
    add_text(s, 0.92, 1.98, 5.36, 0.36, "QUANTIFIABLE SMB & CA IMPACT", size=14, color=C["emerald_bright"], bold=True)
    add_bullets(
        s,
        0.92,
        2.44,
        5.36,
        3.05,
        [
            ("Immediate Cash Saved", "Stops ₹1L–₹5L+/quarter from getting locked in defaulting suppliers."),
            ("70%+ Less CA Chasing", "Auto-diagnoses mismatches & sends Marathi/Hindi/English Table 9A/9B proofs."),
            ("Zero Trust Friction", "No bank custody, no GST portal passwords — parses standard GSTR-2B JSON."),
            ("Clear Monetization", "₹499/mo SMB SaaS + ₹2,499/mo multi-client CA firm plan."),
        ],
        size=13,
        color=C["light_muted"],
        lead_color=C["white"],
        space_after=10,
    )

    # Right Card: 3-Phase Roadmap
    add_box(s, 6.83, 1.80, 5.80, 3.85, fill=C["hero_card"], border=C["hero_border"], border_pt=1.3, rounded=True)
    add_text(s, 7.05, 1.98, 5.36, 0.36, "3-PHASE PRODUCT ROADMAP", size=14, color=C["amber_bright"], bold=True)
    add_bullets(
        s,
        7.05,
        2.44,
        5.36,
        3.05,
        [
            ("Phase 1 (Dec 5 Live Build)", "Single-container Next.js 15 + SQLite + Gemini 3.5 Flash on Cloud Run with Tally CSV export."),
            ("Phase 2 (Month 1–2)", "Direct GSP / Sandbox GSTR-2B API pull, Tally XML voucher sync & bank NEFT batch export."),
            ("Phase 3 (Month 3+)", "Multi-client CA console, automated WhatsApp Business bot & Pune vendor trust network."),
        ],
        size=13,
        color=C["light_muted"],
        lead_color=C["white"],
        space_after=12,
    )

    # Bottom CTA Bar
    add_box(s, 0.70, 5.92, 11.93, 0.95, fill=C["emerald"], rounded=True)
    add_text(
        s,
        0.95,
        6.02,
        11.43,
        0.38,
        "Thank You!  —  ITC-Lock by Kedar Jadhav",
        size=18,
        color=C["white"],
        bold=True,
        align=PP_ALIGN.CENTER,
    )
    add_text(
        s,
        0.95,
        6.42,
        11.43,
        0.34,
        "GitHub: github.com/KedarJ10-design/itc-lock   ·   Portfolio: kdresume.vercel.app   ·   #BuildwithGemini2026  #GDGPune",
        size=12,
        color=C["white"],
        align=PP_ALIGN.CENTER,
    )


def main():
    out_path = Path(__file__).resolve().parent.parent / "presentation" / "ITC-Lock_DevFest_Pune_2026.pptx"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H

    build_slide_1(prs)
    build_slide_2(prs)
    build_slide_3(prs)
    build_slide_4(prs)
    build_slide_5(prs)
    build_slide_6(prs)
    build_slide_7(prs)

    prs.save(str(out_path))
    print(f"Generated: {out_path} ({out_path.stat().st_size} bytes, {len(prs.slides)} slides)")


if __name__ == "__main__":
    main()

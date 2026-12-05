import { NextRequest, NextResponse } from "next/server";
import { BUYER_NAME } from "@/lib/db";
import { toRupees } from "@/lib/engine/normalizer";
import { ensureSeeded } from "@/lib/engine/seed";
import { generateNoticeWithGemini } from "@/lib/gemini";
import { logCloudEvent } from "@/lib/logger";
import type { NoticeLang } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const db = ensureSeeded();
    const body = (await req.json()) as {
      invoiceId?: number;
      language?: NoticeLang;
    };

    const invoiceId = Number(body.invoiceId);
    const language: NoticeLang =
      body.language === "mr" || body.language === "hi" || body.language === "en"
        ? body.language
        : "mr";

    if (!Number.isFinite(invoiceId) || invoiceId <= 0) {
      return NextResponse.json({ error: "Valid invoiceId is required" }, { status: 400 });
    }

    const row = db
      .prepare(
        `SELECT i.*, v.gstin AS vendor_gstin, v.trade_name AS vendor_name
         FROM invoices i JOIN vendors v ON v.id = i.vendor_id
         WHERE i.id = ?`
      )
      .get(invoiceId) as Record<string, unknown> | undefined;

    if (!row) {
      return NextResponse.json({ error: `Invoice #${invoiceId} not found` }, { status: 404 });
    }

    let rootCauseSummary = String(row.mismatch_code || "GSTR-2B reconciliation hold");
    if (row.ai_diagnosis_json) {
      try {
        const parsed = JSON.parse(String(row.ai_diagnosis_json));
        if (parsed.rootCauseSummary) rootCauseSummary = String(parsed.rootCauseSummary);
      } catch {
        // Keep default summary
      }
    }

    const notice = await generateNoticeWithGemini({
      language,
      buyerName: BUYER_NAME,
      buyerGstin: String(row.buyer_gstin),
      supplierName: String(row.vendor_name),
      supplierGstin: String(row.vendor_gstin),
      invoiceNumber: String(row.raw_invoice_no),
      invoiceDate: String(row.invoice_date),
      baseRupees: toRupees(Number(row.taxable_value_paise)),
      gstHeldRupees: toRupees(Number(row.total_gst_paise)),
      mismatchCode: String(row.mismatch_code || "UNFILED_IN_2B"),
      rootCauseSummary,
    });

    const actor =
      notice.aiSource === "gemini-3.5-flash"
        ? "GEMINI_3_5_FLASH"
        : notice.aiSource === "gemini-3.5-flash-lite"
          ? "GEMINI_3_5_FLASH_LITE"
          : "SYSTEM_ENGINE";

    db.prepare(
      `INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
       VALUES ('NOTICE', ?, ?, 'VENDOR_NOTICE_GENERATED', ?, ?, ?)`
    ).run(
      invoiceId,
      actor,
      String(row.status),
      String(row.status),
      JSON.stringify({
        language,
        aiSource: notice.aiSource,
        gstHeldRupees: toRupees(Number(row.total_gst_paise)),
      })
    );

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(notice.whatsappMessage)}`;
    logCloudEvent("INFO", "vendor_notice_generated", {
      invoiceId,
      language,
      aiSource: notice.aiSource,
    });
    return NextResponse.json({ notice, whatsappUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

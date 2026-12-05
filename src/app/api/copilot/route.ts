import { NextRequest, NextResponse } from "next/server";
import { getDashboardSnapshot } from "@/lib/engine/reconcile";
import { ensureSeeded } from "@/lib/engine/seed";
import { askCaCopilotWithGemini } from "@/lib/gemini";
import { logCloudEvent } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const db = ensureSeeded();
    const contentType = req.headers.get("content-type") || "";
    let question: string | undefined;
    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const q = form.get("question");
      if (typeof q === "string" && q.trim()) question = q.trim();
      const audio = form.get("audio");
      if (audio instanceof File && audio.size > 0) {
        const buf = Buffer.from(await audio.arrayBuffer());
        audioBase64 = buf.toString("base64");
        audioMimeType = audio.type || "audio/webm";
      }
    } else {
      const body = (await req.json()) as { question?: string };
      question = body.question?.trim();
    }

    if (!question && !audioBase64) {
      return NextResponse.json(
        { error: "Provide a text question or audio voice note" },
        { status: 400 }
      );
    }

    const snap = getDashboardSnapshot(db, 150000, 0);
    const result = await askCaCopilotWithGemini({
      question,
      audioBase64,
      audioMimeType,
      ledgerContext: {
        latestPeriod: snap.latestPeriod,
        bacImpact: snap.bacImpact,
        invoices: snap.invoices.map((i) => ({
          rawInvoiceNo: i.rawInvoiceNo,
          vendorName: i.vendorName,
          totalGstRupees: i.totalGstRupees,
          status: i.status,
          mismatchCode: i.mismatchCode,
          imsRecommendation: i.imsRecommendation,
          daysRemaining: i.timer180.daysRemaining,
        })),
      },
    });

    const latencyMs = Date.now() - start;
    logCloudEvent("INFO", "ca_copilot_answered", {
      aiSource: result.aiSource,
      hasAudio: Boolean(audioBase64),
      detectedLanguage: result.detectedLanguage,
      latencyMs,
    });

    const actor =
      result.aiSource === "gemini-3.5-flash"
        ? "GEMINI_3_5_FLASH"
        : result.aiSource === "gemini-3.5-flash-lite"
          ? "GEMINI_3_5_FLASH_LITE"
          : "SYSTEM_ENGINE";

    db.prepare(
      `INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
       VALUES ('RECONCILIATION', 1, ?, 'CA_COPILOT_QUERY', NULL, NULL, ?)`
    ).run(
      actor,
      JSON.stringify({
        hasAudio: Boolean(audioBase64),
        detectedLanguage: result.detectedLanguage,
        latencyMs,
      })
    );

    return NextResponse.json({ ...result, latencyMs });
  } catch (err) {
    logCloudEvent("ERROR", "ca_copilot_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { toPaise } from "@/lib/engine/normalizer";
import {
  buildDeterministicImsAnalysis,
  getDashboardSnapshot,
  runDeterministicReconciliation,
  type Gstr2bPayload,
} from "@/lib/engine/reconcile";
import { ensureSeeded, loadPresetGstr2b, resetAndSeedUnverified } from "@/lib/engine/seed";
import { analyzeMismatchWithGemini } from "@/lib/gemini";
import { logCloudEvent } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const db = ensureSeeded();
    const body = (await req.json()) as {
      preset?: "month1" | "month2" | "reset";
      gstr2bJson?: Gstr2bPayload;
      outputGst?: number;
      runAiDiagnosis?: boolean;
    };

    const outputGstRupees = Number(body.outputGst ?? 150000);
    const outputGstPaise = toPaise(Number.isFinite(outputGstRupees) ? outputGstRupees : 150000);

    if (body.preset === "reset") {
      resetAndSeedUnverified(db);
      return NextResponse.json({
        reset: true,
        summary: null,
        dashboard: getDashboardSnapshot(db, outputGstRupees, 0),
      });
    }

    const payload =
      body.gstr2bJson ?? loadPresetGstr2b(body.preset === "month2" ? "month2" : "month1");

    const summary = runDeterministicReconciliation(db, payload, outputGstPaise);
    logCloudEvent("INFO", "gstr2b_reconciliation_completed", {
      returnPeriod: summary.returnPeriod,
      clearedRupees: summary.totalItcClearedRupees,
      blockedRupees: summary.totalItcBlockedRupees,
      unlockedRupees: summary.totalItcUnlockedRupees,
    });

    // Enrich flagged invoices via Gemini 3.5 Flash IMS Reasoner (parallel, with deterministic fallback)
    if (body.runAiDiagnosis !== false && summary.flaggedInvoiceIds.length > 0) {
      const snapshotBeforeAi = getDashboardSnapshot(db, outputGstRupees, 0);
      const flagged = snapshotBeforeAi.invoices.filter((i) =>
        summary.flaggedInvoiceIds.includes(i.id)
      );

      await Promise.allSettled(
        flagged.map(async (inv) => {
          const fallback = inv.aiDiagnosis ?? {
            mismatchCategory: "UNFILED_VENDOR" as const,
            rootCauseSummary: `${inv.vendorName} invoice ${inv.rawInvoiceNo} flagged (${inv.mismatchCode}).`,
            buyerCashImpactExplanation: `₹${inv.totalGstRupees} retained safely in Buyer A bank.`,
            imsRecommendedAction: inv.imsRecommendation === "REJECT" ? ("REJECT" as const) : ("KEEP_PENDING" as const),
            imsRationale: "Follow GST IMS verification step before release.",
            recommendedNextStep: "Issue vendor notice.",
          };

          const aiResult = await analyzeMismatchWithGemini({
            supplierName: inv.vendorName,
            supplierGstin: inv.vendorGstin,
            buyerGstin: inv.buyerGstin,
            invoiceNumber: inv.rawInvoiceNo,
            taxableValueRupees: inv.taxableValueRupees,
            totalGstRupees: inv.totalGstRupees,
            billTaxMode: inv.taxMode,
            placeOfSupply: inv.placeOfSupply,
            deterministicMismatchCode: inv.mismatchCode || inv.status,
            gstr2bSnippet: inv.matched2b,
            fallback,
          });

          db.prepare(
            "UPDATE invoices SET ai_diagnosis_json = ?, ims_recommendation = ?, updated_at = datetime('now') WHERE id = ?"
          ).run(JSON.stringify(aiResult), aiResult.imsRecommendedAction, inv.id);

          const actor =
            aiResult.aiSource === "gemini-3.5-flash"
              ? "GEMINI_3_5_FLASH"
              : aiResult.aiSource === "gemini-3.5-flash-lite"
                ? "GEMINI_3_5_FLASH_LITE"
                : "SYSTEM_ENGINE";

          db.prepare(
            `INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
             VALUES ('INVOICE', ?, ?, 'AI_IMS_DIAGNOSIS', ?, ?, ?)`
          ).run(
            inv.id,
            actor,
            inv.status,
            inv.status,
            JSON.stringify({
              imsAction: aiResult.imsRecommendedAction,
              aiSource: aiResult.aiSource,
            })
          );
        })
      );
    }

    // Ensure buildDeterministicImsAnalysis remains reachable
    void buildDeterministicImsAnalysis;

    return NextResponse.json({
      reset: false,
      summary,
      dashboard: getDashboardSnapshot(db, outputGstRupees, 0),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

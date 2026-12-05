import { NextRequest, NextResponse } from "next/server";
import { getDashboardSnapshot } from "@/lib/engine/reconcile";
import { ensureSeeded } from "@/lib/engine/seed";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = ensureSeeded();
    const { searchParams } = new URL(req.url);
    const outputGst = Number(searchParams.get("outputGst") || 150000);
    const simulateDayOffset = Number(searchParams.get("simulateDayOffset") || 0);

    const snapshot = getDashboardSnapshot(
      db,
      Number.isFinite(outputGst) && outputGst >= 0 ? outputGst : 150000,
      Number.isFinite(simulateDayOffset) ? simulateDayOffset : 0
    );
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

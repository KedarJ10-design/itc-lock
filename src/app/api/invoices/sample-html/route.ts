import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getFixturesDir } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED_SAMPLES = new Set([
  "01_sahyadri_exact_match.html",
  "02_deccan_unfiled_36k.html",
  "03_pimpri_format_drift_042.html",
  "04_bengaluru_tax_head_swap.html",
  "05_chakan_b2c_wrong_gstin_28k.html",
]);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const filename = path.basename(searchParams.get("filename") || "");
  if (!ALLOWED_SAMPLES.has(filename)) {
    return NextResponse.json({ error: `Unknown sample invoice: ${filename}` }, { status: 404 });
  }

  const fullPath = path.join(getFixturesDir(), "sample_invoices", filename);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: `Missing file: ${filename}` }, { status: 404 });
  }

  const rawHtml = fs.readFileSync(fullPath, "utf8");
  const safeHtml = rawHtml.replace(/<script[\s\S]*?<\/script>/gi, "");

  return new NextResponse(safeHtml, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

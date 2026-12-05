import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/engine/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = ensureSeeded();
    const invCount = (db.prepare("SELECT COUNT(*) AS cnt FROM invoices").get() as { cnt: number }).cnt;
    const vendorCount = (db.prepare("SELECT COUNT(*) AS cnt FROM vendors").get() as { cnt: number }).cnt;
    const gstr2bCount = (db.prepare("SELECT COUNT(*) AS cnt FROM gstr2b_entries").get() as { cnt: number }).cnt;

    return NextResponse.json({
      status: "ok",
      service: "itc-lock",
      model: "gemini-3.5-flash",
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== "your_google_ai_studio_api_key_here"
      ),
      counts: {
        vendors: Number(vendorCount),
        invoices: Number(invCount),
        gstr2bEntries: Number(gstr2bCount),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { status: "error", error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getDashboardSnapshot } from "@/lib/engine/reconcile";
import { toRupees } from "@/lib/engine/normalizer";
import { ensureSeeded } from "@/lib/engine/seed";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const db = ensureSeeded();
    const body = (await req.json()) as {
      invoiceId?: number;
      paymentReference?: string;
      outputGst?: number;
    };

    const invoiceId = Number(body.invoiceId);
    const paymentReference = String(body.paymentReference || "").trim();

    if (!Number.isFinite(invoiceId) || invoiceId <= 0 || !paymentReference) {
      return NextResponse.json(
        { error: "Both invoiceId and paymentReference (UTR) are required" },
        { status: 400 }
      );
    }

    const row = db
      .prepare("SELECT * FROM invoices WHERE id = ?")
      .get(invoiceId) as Record<string, unknown> | undefined;

    if (!row) {
      return NextResponse.json({ error: `Invoice #${invoiceId} not found` }, { status: 404 });
    }
    if (String(row.status) !== "CLEARED_TO_RELEASE") {
      return NextResponse.json(
        {
          error: `Invoice must be CLEARED_TO_RELEASE before settling (current: ${row.status})`,
        },
        { status: 409 }
      );
    }

    db.prepare(
      "UPDATE invoices SET status = 'SETTLED', updated_at = datetime('now') WHERE id = ?"
    ).run(invoiceId);

    db.prepare(
      `INSERT INTO retention_ledger (invoice_id, entry_type, amount_paise, payment_reference, bank_note)
       VALUES (?, 'GST_SETTLED', ?, ?, ?)`
    ).run(
      invoiceId,
      Number(row.total_gst_paise),
      paymentReference,
      `Retained GST disbursed from Buyer A bank via UTR ${paymentReference}`
    );

    db.prepare(
      `INSERT INTO audit_logs (entity_type, entity_id, actor, action, from_state, to_state, details_json)
       VALUES ('INVOICE', ?, 'USER_CA', 'GST_PAYOUT_SETTLED', 'CLEARED_TO_RELEASE', 'SETTLED', ?)`
    ).run(
      invoiceId,
      JSON.stringify({
        paymentReference,
        amountRupees: toRupees(Number(row.total_gst_paise)),
      })
    );

    return NextResponse.json({
      settled: true,
      invoiceId,
      paymentReference,
      dashboard: getDashboardSnapshot(db, Number(body.outputGst ?? 150000), 0),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

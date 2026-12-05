import { NextRequest, NextResponse } from "next/server";
import { getDashboardSnapshot } from "@/lib/engine/reconcile";
import { ensureSeeded } from "@/lib/engine/seed";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  const db = ensureSeeded();
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "release" ? "release" : "base";
  const snap = getDashboardSnapshot(db, 150000, 0);

  if (mode === "release") {
    const cleared = snap.invoices.filter((i) => i.status === "CLEARED_TO_RELEASE");
    const headers = [
      "Beneficiary Name",
      "Vendor GSTIN",
      "Invoice No",
      "GST Release Amount (INR)",
      "ITC-Lock Status",
      "GSTR-2B Verified Period",
      "Bank Payment Remark",
    ];
    const rows = cleared.map((inv) => [
      inv.vendorName,
      inv.vendorGstin,
      inv.rawInvoiceNo,
      inv.totalGstRupees,
      inv.status,
      snap.latestPeriod,
      `GST Release post GSTR-2B verification (${inv.rawInvoiceNo})`,
    ]);
    const csv = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="itc-lock-bank-gst-release.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  const headers = [
    "Beneficiary Name",
    "Vendor GSTIN",
    "Invoice No",
    "Pay Now Base (INR)",
    "GST Retained in Buyer A Bank (INR)",
    "Total Invoice (INR)",
    "Current Hold Status",
    "Bank Payment Remark",
  ];
  const rows = snap.invoices.map((inv) => [
    inv.vendorName,
    inv.vendorGstin,
    inv.rawInvoiceNo,
    inv.taxableValueRupees,
    inv.totalGstRupees,
    inv.totalInvoiceRupees,
    inv.status,
    "Base paid; GST retained in Buyer bank u/s 16(2)(aa)",
  ]);
  const csv = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="itc-lock-bank-base-payout.csv"',
      "Cache-Control": "no-store",
    },
  });
}

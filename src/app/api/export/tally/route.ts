import { NextResponse } from "next/server";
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

export async function GET() {
  const db = ensureSeeded();
  const snap = getDashboardSnapshot(db, 150000, 0);

  const headers = [
    "Invoice No",
    "Invoice Date",
    "Supplier Trade Name",
    "Supplier GSTIN",
    "Place of Supply",
    "HSN",
    "Taxable Value (Base Paid INR)",
    "CGST (INR)",
    "SGST (INR)",
    "IGST (INR)",
    "Total GST (INR)",
    "Total Invoice Value (INR)",
    "ITC-Lock Status",
    "Mismatch Code",
    "GST IMS Action",
    "180d Due Date",
    "Vendor Score",
  ];

  const rows = snap.invoices.map((inv) => [
    inv.rawInvoiceNo,
    inv.invoiceDate,
    inv.vendorName,
    inv.vendorGstin,
    inv.placeOfSupply,
    inv.hsnSummary,
    inv.taxableValueRupees,
    inv.cgstRupees,
    inv.sgstRupees,
    inv.igstRupees,
    inv.totalGstRupees,
    inv.totalInvoiceRupees,
    inv.status,
    inv.mismatchCode ?? "NONE",
    inv.imsRecommendation,
    inv.dueDate180d,
    inv.vendorScore,
  ]);

  const csv = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="itc-lock-tally-export.csv"',
      "Cache-Control": "no-store",
    },
  });
}

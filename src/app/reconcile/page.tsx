"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileJson,
  MessageSquareWarning,
  Send,
  Sparkles,
} from "lucide-react";
import { formatINR, ImsBadge, StatusBadge } from "@/components/StatusBadges";
import type { ImsAction, InvoiceStatus, MismatchImsAnalysis } from "@/lib/types";

interface ReconcileInvoice {
  id: number;
  vendorName: string;
  vendorGstin: string;
  rawInvoiceNo: string;
  invoiceDate: string;
  taxableValueRupees: number;
  cgstRupees: number;
  sgstRupees: number;
  igstRupees: number;
  totalGstRupees: number;
  placeOfSupply: string;
  taxMode: string;
  status: InvoiceStatus;
  mismatchCode: string | null;
  imsRecommendation: ImsAction;
  aiDiagnosis: MismatchImsAnalysis | null;
  matched2b: {
    rawInum: string;
    dt: string;
    pos: string;
    itcavl: string;
    txvalRupees: number;
    cgstRupees: number;
    sgstRupees: number;
    igstRupees: number;
    valRupees: number;
    reason: string | null;
  } | null;
}

interface DashboardPayload {
  latestPeriod: string;
  bacImpact: {
    verifiedItcRupees: number;
    cashProtectedInBuyerBankRupees: number;
    lastRunUnlockedRupees: number;
  };
  invoices: ReconcileInvoice[];
}

export default function ReconcilePage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [utrInputs, setUtrInputs] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/dashboard", { cache: "no-store" });
    setData(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runReconcile(body: Record<string, unknown>) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, runAiDiagnosis: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reconciliation failed");
      setData(json.dashboard);
      if (json.summary?.totalItcUnlockedRupees > 0) {
        setBanner(
          `+${formatINR(json.summary.totalItcUnlockedRupees)} ITC Unlocked! Cleared ITC is now ${formatINR(json.summary.totalItcClearedRupees)}.`
        );
      } else if (json.summary) {
        setBanner(
          `Reconciled Period ${json.summary.returnPeriod}: ${formatINR(json.summary.totalItcClearedRupees)} Cleared · ${formatINR(json.summary.totalItcBlockedRupees)} Held Safely in Buyer Bank.`
        );
      }
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleJsonUpload(file: File | null) {
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text);
      await runReconcile({ gstr2bJson: parsed });
    } catch {
      setBanner("Invalid GSTR-2B JSON file.");
    }
  }

  async function settleInvoice(invoiceId: number) {
    const utr = (utrInputs[invoiceId] || `UTR-HDFC-${20261200 + invoiceId}`).trim();
    setBusy(true);
    try {
      const res = await fetch("/api/ledger/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId, paymentReference: utr }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to settle");
      setData(json.dashboard);
      setBanner(`Invoice #${invoiceId} marked SETTLED (UTR: ${utr}).`);
    } catch (e) {
      setBanner(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading reconciliation workbench...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
            Deterministic GSTR-2B Diff + Gemini 3.5 Flash IMS Advisor
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            GSTR-2B &amp; IMS Reconciliation Workbench
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Active Period: <strong className="font-mono">{data.latestPeriod}</strong> · Cleared ITC:{" "}
            <strong className="text-emerald-700">{formatINR(data.bacImpact.verifiedItcRupees)}</strong> · Held:{" "}
            <strong className="text-amber-700">{formatINR(data.bacImpact.cashProtectedInBuyerBankRupees)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
            <FileJson className="w-3.5 h-3.5 text-slate-600" />
            Upload GSTR-2B JSON
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleJsonUpload(e.target.files?.[0] || null)}
            />
          </label>
          <button
            onClick={() => runReconcile({ preset: "month1" })}
            disabled={busy}
            className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 disabled:opacity-50 cursor-pointer"
          >
            Load Month 1 (112026)
          </button>
          <button
            onClick={() => runReconcile({ preset: "month2" })}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busy ? "Processing..." : "Load Month 2 Resolved (+₹36k Unlock)"}
          </button>
        </div>
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {banner}
        </div>
      )}

      <div className="space-y-4">
        {data.invoices.map((inv) => {
          const isHeld = inv.status === "GST_HELD" || inv.status === "FIX_REQUESTED";
          return (
            <div
              key={inv.id}
              className={`bg-white rounded-xl border p-5 shadow-xs ${
                isHeld ? "border-rose-200" : "border-emerald-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{inv.vendorName}</h2>
                    <StatusBadge status={inv.status} />
                    <ImsBadge action={inv.imsRecommendation} />
                    {inv.mismatchCode && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {inv.mismatchCode}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-mono mt-1">
                    Bill: {inv.rawInvoiceNo} ({inv.invoiceDate}) · GSTIN: {inv.vendorGstin} · POS: {inv.placeOfSupply} · {inv.taxMode}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">GST At Stake</div>
                  <div className={`text-xl font-bold tabular-nums ${isHeld ? "text-amber-700" : "text-emerald-700"}`}>
                    {formatINR(inv.totalGstRupees)}
                  </div>
                </div>
              </div>

              {/* Side-by-side Purchase Register vs GSTR-2B */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5">
                  <div className="font-bold text-slate-700 uppercase mb-1.5">
                    Buyer A Purchase Register (Raw Bill)
                  </div>
                  <div className="grid grid-cols-2 gap-y-1 font-mono">
                    <span className="text-slate-500">Invoice #:</span>
                    <span className="font-semibold text-slate-900">{inv.rawInvoiceNo}</span>
                    <span className="text-slate-500">Taxable Value:</span>
                    <span className="tabular-nums">{formatINR(inv.taxableValueRupees)}</span>
                    <span className="text-slate-500">CGST / SGST:</span>
                    <span className="tabular-nums">
                      {formatINR(inv.cgstRupees)} / {formatINR(inv.sgstRupees)}
                    </span>
                    <span className="text-slate-500">IGST / POS:</span>
                    <span className="tabular-nums">
                      {formatINR(inv.igstRupees)} (State {inv.placeOfSupply})
                    </span>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5">
                  <div className="font-bold text-slate-700 uppercase mb-1.5">
                    Official GSTN GSTR-2B Row
                  </div>
                  {inv.matched2b ? (
                    <div className="grid grid-cols-2 gap-y-1 font-mono">
                      <span className="text-slate-500">GSTR-2B inum:</span>
                      <span className="font-semibold text-slate-900">
                        {inv.matched2b.rawInum} (itcavl: {inv.matched2b.itcavl})
                      </span>
                      <span className="text-slate-500">txval:</span>
                      <span className="tabular-nums">{formatINR(inv.matched2b.txvalRupees)}</span>
                      <span className="text-slate-500">CGST / SGST:</span>
                      <span className="tabular-nums">
                        {formatINR(inv.matched2b.cgstRupees)} / {formatINR(inv.matched2b.sgstRupees)}
                      </span>
                      <span className="text-slate-500">IGST / POS:</span>
                      <span className="tabular-nums">
                        {formatINR(inv.matched2b.igstRupees)} (State {inv.matched2b.pos})
                      </span>
                    </div>
                  ) : (
                    <div className="text-rose-700 font-medium py-3">
                      Not found in Buyer A&apos;s GSTR-2B for period {data.latestPeriod}.
                    </div>
                  )}
                </div>
              </div>

              {/* Gemini IMS Diagnosis + Action Controls */}
              {inv.aiDiagnosis && (
                <div className="mt-4 rounded-lg bg-blue-50/70 border border-blue-200 p-3.5 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-blue-900 flex items-center gap-1.5">
                      <MessageSquareWarning className="w-4 h-4 text-blue-600" />
                      Gemini IMS &amp; Root-Cause Diagnosis ({inv.aiDiagnosis.aiSource || "gemini-3.5-flash"})
                    </span>
                    <ImsBadge action={inv.aiDiagnosis.imsRecommendedAction} />
                  </div>
                  <p className="text-slate-800">
                    <strong>Root Cause:</strong> {inv.aiDiagnosis.rootCauseSummary}
                  </p>
                  <p className="text-slate-700">
                    <strong>IMS Guidance:</strong> {inv.aiDiagnosis.imsRationale}
                  </p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                {isHeld && (
                  <Link
                    href={`/vendors?invoiceId=${inv.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Generate Marathi / Hindi / English Fix Notice →
                  </Link>
                )}
                {inv.status === "CLEARED_TO_RELEASE" && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`UTR-HDFC-${20261200 + inv.id}`}
                      value={utrInputs[inv.id] || ""}
                      onChange={(e) =>
                        setUtrInputs((prev) => ({ ...prev, [inv.id]: e.target.value }))
                      }
                      className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      onClick={() => void settleInvoice(inv.id)}
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Mark Settled (Release {formatINR(inv.totalGstRupees)})
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

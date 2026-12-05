"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { formatINR, ImsBadge, StatusBadge, Timer180Bar } from "@/components/StatusBadges";
import type { ImsAction, InvoiceStatus } from "@/lib/types";
import type { TimerSeverity } from "@/lib/engine/timer180";

interface DashboardInvoice {
  id: number;
  vendorName: string;
  vendorGstin: string;
  vendorScore: number;
  rawInvoiceNo: string;
  invoiceDate: string;
  dueDate180d: string;
  taxableValueRupees: number;
  totalGstRupees: number;
  totalInvoiceRupees: number;
  placeOfSupply: string;
  taxMode: string;
  status: InvoiceStatus;
  mismatchCode: string | null;
  imsRecommendation: ImsAction;
  timer180: {
    daysElapsed: number;
    daysRemaining: number;
    severity: TimerSeverity;
    percentUsed: number;
  };
}

interface DashboardData {
  latestPeriod: string;
  bacImpact: {
    outputGstFromCRupees: number;
    totalBaseRupees: number;
    totalGstRupees: number;
    verifiedItcRupees: number;
    blockedHeldRupees: number;
    settledRupees: number;
    netGstPayableToGovtRupees: number;
    cashProtectedInBuyerBankRupees: number;
    lastRunUnlockedRupees: number;
  };
  invoices: DashboardInvoice[];
}

export default function CommandCenterPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [outputGst, setOutputGst] = useState(150000);
  const [dayOffset, setDayOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ title: string; tone: "emerald" | "amber" } | null>(null);

  const fetchDashboard = useCallback(async (gstVal: number, offsetVal: number) => {
    const res = await fetch(`/api/dashboard?outputGst=${gstVal}&simulateDayOffset=${offsetVal}`, {
      cache: "no-store",
    });
    const json = (await res.json()) as DashboardData;
    setData(json);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchDashboard(outputGst, dayOffset);
  }, [fetchDashboard, outputGst, dayOffset]);

  async function runPreset(preset: "reset" | "month1" | "month2") {
    setBusyAction(preset);
    setToast(null);
    try {
      const res = await fetch("/api/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preset,
          outputGst,
          runAiDiagnosis: preset !== "reset",
        }),
      });
      const json = await res.json();
      setData(json.dashboard);
      if (preset === "month2" && json.summary?.totalItcUnlockedRupees > 0) {
        setToast({
          title: `+${formatINR(json.summary.totalItcUnlockedRupees)} ITC Unlocked! Deccan Hydraulics filed GSTR-1 in Month 2 (122026).`,
          tone: "emerald",
        });
      } else if (preset === "month1") {
        setToast({
          title: `Month 1 GSTR-2B reconciled: ${formatINR(json.summary.cashProtectedInBuyerBankRupees)} safely retained in Buyer A's bank.`,
          tone: "amber",
        });
      } else {
        setToast({
          title: "Reset to Unverified Pre-Payment Split State (all 5 Pune B2B bills held before GSTR-2B).",
          tone: "amber",
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  if (loading || !data) {
    return (
      <div className="py-20 text-center text-slate-500 text-sm">
        Loading Pune B2B SQLite Ledger &amp; B→A→C Cash Impact...
      </div>
    );
  }

  const { bacImpact, invoices, latestPeriod } = data;
  const periodLabel =
    latestPeriod === "122026"
      ? "Month 2 (Dec 2026 Resolved · 122026)"
      : "Month 1 (Nov 2026 · 112026)";

  return (
    <div className="space-y-6">
      {/* Top Action & Demo Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              Active Period: {periodLabel}
            </span>
            <span className="text-xs text-slate-500">
              5 Bills · {formatINR(bacImpact.totalBaseRupees)} Base + {formatINR(bacImpact.totalGstRupees)} GST
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-1">
            B → A → C Cash-Offset &amp; GST Retention Command Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => runPreset("reset")}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Unverified
          </button>
          <button
            onClick={() => runPreset("month1")}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {busyAction === "month1" ? "Reconciling..." : "Run Month 1 GSTR-2B"}
          </button>
          <button
            onClick={() => runPreset("month2")}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white shadow-xs disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busyAction === "month2" ? "Unlocking..." : "Upload Month 2 Resolved (+₹36k)"}
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between text-sm font-semibold ${
            toast.tone === "emerald"
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-amber-50 border-amber-300 text-amber-900"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast.title}
          </span>
          <button onClick={() => setToast(null)} className="text-xs underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase">
            Output GST Collected from C
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatINR(bacImpact.outputGstFromCRupees)}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <label className="text-[11px] text-slate-500">Adjust C Output:</label>
            <input
              type="number"
              step={10000}
              min={0}
              value={outputGst}
              onChange={(e) => setOutputGst(Math.max(0, Number(e.target.value) || 0))}
              className="w-28 px-2 py-0.5 text-xs font-mono border border-slate-300 rounded bg-slate-50"
            />
          </div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-emerald-800 uppercase flex items-center justify-between">
            <span>Verified ITC Offset</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-900 mt-1 tabular-nums">
            {formatINR(bacImpact.verifiedItcRupees)}
          </div>
          <div className="text-xs text-emerald-700 mt-2">
            Reduces cash payable to Govt (2B verified)
          </div>
        </div>

        <div className="bg-amber-50/80 border border-amber-300 rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-amber-900 uppercase flex items-center justify-between">
            <span>GST Held in Buyer Bank</span>
            <Lock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-bold text-amber-900 mt-1 tabular-nums">
            {formatINR(bacImpact.cashProtectedInBuyerBankRupees)}
          </div>
          <div className="text-xs text-amber-800 mt-2">
            Zero RBI escrow — retained in Buyer A&apos;s bank
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-300 uppercase">
            Net Cash Payable to Govt
          </div>
          <div className="text-2xl font-bold text-white mt-1 tabular-nums">
            {formatINR(bacImpact.netGstPayableToGovtRupees)}
          </div>
          <div className="text-xs text-emerald-400 mt-2 tabular-nums">
            vs {formatINR(bacImpact.outputGstFromCRupees)} without ITC offset
          </div>
        </div>
      </div>

      {/* B -> A -> C Interactive Flow Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              How B → A → C Cash Protection Works
            </h2>
            <p className="text-xs text-slate-500">
              Buyer A offsets Input GST paid to B against Output GST collected from C — only holding unpaid/mismatched GST inside A&apos;s own bank.
            </p>
          </div>
          <Link
            href="/reconcile"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Inspect Line-by-Line Mismatches &amp; Gemini IMS <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase">1. Supplier B (5 Vendors)</div>
            <div className="text-base font-bold text-slate-900 mt-1 tabular-nums">
              Base Paid: {formatINR(bacImpact.totalBaseRupees)}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              Suppliers received 100% of goods/service value immediately; {formatINR(bacImpact.blockedHeldRupees)} GST held until GSTR-1 reflects.
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
            <div className="text-[11px] font-bold text-emerald-700 uppercase">2. Indian SMB A (Buyer)</div>
            <div className="text-base font-bold text-emerald-900 mt-1 tabular-nums">
              Cash Shielded: {formatINR(bacImpact.cashProtectedInBuyerBankRupees)}
            </div>
            <div className="text-xs text-emerald-800 mt-1">
              Without ITC-Lock, paying {formatINR(bacImpact.blockedHeldRupees)} to non-compliant suppliers drains working capital + forces double tax outflow.
            </div>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3.5">
            <div className="text-[11px] font-bold text-blue-700 uppercase">3. Customer C → Govt (GSTR-3B)</div>
            <div className="text-base font-bold text-blue-950 mt-1 tabular-nums">
              Net Tax Remitted: {formatINR(bacImpact.netGstPayableToGovtRupees)}
            </div>
            <div className="text-xs text-blue-800 mt-1 tabular-nums">
              {formatINR(bacImpact.outputGstFromCRupees)} Output − {formatINR(bacImpact.verifiedItcRupees)} Verified ITC = {formatINR(bacImpact.netGstPayableToGovtRupees)}.
            </div>
          </div>
        </div>

        {/* Visual Cash Exposure Comparison Bar Chart */}
        <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Working-Capital Exposure: Without ITC-Lock vs. With ITC-Lock
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/export/bank?mode=base"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-800"
              >
                <Download className="w-3 h-3 text-slate-600" />
                Bank Base Payout CSV
              </a>
              <a
                href="/api/export/bank?mode=release"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800"
              >
                <Download className="w-3 h-3 text-emerald-700" />
                Cleared GST Release CSV
              </a>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>Without ITC-Lock (100% Upfront Payment → Cash Stuck in Non-Compliant Vendors)</span>
                <span className="font-mono font-bold text-rose-700 tabular-nums">
                  {formatINR(bacImpact.cashProtectedInBuyerBankRupees)} at risk
                </span>
              </div>
              <div className="w-full h-5 bg-slate-100 rounded-md overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full flex items-center justify-center text-[10px] font-bold text-white"
                  style={{
                    width: `${Math.round(
                      (bacImpact.verifiedItcRupees / Math.max(1, bacImpact.totalGstRupees)) * 100
                    )}%`,
                  }}
                >
                  {formatINR(bacImpact.verifiedItcRupees)} OK
                </div>
                <div
                  className="bg-rose-500 h-full flex items-center justify-center text-[10px] font-bold text-white"
                  style={{
                    width: `${Math.round(
                      (bacImpact.cashProtectedInBuyerBankRupees / Math.max(1, bacImpact.totalGstRupees)) * 100
                    )}%`,
                  }}
                >
                  {formatINR(bacImpact.cashProtectedInBuyerBankRupees)} LEAKED TO SUPPLIERS
                </div>
              </div>
            </div>

            <div>
              <div className="flex justify-between font-medium text-slate-700 mb-1">
                <span>With ITC-Lock (Split-Pay Retention → Unfiled GST Stays in Buyer A&apos;s Own Bank)</span>
                <span className="font-mono font-bold text-emerald-700 tabular-nums">
                  ₹0 leaked · {formatINR(bacImpact.cashProtectedInBuyerBankRupees)} protected
                </span>
              </div>
              <div className="w-full h-5 bg-slate-100 rounded-md overflow-hidden flex">
                <div
                  className="bg-emerald-600 h-full flex items-center justify-center text-[10px] font-bold text-white"
                  style={{
                    width: `${Math.round(
                      (bacImpact.verifiedItcRupees / Math.max(1, bacImpact.totalGstRupees)) * 100
                    )}%`,
                  }}
                >
                  {formatINR(bacImpact.verifiedItcRupees)} Cleared
                </div>
                <div
                  className="bg-amber-500 h-full flex items-center justify-center text-[10px] font-bold text-slate-950"
                  style={{
                    width: `${Math.round(
                      (bacImpact.cashProtectedInBuyerBankRupees / Math.max(1, bacImpact.totalGstRupees)) * 100
                    )}%`,
                  }}
                >
                  {formatINR(bacImpact.cashProtectedInBuyerBankRupees)} SAFE IN BUYER BANK
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Purchase Ledger & Section 16(2) 180-Day Countdown */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Purchase Invoices &amp; Section 16(2) 180-Day Watchlist
            </h2>
            <p className="text-xs text-slate-500">
              Rule 37 requires supplier payment within 180 days — ITC-Lock alerts Buyer A &amp; their CA at Day 150 / 165 / 180.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setDayOffset((d) => (d === 0 ? 155 : 0))}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                dayOffset > 0
                  ? "bg-amber-600 text-white border-amber-700"
                  : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {dayOffset > 0 ? "Showing +155 Days (Reset to Today)" : "Simulate +155 Days (180d Alert)"}
            </button>
            <button
              onClick={() => fetchDashboard(outputGst, dayOffset)}
              className="p-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Supplier &amp; Invoice</th>
                <th className="py-3 px-3 text-right">Base Paid</th>
                <th className="py-3 px-3 text-right">GST Amount</th>
                <th className="py-3 px-3">State &amp; Diagnosis</th>
                <th className="py-3 px-3">IMS Action</th>
                <th className="py-3 px-3">180d Guard</th>
                <th className="py-3 px-4 text-right">Next Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoices.map((inv) => {
                const isHeld = inv.status === "GST_HELD" || inv.status === "FIX_REQUESTED";
                return (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{inv.vendorName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {inv.rawInvoiceNo} · {inv.vendorGstin}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Date: {inv.invoiceDate} · Score: {inv.vendorScore}/100
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-800 tabular-nums">
                      {formatINR(inv.taxableValueRupees)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                      <span className={isHeld ? "text-amber-700" : "text-emerald-700"}>
                        {formatINR(inv.totalGstRupees)}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="space-y-1">
                        <StatusBadge status={inv.status} />
                        {inv.mismatchCode && (
                          <div className="text-[11px] font-mono text-slate-600">
                            {inv.mismatchCode}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <ImsBadge action={inv.imsRecommendation} />
                    </td>
                    <td className="py-3 px-3">
                      <Timer180Bar
                        daysElapsed={inv.timer180.daysElapsed}
                        daysRemaining={inv.timer180.daysRemaining}
                        severity={inv.timer180.severity}
                        percentUsed={inv.timer180.percentUsed}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isHeld ? (
                        <Link
                          href={`/vendors?invoiceId=${inv.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Send Fix Notice
                        </Link>
                      ) : (
                        <Link
                          href="/reconcile"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                        >
                          {inv.status === "SETTLED" ? "View UTR" : "Settle / View"}
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Languages,
  ScrollText,
  Sparkles,
} from "lucide-react";
import { formatINR, StatusBadge } from "@/components/StatusBadges";
import type { InvoiceStatus, MultilingualNotice, NoticeLang } from "@/lib/types";

interface VendorRow {
  id: number;
  gstin: string;
  tradeName: string;
  stateCode: string;
  preferredLanguage: string;
  complianceScore: number;
  totalInvoices: number;
  cleanFiledCount: number;
  avgFilingDelayDays: number;
}

interface InvoiceOption {
  id: number;
  vendorName: string;
  rawInvoiceNo: string;
  totalGstRupees: number;
  status: InvoiceStatus;
  mismatchCode: string | null;
}

interface LedgerRow {
  id: number;
  invoiceNo: string;
  vendorName: string;
  entryType: string;
  amountRupees: number;
  paymentReference: string | null;
  bankNote: string;
  createdAt: string;
}

interface AuditRow {
  id: number;
  actor: string;
  action: string;
  fromState: string | null;
  toState: string | null;
  detailsJson: string;
  createdAt: string;
}

export default function VendorsNoticePage() {
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number>(2);
  const [lang, setLang] = useState<NoticeLang>("mr");
  const [notice, setNotice] = useState<MultilingualNotice | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/dashboard", { cache: "no-store" });
    const json = await res.json();
    setVendors(json.vendors || []);
    setInvoices(json.invoices || []);
    setLedger(json.ledger || []);
    setAuditLogs(json.auditLogs || []);

    const params = new URLSearchParams(window.location.search);
    const paramId = Number(params.get("invoiceId"));
    if (paramId > 0) {
      setSelectedInvoiceId(paramId);
    } else {
      const firstHeld = (json.invoices || []).find(
        (i: InvoiceOption) => i.status === "GST_HELD" || i.status === "FIX_REQUESTED"
      );
      if (firstHeld) setSelectedInvoiceId(firstHeld.id);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function generateNotice(targetLang: NoticeLang = lang, targetInvId: number = selectedInvoiceId) {
    setBusy(true);
    setCopied(false);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId: targetInvId, language: targetLang }),
      });
      const json = await res.json();
      if (res.ok) {
        setNotice(json.notice);
        setWhatsappUrl(json.whatsappUrl || "");
        void loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  function copyMessage() {
    if (!notice) return;
    void navigator.clipboard.writeText(notice.whatsappMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
          Vendor Compliance + Multilingual Table 9A/9B Recovery
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">
          Vendor Reliability Ledger &amp; Notice Studio
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Vendor Scorecards + Retention Ledger */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              Supplier Compliance Reliability Scorecards
            </h2>
            <div className="space-y-2.5">
              {vendors.map((v) => {
                const grade =
                  v.complianceScore >= 85
                    ? { label: "Tier A", cls: "bg-emerald-100 text-emerald-800" }
                    : v.complianceScore >= 65
                      ? { label: "Tier B", cls: "bg-amber-100 text-amber-800" }
                      : { label: "Tier C (High Risk)", cls: "bg-rose-100 text-rose-800" };
                return (
                  <div
                    key={v.id}
                    className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{v.tradeName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {v.gstin} · Clean: {v.cleanFiledCount}/{v.totalInvoices} · Avg Delay: {v.avgFilingDelayDays}d
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-lg font-bold text-slate-900 tabular-nums">
                        {v.complianceScore}/100
                      </div>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${grade.cls}`}>
                        {grade.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-slate-600" />
              Buyer-Bank Retention Ledger (Zero RBI Escrow)
            </h2>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
              {ledger.map((l) => (
                <div key={l.id} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 mr-1.5">
                        {l.entryType}
                      </span>
                      {l.vendorName} ({l.invoiceNo})
                    </div>
                    <div className="text-slate-500 mt-0.5">{l.bankNote}</div>
                  </div>
                  <div className="font-mono font-bold text-slate-800 tabular-nums shrink-0">
                    {formatINR(l.amountRupees)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Multilingual Notice Studio */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2">
                <Languages className="w-4 h-4 text-blue-600" />
                Multilingual Vendor Fix Notice Studio
              </h2>
              {notice?.aiSource && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  {notice.aiSource}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 block">
                Select Invoice for GSTR-1 Table 9A/9B Follow-up:
              </label>
              <select
                value={selectedInvoiceId}
                onChange={(e) => setSelectedInvoiceId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    #{inv.id} · {inv.vendorName} ({inv.rawInvoiceNo}) — {formatINR(inv.totalGstRupees)} [{inv.status}]
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { code: "mr", label: "मराठी (Marathi)" },
                  { code: "hi", label: "हिंदी (Hindi)" },
                  { code: "en", label: "English" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.code}
                  onClick={() => {
                    setLang(tab.code);
                    void generateNotice(tab.code, selectedInvoiceId);
                  }}
                  disabled={busy}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    lang === tab.code
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <button
                onClick={() => void generateNotice(lang, selectedInvoiceId)}
                disabled={busy}
                className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {busy ? "Generating..." : "Generate via Gemini 3.5"}
              </button>
            </div>

            {notice ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-800">{notice.subject}</div>
                <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-sm whitespace-pre-line text-slate-900 leading-relaxed">
                  {notice.whatsappMessage}
                </div>
                <div className="text-xs text-slate-600">
                  <strong>Legal Basis:</strong> {notice.legalReference}
                </div>
                <ul className="text-xs text-slate-700 space-y-1 list-disc pl-4">
                  {notice.requiredVendorActionChecklist.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    onClick={copyMessage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied!" : "Copy WhatsApp Notice"}
                  </button>
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in WhatsApp
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-lg bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                Click <strong>मराठी (Marathi)</strong>, <strong>हिंदी (Hindi)</strong>, or <strong>Generate via Gemini 3.5</strong> to craft a payment-hold correction notice.
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-2">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              Immutable Audit Trail (Engine vs Gemini 3.5 Flash)
            </h2>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
              {auditLogs.slice(0, 12).map((a) => (
                <div key={a.id} className="py-1.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-blue-700 mr-1.5">{a.actor}</span>
                    <span className="text-slate-800 font-medium">{a.action}</span>
                    {a.toState && (
                      <span className="ml-2">
                        <StatusBadge status={a.toState as InvoiceStatus} />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono shrink-0">{a.createdAt}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

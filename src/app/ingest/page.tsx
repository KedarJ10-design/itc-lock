"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileScan,
  Lock,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { formatINR } from "@/components/StatusBadges";
import { validateGstinMod36 } from "@/lib/engine/gstin";
import type { BillExtractionResult } from "@/lib/types";

interface SampleSummary {
  filename: string;
  scenarioId: number;
  scenarioKey: string;
  supplierName: string;
  invoiceNumber: string;
  totalGst: number;
  totalAmount: number;
}

interface ExtractResponse {
  extracted: BillExtractionResult;
  validation: {
    supplierGstin: { valid: boolean; reason: string; expectedCheckDigit: string | null; stateName: string | null };
    buyerGstin: { valid: boolean; reason: string; expectedCheckDigit: string | null; stateName: string | null };
  };
  splitDecision: {
    payBaseImmediatelyRupees: number;
    retainGstInBuyerBankRupees: number;
    totalInvoiceRupees: number;
    holdReason: string;
  };
  savedInvoiceId: number | null;
}

export default function IngestPage() {
  const [samples, setSamples] = useState<SampleSummary[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastSample, setLastSample] = useState<string | null>(null);
  const [tamperTypo, setTamperTypo] = useState(false);

  useEffect(() => {
    fetch("/api/invoices/extract")
      .then((r) => r.json())
      .then((d) => setSamples(d.samples || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  async function extractSample(filename: string, save = false) {
    setBusy(save ? "save" : filename);
    setError(null);
    setLastSample(filename);
    setSelectedFile(null);
    setTamperTypo(false);
    try {
      const res = await fetch("/api/invoices/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleFilename: filename, save }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Extraction failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function extractUploaded(save = false) {
    if (!selectedFile) return;
    setBusy(save ? "save" : "upload");
    setError(null);
    setLastSample(null);
    setTamperTypo(false);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("save", save ? "true" : "false");
      const res = await fetch("/api/invoices/extract", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload extraction failed");
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const rawSupplierGstin = result?.extracted.supplierGstin || "";
  const tamperedChar = rawSupplierGstin.endsWith("9") ? "X" : "9";
  const effectiveSupplierGstin =
    tamperTypo && rawSupplierGstin.length === 15
      ? rawSupplierGstin.slice(0, 14) + tamperedChar
      : rawSupplierGstin;
  const liveSupplierCheck = effectiveSupplierGstin
    ? validateGstinMod36(effectiveSupplierGstin)
    : null;

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
          Multimodal AI + Deterministic Pre-Payment Gate
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">
          Bill Ingestion &amp; Gemini 3.5 Flash Extractor
        </h1>
        <p className="text-sm text-slate-600">
          Upload a WhatsApp photo / PDF of a supplier bill (or inspect our 5 Pune B2B sample invoices). Gemini extracts structured fields; deterministic code verifies the 15-digit Mod-36 GSTIN checksum and locks the exact split payment.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Pane: Upload & Sample Bills */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide flex items-center gap-2">
              <UploadCloud className="w-4 h-4 text-blue-600" />
              Upload Real Bill (JPG, PNG, PDF, HTML)
            </h2>
            <label className="block border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-5 text-center cursor-pointer bg-slate-50/70 transition-colors">
              <input
                type="file"
                accept="image/*,.pdf,.html,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setSelectedFile(f);
                  setLastSample(null);
                  setError(null);
                }}
              />
              <FileScan className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-800">
                {selectedFile ? selectedFile.name : "Click to choose WhatsApp bill photo or PDF"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Parsed live by Gemini 3.5 Flash Lite
              </div>
            </label>
            <button
              onClick={() => extractUploaded(false)}
              disabled={!selectedFile || busy !== null}
              className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {busy === "upload" ? "Extracting via Gemini 3.5..." : "Extract & Compute Split Hold"}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              1-Click Pune B2B Fixture Bills
            </h2>
            <div className="space-y-2">
              {samples.map((s) => (
                <button
                  key={s.filename}
                  onClick={() => extractSample(s.filename, false)}
                  disabled={busy !== null}
                  className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    lastSample === s.filename
                      ? "border-blue-500 bg-blue-50/60"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      {s.scenarioId}. {s.supplierName}
                    </span>
                    <span className="text-xs font-mono font-semibold text-amber-700">
                      GST {formatINR(s.totalGst)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {s.invoiceNumber} · {s.scenarioKey}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Pane: Extraction Output + Live Document Preview */}
        <div className="lg:col-span-8 space-y-5">
          {error && (
            <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-4 text-sm font-medium">
              {error}
            </div>
          )}

          {!result && !lastSample && !previewObjectUrl ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 shadow-xs">
              Select any Pune B2B sample bill on the left or upload your own invoice image/PDF to see side-by-side bill preview, Gemini extraction, and the Mod-36 GSTIN tamper test.
            </div>
          ) : (
            <div className="space-y-4">
              {result && (
                <>
                  {/* Split Decision Banner */}
                  <div className="bg-slate-900 text-white rounded-xl p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Pre-Payment Split Gate Decision
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-blue-300">
                        AI Engine: {result.extracted.aiSource || "gemini-3.5-flash-lite"} · Conf{" "}
                        {Math.round((result.extracted.extractionConfidence || 0.95) * 100)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/40 p-3.5">
                        <div className="text-xs text-emerald-300 font-semibold uppercase">
                          Pay Immediately (Base)
                        </div>
                        <div className="text-2xl font-bold text-white mt-1 tabular-nums">
                          {formatINR(result.splitDecision.payBaseImmediatelyRupees)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-amber-500/15 border border-amber-400/40 p-3.5">
                        <div className="text-xs text-amber-300 font-semibold uppercase flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          Retain in Buyer A Bank (GST)
                        </div>
                        <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                          {formatINR(result.splitDecision.retainGstInBuyerBankRupees)}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 mt-3">
                      {liveSupplierCheck && !liveSupplierCheck.valid
                        ? `TAMPER CAUGHT: GSTIN ${effectiveSupplierGstin} failed Mod-36 checksum (Expected digit ${liveSupplierCheck.expectedCheckDigit}, got ${liveSupplierCheck.actualCheckDigit}) — mandatory GST Hold enforced!`
                        : result.splitDecision.holdReason}
                    </p>
                  </div>

                  {/* Deterministic GSTIN & Mod-36 Tamper Check */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        Extracted Invoice &amp; Live Mod-36 Checksum Tamper Test
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {rawSupplierGstin.length === 15 && (
                          <button
                            onClick={() => setTamperTypo((t) => !t)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                              tamperTypo
                                ? "bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200"
                                : "bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100"
                            }`}
                          >
                            {tamperTypo ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" /> Restore Valid GSTIN
                              </>
                            ) : (
                              <>
                                <ShieldAlert className="w-3.5 h-3.5" /> Simulate Typo GSTIN ({rawSupplierGstin[14]} → {tamperedChar})
                              </>
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => (lastSample ? extractSample(lastSample, true) : extractUploaded(true))}
                          disabled={busy !== null}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {busy === "save"
                            ? "Saving..."
                            : result.savedInvoiceId
                              ? `Saved (#${result.savedInvoiceId})`
                              : "Save Bill to Ledger"}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div
                        className={`p-3 rounded-lg border ${
                          liveSupplierCheck && !liveSupplierCheck.valid
                            ? "bg-rose-50 border-rose-300"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className="text-xs text-slate-500">Supplier B</div>
                        <div className="font-semibold text-slate-900">{result.extracted.supplierName}</div>
                        <div className="font-mono text-xs mt-1 flex flex-wrap items-center gap-1.5">
                          <span>{effectiveSupplierGstin}</span>
                          {liveSupplierCheck?.valid ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Mod-36 OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-rose-700 font-bold">
                              <AlertTriangle className="w-3.5 h-3.5" /> CHECKSUM_MISMATCH (Expected{" "}
                              {liveSupplierCheck?.expectedCheckDigit}, Got {liveSupplierCheck?.actualCheckDigit})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-xs text-slate-500">Invoice Details</div>
                        <div className="font-semibold text-slate-900 font-mono">
                          {result.extracted.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-600 mt-1">
                          Date: {result.extracted.invoiceDate} · POS: {result.extracted.placeOfSupplyStateCode} · HSN: {result.extracted.hsnCodes.join(", ")}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">Taxable Base</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatINR(result.extracted.taxableValue)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">CGST</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatINR(result.extracted.cgstAmount)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">SGST</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatINR(result.extracted.sgstAmount)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">IGST</div>
                        <div className="font-bold text-slate-900 tabular-nums">
                          {formatINR(result.extracted.igstAmount)}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded-lg border text-xs ${
                        result.extracted.taxSlabAnomalyFlag
                          ? "bg-amber-50 border-amber-300 text-amber-900"
                          : "bg-emerald-50 border-emerald-200 text-emerald-900"
                      }`}
                    >
                      <strong>HSN / Tax-Slab Sanity Check:</strong> {result.extracted.taxSlabAnomalyReason}
                    </div>
                  </div>
                </>
              )}

              {/* Split-Screen Live Document Preview */}
              {(lastSample || previewObjectUrl) && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase">
                    <span className="flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-blue-600" />
                      Source Bill Document Preview (Side-by-Side Ground Truth)
                    </span>
                    <span className="font-mono text-slate-500">{lastSample || selectedFile?.name}</span>
                  </div>
                  {lastSample ? (
                    <iframe
                      title="Sample GST Invoice Preview"
                      src={`/api/invoices/sample-html?filename=${encodeURIComponent(lastSample)}`}
                      className="w-full h-80 border border-slate-200 rounded-lg bg-white"
                    />
                  ) : previewObjectUrl && selectedFile?.type.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewObjectUrl}
                      alt="Uploaded supplier bill preview"
                      className="max-h-80 mx-auto rounded-lg border border-slate-200 object-contain"
                    />
                  ) : previewObjectUrl ? (
                    <iframe
                      title="Uploaded PDF/HTML Preview"
                      src={previewObjectUrl}
                      className="w-full h-80 border border-slate-200 rounded-lg bg-white"
                    />
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

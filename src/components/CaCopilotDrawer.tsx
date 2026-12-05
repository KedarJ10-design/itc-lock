"use client";

import { useRef, useState } from "react";
import {
  Bot,
  Mic,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { formatINR } from "@/components/StatusBadges";
import type { CaCopilotResult } from "@/lib/types";

const STARTER_PROMPTS = [
  {
    label: "मराठी (Marathi)",
    text: "माझा किती GST होल्ड आहे आणि कोणता सप्लायर पेंडिंग आहे?",
  },
  {
    label: "हिंदी (Hindi)",
    text: "कौन सा सप्लायर सबसे ज़्यादा रिस्की है और IMS में क्या करें?",
  },
  {
    label: "English",
    text: "How much cash is protected right now and which invoice unlocks next?",
  },
];

export function CaCopilotDrawer() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<(CaCopilotResult & { latencyMs?: number }) | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function askText(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Co-Pilot error");
      setReply(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function startRecording() {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone recording is unavailable in this browser; please type or tap a starter chip.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 100) return;
        setBusy(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, "voice-note.webm");
          if (question.trim()) fd.append("question", question.trim());
          const res = await fetch("/api/copilot", { method: "POST", body: fd });
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || "Voice query failed");
          setReply(json);
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied — you can type or tap a starter chip below.");
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  function speakAnswer() {
    if (!reply || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(reply.answer);
    utter.lang =
      reply.detectedLanguage === "mr"
        ? "mr-IN"
        : reply.detectedLanguage === "hi"
          ? "hi-IN"
          : "en-IN";
    window.speechSynthesis.speak(utter);
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-lg border border-emerald-500/40 cursor-pointer transition-transform hover:scale-105"
      >
        <Bot className="w-4 h-4 text-emerald-400" />
        Ask CA Co-Pilot (Voice / Text)
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] bg-white border border-slate-300 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4 text-emerald-400" />
          <div>
            <div className="text-xs font-bold">ITC-Lock CA Co-Pilot</div>
            <div className="text-[10px] text-slate-400">
              Audio + Text Grounded in Live SQLite Paise Ledger
            </div>
          </div>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="p-1 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          aria-label="Close CA Co-Pilot"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3 max-h-[68vh] overflow-y-auto">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((sp) => (
            <button
              key={sp.label}
              onClick={() => {
                setQuestion(sp.text);
                void askText(sp.text);
              }}
              disabled={busy}
              className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-800 text-slate-700 font-semibold border border-slate-200 cursor-pointer"
            >
              {sp.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-lg p-2.5">
            {error}
          </div>
        )}

        {busy && (
          <div className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg p-3 font-medium">
            Querying SQLite ledger &amp; Gemini 3.5 Flash Lite...
          </div>
        )}

        {reply && !busy && (
          <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                {reply.aiSource || "gemini-3.5-flash-lite"} · {reply.detectedLanguage.toUpperCase()}
                {reply.latencyMs ? ` · ${reply.latencyMs}ms` : ""}
              </span>
              <button
                onClick={speakAnswer}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-blue-700 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" /> Read Aloud
              </button>
            </div>

            <p className="text-sm text-slate-900 leading-relaxed">{reply.answer}</p>

            <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
              <div className="bg-emerald-50 border border-emerald-200 rounded p-1.5">
                <div className="text-[10px] text-emerald-700">Verified ITC</div>
                <div className="font-bold text-emerald-900 tabular-nums">
                  {formatINR(reply.keyFiguresRupees.verifiedItc)}
                </div>
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded p-1.5">
                <div className="text-[10px] text-amber-800">Held in Bank</div>
                <div className="font-bold text-amber-900 tabular-nums">
                  {formatINR(reply.keyFiguresRupees.heldInBuyerBank)}
                </div>
              </div>
              <div className="bg-slate-900 text-white rounded p-1.5">
                <div className="text-[10px] text-slate-300">Net Govt</div>
                <div className="font-bold tabular-nums">
                  {formatINR(reply.keyFiguresRupees.netPayableToGovt)}
                </div>
              </div>
            </div>

            {reply.citedInvoices.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {reply.citedInvoices.map((inv) => (
                  <span
                    key={inv}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700"
                  >
                    {inv}
                  </span>
                ))}
              </div>
            )}

            <div className="text-[11px] text-slate-600 border-t border-slate-200 pt-2">
              <strong>Next Step:</strong> {reply.suggestedAction}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askText(question);
        }}
        className="border-t border-slate-200 p-3 bg-white flex items-center gap-2"
      >
        <button
          type="button"
          onClick={recording ? stopRecording : startRecording}
          disabled={busy}
          className={`p-2 rounded-lg border cursor-pointer shrink-0 ${
            recording
              ? "bg-rose-600 text-white border-rose-700 animate-pulse"
              : "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
          }`}
          title={recording ? "Stop & Send Voice Note" : "Record Marathi / Hindi / English Voice Note"}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask in Marathi, Hindi, or English..."
          className="flex-1 text-xs px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-blue-500"
        />

        <button
          type="submit"
          disabled={busy || !question.trim()}
          className="p-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 cursor-pointer shrink-0"
          aria-label="Send question"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, X } from "lucide-react";

const STEPS = [
  {
    num: 1,
    href: "/",
    title: "Command Center",
    desc: "See ₹86,400 safely held in Buyer A's bank + test +155d Rule 37 alert.",
  },
  {
    num: 2,
    href: "/ingest",
    title: "Bill Extractor",
    desc: "Inspect live bill preview + Gemini extraction + Mod-36 Typo Tamper check.",
  },
  {
    num: 3,
    href: "/reconcile",
    title: "GSTR-2B & IMS",
    desc: "See Tax-Head Swap IMS: REJECT, then load Month 2 (+₹36k Unlock!).",
  },
  {
    num: 4,
    href: "/vendors",
    title: "Notice Studio",
    desc: "Generate 1-click Marathi/Hindi/English Table 9A/9B fix notice.",
  },
];

export function JudgeDemoGuide({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();

  return (
    <div className="bg-slate-900 text-white border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-wider">
            <Compass className="w-3.5 h-3.5" />
            Interactive Judge Walkthrough (4 Steps)
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
            aria-label="Hide Judge Guide"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const active = pathname === s.href;
            return (
              <Link
                key={s.num}
                href={s.href}
                className={`rounded-lg px-3 py-2 border text-xs transition-colors ${
                  active
                    ? "bg-emerald-600/20 border-emerald-400 text-white"
                    : "bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white"
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-extrabold inline-flex items-center justify-center">
                    {s.num}
                  </span>
                  {s.title}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{s.desc}</div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

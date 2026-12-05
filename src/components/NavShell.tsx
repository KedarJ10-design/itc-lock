"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheck,
  LayoutDashboard,
  FileScan,
  GitCompareArrows,
  Building2,
  Download,
  Compass,
} from "lucide-react";
import { CaCopilotDrawer } from "@/components/CaCopilotDrawer";
import { JudgeDemoGuide } from "@/components/JudgeDemoGuide";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: LayoutDashboard },
  { href: "/ingest", label: "Bill Extractor", icon: FileScan },
  { href: "/reconcile", label: "GSTR-2B & IMS", icon: GitCompareArrows },
  { href: "/vendors", label: "Vendors & Notices", icon: Building2 },
];

export function NavShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showGuide, setShowGuide] = useState(true);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-base tracking-tight leading-none flex items-center gap-2">
                  <span>ITC-Lock</span>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Gemini 3.5 Flash
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Pre-Payment GST Retention Engine
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "text-slate-300 hover:text-white hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGuide((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                showGuide
                  ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300"
                  : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Judge Guide</span>
            </button>

            <a
              href="/api/export/bank?mode=release"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-emerald-300 transition-colors"
              title="Download Bank Release CSV for Cleared GST Invoices"
            >
              <Download className="w-3.5 h-3.5" />
              Release CSV
            </a>

            <a
              href="/api/export/tally"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              Tally CSV
            </a>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden border-t border-slate-800 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                  active ? "bg-emerald-600 text-white" : "text-slate-300 bg-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      </header>

      {showGuide && <JudgeDemoGuide onClose={() => setShowGuide(false)} />}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>

      <footer className="border-t border-slate-200 bg-white py-3 px-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Zero RBI Escrow Custody:</strong> Held GST remains safely inside Buyer A&apos;s own bank account until GSTR-2B verification.
        </span>
        <span>DevFest Pune 2026 · Build with Gemini: Pune Metro Edition</span>
      </footer>

      <CaCopilotDrawer />
    </div>
  );
}

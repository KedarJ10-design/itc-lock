import type { ImsAction, InvoiceStatus } from "@/lib/types";
import type { TimerSeverity } from "@/lib/engine/timer180";

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount || 0);
}

const STATUS_META: Record<
  InvoiceStatus,
  { label: string; cls: string }
> = {
  UNVERIFIED: {
    label: "UNVERIFIED",
    cls: "bg-slate-100 text-slate-700 border-slate-300",
  },
  GST_HELD: {
    label: "GST HELD",
    cls: "bg-amber-50 text-amber-800 border-amber-300",
  },
  FIX_REQUESTED: {
    label: "FIX REQUESTED",
    cls: "bg-rose-50 text-rose-800 border-rose-300",
  },
  CLEARED_TO_RELEASE: {
    label: "CLEARED TO RELEASE",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  SETTLED: {
    label: "SETTLED",
    cls: "bg-blue-50 text-blue-800 border-blue-300",
  },
};

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.UNVERIFIED;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${m.cls}`}
    >
      {m.label}
    </span>
  );
}

const IMS_META: Record<ImsAction, { label: string; cls: string }> = {
  ACCEPT: { label: "IMS: ACCEPT", cls: "bg-emerald-600 text-white" },
  REJECT: { label: "IMS: REJECT", cls: "bg-rose-600 text-white" },
  KEEP_PENDING: { label: "IMS: KEEP PENDING", cls: "bg-amber-600 text-white" },
  NONE: { label: "IMS: —", cls: "bg-slate-200 text-slate-600" },
};

export function ImsBadge({ action }: { action: ImsAction }) {
  const m = IMS_META[action] ?? IMS_META.NONE;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold tracking-wide ${m.cls}`}>
      {m.label}
    </span>
  );
}

const TIMER_META: Record<TimerSeverity, { label: string; bar: string; text: string }> = {
  SAFE_GREEN: { label: "SAFE", bar: "bg-emerald-500", text: "text-emerald-700" },
  WARNING_AMBER: { label: "CA ALERT (150d+)", bar: "bg-amber-500", text: "text-amber-700" },
  CRITICAL_RED: { label: "ESCALATE (165d+)", bar: "bg-rose-500", text: "text-rose-700" },
  OVERDUE_REVERSAL_RISK: { label: "RULE 37 RISK (180d+)", bar: "bg-rose-700", text: "text-rose-800" },
};

export function Timer180Bar({
  daysElapsed,
  daysRemaining,
  severity,
  percentUsed,
}: {
  daysElapsed: number;
  daysRemaining: number;
  severity: TimerSeverity;
  percentUsed: number;
}) {
  const m = TIMER_META[severity];
  return (
    <div className="min-w-[140px]">
      <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
        <span className={m.text}>{m.label}</span>
        <span className="text-slate-600 tabular-nums">
          {daysRemaining >= 0 ? `${daysRemaining}d left` : `${Math.abs(daysRemaining)}d over`}
        </span>
      </div>
      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
        <div
          className={`h-full ${m.bar} transition-all`}
          style={{ width: `${Math.max(4, percentUsed)}%` }}
        />
      </div>
      <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">{daysElapsed} / 180 days</div>
    </div>
  );
}

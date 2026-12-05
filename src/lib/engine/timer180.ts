import { isoToUtcMs } from "./normalizer";

export type TimerSeverity =
  | "SAFE_GREEN"
  | "WARNING_AMBER"
  | "CRITICAL_RED"
  | "OVERDUE_REVERSAL_RISK";

export interface Timer180Result {
  daysElapsed: number;
  daysRemaining: number;
  severity: TimerSeverity;
  percentUsed: number;
}

export function compute180DayTimer(
  invoiceDateIso: string,
  referenceDateIso: string = new Date().toISOString().slice(0, 10),
  simulateDayOffset = 0
): Timer180Result {
  const invMs = isoToUtcMs(invoiceDateIso);
  const refMs = isoToUtcMs(referenceDateIso) + simulateDayOffset * 86400000;
  const daysElapsed = Math.max(0, Math.floor((refMs - invMs) / 86400000));
  const daysRemaining = 180 - daysElapsed;
  const percentUsed = Math.min(100, Math.max(0, Math.round((daysElapsed / 180) * 100)));

  let severity: TimerSeverity = "SAFE_GREEN";
  if (daysElapsed >= 180) {
    severity = "OVERDUE_REVERSAL_RISK";
  } else if (daysElapsed >= 165) {
    severity = "CRITICAL_RED";
  } else if (daysElapsed >= 150) {
    severity = "WARNING_AMBER";
  }

  return { daysElapsed, daysRemaining, severity, percentUsed };
}

export function computeVendorScore(params: {
  totalInvoices: number;
  cleanFiledCount: number;
  avgFilingDelayDays: number;
  activeHeldOrFixCount: number;
}): { score: number; grade: "A" | "B" | "C"; label: string } {
  const { totalInvoices, cleanFiledCount, avgFilingDelayDays, activeHeldOrFixCount } = params;
  const cleanRatio = totalInvoices > 0 ? cleanFiledCount / totalInvoices : 1;
  const delayPenalty = Math.min(30, Math.max(0, avgFilingDelayDays) * 1.5);
  const activeHoldPenalty = Math.min(30, Math.max(0, activeHeldOrFixCount) * 15);
  const score = Math.round(
    Math.max(0, Math.min(100, cleanRatio * 70 + (30 - delayPenalty) - activeHoldPenalty))
  );

  if (score >= 85) return { score, grade: "A", label: "Trusted" };
  if (score >= 65) return { score, grade: "B", label: "Watch — Hold Recommended" };
  return { score, grade: "C", label: "High Risk — Mandatory Hold" };
}

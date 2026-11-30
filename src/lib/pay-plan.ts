// Payment schedule that decides when a member's meals stop (Settings → "Stop meals when money isn't paid").
// Pure functions (no database), so the rules are easy to test. Amounts are for the current month:
//   by the due day:    all dues          = this month's rent and bills + any old due (minus any credit)
//   by step 1:         dues + step 1 meal money (e.g. 1,000)
//   by step 2:         dues + step 2 meal money (e.g. 2,000)
//   by the full day:   dues + the member's whole monthly meal target (e.g. 3,000)
// A meal step is never more than the member's own target.

export type PayStage = "due" | "step1" | "step2" | "full";
export const STAGES: PayStage[] = ["due", "step1", "step2", "full"];

export type PayPlan = { dueDay: number; step1Day: number; step1Amount: number; step2Day: number; step2Amount: number; fullDay: number };

export const DEFAULT_PLAN: PayPlan = { dueDay: 7, step1Day: 10, step1Amount: 1000, step2Day: 15, step2Amount: 2000, fullDay: 20 };

export function planOf(mess: {
  pay_due_day?: number | null; pay_step1_day?: number | null; pay_step1_amount?: number | string | null;
  pay_step2_day?: number | null; pay_step2_amount?: number | string | null; pay_full_day?: number | null;
}): PayPlan {
  return {
    dueDay: Number(mess.pay_due_day ?? DEFAULT_PLAN.dueDay),
    step1Day: Number(mess.pay_step1_day ?? DEFAULT_PLAN.step1Day),
    step1Amount: Number(mess.pay_step1_amount ?? DEFAULT_PLAN.step1Amount),
    step2Day: Number(mess.pay_step2_day ?? DEFAULT_PLAN.step2Day),
    step2Amount: Number(mess.pay_step2_amount ?? DEFAULT_PLAN.step2Amount),
    fullDay: Number(mess.pay_full_day ?? DEFAULT_PLAN.fullDay),
  };
}

export const dayOf = (plan: PayPlan, stage: PayStage) =>
  ({ due: plan.dueDay, step1: plan.step1Day, step2: plan.step2Day, full: plan.fullDay })[stage];

/** Is the schedule valid? Days in order, all within 1–28 (so every month has them), amounts not negative. */
export function validPlan(p: PayPlan) {
  const ints = [p.dueDay, p.step1Day, p.step2Day, p.fullDay].every((d) => Number.isInteger(d));
  return ints && p.dueDay >= 1 && p.dueDay < p.step1Day && p.step1Day < p.step2Day && p.step2Day < p.fullDay && p.fullDay <= 28
    && p.step1Amount >= 0 && p.step2Amount >= 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** What a member must have paid this month by a stage's deadline. */
export function requiredBy(stage: PayStage, plan: PayPlan, row: { fixed_share: number; carry_in: number }, target: number | null) {
  const dues = Number(row.fixed_share) - Number(row.carry_in); // carry_in: + credit from before, − old due
  const t = target ?? 0;
  const meal = stage === "due" ? 0 : stage === "step1" ? Math.min(plan.step1Amount, t) : stage === "step2" ? Math.min(plan.step2Amount, t) : t;
  return Math.max(0, r2(dues + meal));
}

/** The last deadline that has fully passed on this day of the month (null in the first days). */
export function lastPassed(plan: PayPlan, dayOfMonth: number): PayStage | null {
  return [...STAGES].reverse().find((s) => dayOfMonth > dayOf(plan, s)) ?? null;
}

/** The deadline that is today, if any (the day people get "pay today or meals stop tomorrow"). */
export function dueToday(plan: PayPlan, dayOfMonth: number): PayStage | null {
  return STAGES.find((s) => dayOf(plan, s) === dayOfMonth) ?? null;
}

/** The next deadline from today on (today included), or null after the last one. */
export function nextDeadline(plan: PayPlan, dayOfMonth: number): PayStage | null {
  return STAGES.find((s) => dayOf(plan, s) >= dayOfMonth) ?? null;
}

/** How much is still missing for a stage (0 when paid enough). */
export function shortBy(stage: PayStage, plan: PayPlan, row: { fixed_share: number; carry_in: number; deposits: number }, target: number | null) {
  return Math.max(0, r2(requiredBy(stage, plan, row, target) - Number(row.deposits)));
}

/** When meals are stopped, what brings them back: the last passed deadline, or (before the first one) the due day. */
export function stageForResume(plan: PayPlan, dayOfMonth: number): PayStage {
  return lastPassed(plan, dayOfMonth) ?? "due";
}

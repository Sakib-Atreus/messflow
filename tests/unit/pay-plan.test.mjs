// The payment schedule rules (when meals stop). Run: pnpm test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PLAN as P, dueToday, lastPassed, nextDeadline, requiredBy, shortBy, stageForResume, validPlan } from "../../src/lib/pay-plan.ts";

// Karim: rent & bills 1,500 this month, no old due, meal target 3,000
const karim = { fixed_share: 1500, carry_in: 0, deposits: 0 };

test("deadlines by day of month (7 / 10 / 15 / 20)", () => {
  assert.equal(lastPassed(P, 1), null);
  assert.equal(lastPassed(P, 7), null, "the 7th itself is still allowed");
  assert.equal(lastPassed(P, 8), "due");
  assert.equal(lastPassed(P, 11), "step1");
  assert.equal(lastPassed(P, 16), "step2");
  assert.equal(lastPassed(P, 21), "full");
  assert.equal(lastPassed(P, 31), "full");
  assert.equal(dueToday(P, 10), "step1");
  assert.equal(dueToday(P, 11), null);
  assert.equal(nextDeadline(P, 8), "step1");
  assert.equal(nextDeadline(P, 21), null);
  assert.equal(stageForResume(P, 3), "due");
});

test("what must be paid by each deadline", () => {
  assert.equal(requiredBy("due", P, karim, 3000), 1500);
  assert.equal(requiredBy("step1", P, karim, 3000), 2500);
  assert.equal(requiredBy("step2", P, karim, 3000), 3500);
  assert.equal(requiredBy("full", P, karim, 3000), 4500);
});

test("old dues add, credit from last month subtracts", () => {
  assert.equal(requiredBy("due", P, { fixed_share: 1500, carry_in: -700 }, 3000), 2200);
  assert.equal(requiredBy("step1", P, { fixed_share: 1500, carry_in: 400 }, 3000), 2100);
  assert.equal(requiredBy("due", P, { fixed_share: 1000, carry_in: 5000 }, 3000), 0, "never below zero");
});

test("a meal step is never more than the member's own target", () => {
  assert.equal(requiredBy("step2", P, karim, 1500), 3000, "1,500 target: step 2 asks 1,500, not 2,000");
  assert.equal(requiredBy("step1", P, karim, null), 1500, "no target: only dues");
});

test("short amounts", () => {
  assert.equal(shortBy("step1", P, { ...karim, deposits: 2000 }, 3000), 500);
  assert.equal(shortBy("step1", P, { ...karim, deposits: 2500 }, 3000), 0);
  assert.equal(shortBy("due", P, { ...karim, deposits: 1500 }, 3000), 0, "bills paid → fine until the 10th");
});

test("custom schedule per mess", () => {
  const plan = { dueDay: 5, step1Day: 8, step1Amount: 1500, step2Day: 12, step2Amount: 2500, fullDay: 18 };
  assert.ok(validPlan(plan));
  assert.equal(lastPassed(plan, 9), "step1");
  assert.equal(requiredBy("step2", plan, karim, 3500), 4000);
  assert.ok(!validPlan({ ...plan, step1Day: 5 }), "days must be in order");
  assert.ok(!validPlan({ ...plan, fullDay: 30 }), "full day at most 28");
  assert.ok(!validPlan({ ...plan, step1Amount: -1 }));
});

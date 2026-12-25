import { describe, expect, it } from "vitest";
import { computeBalances, suggestPayments, type Transfer } from "@/lib/balances";
import { newId } from "@/lib/id";
import { computeSplits, type SplitInput, type SplitType } from "@/lib/split";

const even = (...ids: string[]): SplitInput[] => ids.map((memberId) => ({ memberId, value: 1 }));
const owed = (r: ReturnType<typeof computeSplits>) => {
  if (!r.ok) throw new Error(r.reason);
  return r.splits.map((s) => s.owed);
};

describe("computeSplits", () => {
  it("hands out leftover cents without losing any", () => {
    expect(owed(computeSplits(1000, "equal", even("a", "b", "c"), "x")).sort()).toEqual([333, 333, 334]);
  });

  it("gives the same answer whatever order people are listed in", () => {
    const find = (ids: string[]) => {
      const r = computeSplits(1000, "equal", even(...ids), "x");
      return r.ok && r.splits.find((s) => s.owed === 334)?.memberId;
    };
    expect(find(["a", "b", "c"])).toBe(find(["c", "a", "b"]));
  });

  it("spreads the extra cent fairly across expenses", () => {
    const hits: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 3000; i++) {
      const r = computeSplits(1000, "equal", even("a", "b", "c"), newId());
      if (r.ok) hits[r.splits.find((s) => s.owed === 334)!.memberId]++;
    }
    for (const n of Object.values(hits)) expect(n).toBeGreaterThan(850);
  });

  it("weights shares and drops people with none", () => {
    const r = computeSplits(9000, "shares", [
      { memberId: "couple", value: 200 }, { memberId: "solo", value: 100 }, { memberId: "out", value: 0 },
    ], "x");
    expect(r.ok && r.splits.map((s) => [s.memberId, s.owed])).toEqual([["couple", 6000], ["solo", 3000]]);
  });

  it("requires exact amounts and percentages to add up", () => {
    const two = (a: number, b: number) => [{ memberId: "a", value: a }, { memberId: "b", value: b }];
    expect(computeSplits(1000, "exact", two(600, 300), "x")).toEqual({ ok: false, reason: "mismatch", left: 100 });
    expect(computeSplits(1000, "exact", two(600, 500), "x")).toEqual({ ok: false, reason: "mismatch", left: -100 });
    expect(computeSplits(1000, "percent", two(5000, 4900), "x")).toEqual({ ok: false, reason: "mismatch", left: 100 });
    expect(owed(computeSplits(1000, "percent", two(7500, 2500), "x"))).toEqual([750, 250]);
    expect(computeSplits(1000, "equal", [], "x")).toEqual({ ok: false, reason: "nobody" });
  });

  it("stays exact at the largest amounts", () => {
    const inputs = [{ memberId: "a", value: 99999999 }, { memberId: "b", value: 1 }, { memberId: "c", value: 33333333 }];
    expect(owed(computeSplits(100_000_000_000, "shares", inputs, "x")).reduce((a, b) => a + b)).toBe(100_000_000_000);
  });
});

describe("settling", () => {
  it("matches the example in the plan", () => {
    const all = ["asha", "ben", "chloe", "dan"];
    const expense = (paidBy: string, amount: number, ids: string[]) => ({
      amount, paidBy, splits: ids.map((memberId) => ({ memberId, owed: amount / ids.length })),
    });
    const balances = computeBalances(all, [
      expense("asha", 480, all), expense("ben", 96, all), expense("chloe", 150, ["asha", "ben", "chloe"]),
    ], []);
    expect(Object.fromEntries(balances)).toEqual({ asha: 286, ben: -98, chloe: -44, dan: -144 });
    expect(suggestPayments(balances)).toEqual([
      { from: "dan", to: "asha", amount: 144 },
      { from: "ben", to: "asha", amount: 98 },
      { from: "chloe", to: "asha", amount: 44 },
    ]);
  });

  it("pairs exact matches first", () => {
    // Largest-first alone would need three payments here.
    const b = new Map([["a", 60], ["b", 50], ["c", -50], ["d", -60]]);
    expect(suggestPayments(b)).toHaveLength(2);
    expect(suggestPayments(new Map([["a", 0]]))).toEqual([]);
  });

  it("keeps 2,000 random trips at zero and clears them", () => {
    let seed = 42;
    const rand = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return Math.floor((seed / 0x80000000) * n);
    };
    const types: SplitType[] = ["equal", "exact", "shares", "percent"];

    for (let trip = 0; trip < 2000; trip++) {
      const ids = Array.from({ length: 2 + rand(9) }, (_, i) => `m${i}`);
      const expenses = Array.from({ length: 1 + rand(12) }, (_, e) => {
        const amount = 1 + rand(500000);
        const type = types[rand(4)];
        let inputs = ids.map((memberId) => ({ memberId, value: type === "equal" ? rand(2) : rand(400) }));
        if (type === "exact" || type === "percent") {
          // Random cut points give parts that add up to the total.
          const whole = type === "exact" ? amount : 10000;
          const cuts = [0, ...ids.slice(1).map(() => rand(whole + 1)), whole].sort((a, b) => a - b);
          inputs = ids.map((memberId, i) => ({ memberId, value: cuts[i + 1] - cuts[i] }));
        }
        if (inputs.every((i) => i.value === 0)) inputs[0].value = 1;
        const r = computeSplits(amount, type, inputs, `t${trip}e${e}`);
        if (!r.ok) throw new Error(`${type} ${r.reason}`);
        expect(r.splits.reduce((s, x) => s + x.owed, 0)).toBe(amount);
        expect(r.splits.every((x) => Number.isInteger(x.owed) && x.owed >= 0)).toBe(true);
        return { amount, paidBy: ids[rand(ids.length)], splits: r.splits };
      });
      const payments: Transfer[] = rand(2) ? [{ from: ids[0], to: ids[1], amount: 1 + rand(9999) }] : [];

      const balances = computeBalances(ids, expenses, payments);
      expect([...balances.values()].reduce((a, b) => a + b, 0)).toBe(0);
      const plan = suggestPayments(balances);
      expect(plan.length).toBeLessThan(ids.length);
      expect(plan.every((p) => p.amount > 0 && p.from !== p.to)).toBe(true);
      const after = computeBalances(ids, expenses, [...payments, ...plan]);
      expect([...after.values()].every((v) => v === 0)).toBe(true);
    }
  });
});

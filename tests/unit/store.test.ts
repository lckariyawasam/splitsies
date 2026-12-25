import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { suggestPayments } from "@/lib/balances";
import { newId } from "@/lib/id";
import * as store from "@/lib/store";
import type { ExpenseInput } from "@/lib/validation";

let dir: string;
let client: Client;
let db: store.Db;
let asha: store.Actor;
let ben: store.Actor;
let chloe: store.Actor;

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "splitsies-"));
  client = createClient({ url: `file:${dir}/test.db` });
  db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  asha = await store.createTrip(db, { name: " Lisbon ", currency: "EUR", yourName: "Asha", others: ["Ben", "Chloe"] });
  const { members } = await load();
  const as = (name: string) => ({ token: asha.token, memberId: members.find((m) => m.name === name)!.id });
  ben = as("Ben");
  chloe = as("Chloe");
});
afterEach(() => {
  client.close();
  rmSync(dir, { recursive: true });
});

async function load(token = asha.token) {
  const trip = await store.loadTrip(db, token);
  if (!trip) throw new Error("no trip");
  return trip;
}
const history = async () => store.loadHistory(db, (await load()).trip.id);
const balancesNow = async () => {
  const { balances, members } = await load();
  return Object.fromEntries(members.map((m) => [m.name, balances.get(m.id)]));
};
const dinner = (over: Partial<ExpenseInput> = {}): ExpenseInput => ({
  id: newId(), title: "Dinner", amount: 9000, paidBy: asha.memberId, spentOn: "2026-12-24", splitType: "equal",
  splits: [asha, ben, chloe].map((a) => ({ memberId: a.memberId, value: 1 })), ...over,
});

describe("trips and people", () => {
  it("creates a trip with trimmed names and rejects bad links", async () => {
    expect((await load()).trip.name).toBe("Lisbon");
    expect(await store.loadTrip(db, newId())).toBeNull();
    expect(await store.loadTrip(db, "' OR 1=1 --")).toBeNull();
  });

  it("refuses duplicate names, ignoring case", async () => {
    await expect(store.joinAsNew(db, asha.token, "  bEN ")).rejects.toThrow("already in this trip");
    await expect(store.createTrip(db, { name: "x", currency: "EUR", yourName: "A", others: ["a"] })).rejects.toThrow("same name");
  });

  it("only removes people who are settled, and brings them back under the same record", async () => {
    await store.saveExpense(db, asha, dinner(), null);
    await expect(store.removeMember(db, asha, ben.memberId)).rejects.toThrow("still has a balance");
    const dan = await store.joinAsNew(db, asha.token, "Dan");
    await store.removeMember(db, asha, dan.memberId);
    await expect(store.addMember(db, dan, "Eve")).rejects.toThrow("Pick your name");
    await expect(store.joinAsExisting(db, asha.token, dan.memberId)).rejects.toThrow("no longer in this trip");
    await expect(store.saveExpense(db, asha, dinner({ paidBy: dan.memberId }), null)).rejects.toThrow("no longer in this trip");
    expect((await store.joinAsNew(db, asha.token, "dan")).memberId).toBe(dan.memberId);
  });

  it("undoes a removal unless the name is taken again", async () => {
    await store.removeMember(db, asha, ben.memberId);
    const removal = (await history())[0];
    expect(removal.undoable).toBe(true);
    await store.undo(db, asha, removal.id);
    expect((await load()).members.every((m) => m.removedAt === null)).toBe(true);
  });

  it("replaces the link and kills the old one", async () => {
    const token = await store.replaceLink(db, asha);
    expect(await store.loadTrip(db, asha.token)).toBeNull();
    await expect(store.saveExpense(db, asha, dinner(), null)).rejects.toThrow("no longer works");
    expect((await load(token)).trip.name).toBe("Lisbon");
    expect(await store.findSavedTrips(db, [asha, { ...asha, token }])).toHaveLength(1);
  });

  it("locks the currency once an expense exists, even a deleted one", async () => {
    await store.changeCurrency(db, asha, "JPY");
    expect((await load()).trip.currency).toBe("JPY");
    const e = dinner();
    await store.saveExpense(db, asha, e, null);
    await store.deleteExpense(db, asha, e.id, 1);
    await expect(store.changeCurrency(db, asha, "EUR")).rejects.toThrow("can't change");
  });

  it("keeps trips apart", async () => {
    const other = await store.createTrip(db, { name: "Other", currency: "USD", yourName: "Zed", others: [] });
    const e = dinner();
    await store.saveExpense(db, asha, e, null);
    await expect(store.deleteExpense(db, other, e.id, 1)).rejects.toThrow("isn't in this trip");
    await expect(store.saveExpense(db, { ...asha, token: other.token }, dinner(), null)).rejects.toThrow("Pick your name");
    await expect(store.saveExpense(db, asha, dinner({ paidBy: other.memberId }), null)).rejects.toThrow("isn't in the trip");
    const entry = (await history())[0];
    await expect(store.undo(db, other, entry.id)).rejects.toThrow("can't be undone");
  });
});

describe("expenses", () => {
  it("adds, edits and deletes", async () => {
    const e = dinner();
    await store.saveExpense(db, asha, e, null);
    expect(await balancesNow()).toEqual({ Asha: 6000, Ben: -3000, Chloe: -3000 });
    await store.saveExpense(db, ben, { ...e, amount: 3000 }, 1);
    expect(await balancesNow()).toEqual({ Asha: 2000, Ben: -1000, Chloe: -1000 });
    await store.deleteExpense(db, ben, e.id, 2);
    expect(await balancesNow()).toEqual({ Asha: 0, Ben: 0, Chloe: 0 });
  });

  it("adds a retried or double-tapped expense once", async () => {
    const e = dinner();
    await Promise.all([1, 2, 3].map(() => store.saveExpense(db, asha, e, null)));
    expect((await load()).expenses).toHaveLength(1);
    expect((await history()).filter((h) => h.recordId === e.id)).toHaveLength(1);
    // The reply was lost, and they fixed the amount before trying again.
    await store.saveExpense(db, asha, { ...e, amount: 6000 }, null);
    expect((await load()).expenses.map((x) => x.amount)).toEqual([6000]);
  });

  it("won't overwrite someone else's newer edit", async () => {
    const e = dinner();
    await store.saveExpense(db, asha, e, null);
    await store.saveExpense(db, ben, { ...e, title: "Lunch" }, 1);
    await expect(store.saveExpense(db, chloe, { ...e, title: "Brunch" }, 1)).rejects.toThrow("Someone else changed");
    await expect(store.deleteExpense(db, chloe, e.id, 1)).rejects.toThrow("Someone else changed");
    expect((await load()).expenses[0].title).toBe("Lunch");
  });

  it("rejects bad input", async () => {
    const bad = async (over: Partial<ExpenseInput>, message: string | RegExp) =>
      expect((async () => store.saveExpense(db, asha, dinner(over), null))()).rejects.toThrow(message);
    await bad({ title: "   " }, "Enter a title");
    await bad({ amount: 0 }, "above zero");
    await bad({ amount: 10.5 }, "valid amount");
    await bad({ spentOn: "2026-02-30" }, "Pick a date");
    await bad({ splits: [] }, "at least one person");
    await bad({ splitType: "exact" }, "doesn't add up");
    await bad({ splits: [asha, asha].map((a) => ({ memberId: a.memberId, value: 1 })) }, "listed twice");
    expect((await load()).expenses).toHaveLength(0);
  });
});

describe("settling up", () => {
  const pay = (from: store.Actor, amount: number, id = newId()) =>
    store.recordPayment(db, asha, { id, from: from.memberId, to: asha.memberId, amount });

  it("clears balances through the suggested payments", async () => {
    await store.saveExpense(db, asha, dinner({ amount: 10001 }), null);
    for (const p of suggestPayments((await load()).balances)) await store.recordPayment(db, ben, { id: newId(), ...p });
    expect(await balancesNow()).toEqual({ Asha: 0, Ben: 0, Chloe: 0 });
  });

  it("takes part payments, ignores retries, and refuses paying twice", async () => {
    await store.saveExpense(db, asha, dinner(), null);
    const id = newId();
    await pay(ben, 1000, id);
    await pay(ben, 1000, id);
    expect((await balancesNow()).Ben).toBe(-2000);
    await expect(pay(ben, 3000)).rejects.toThrow("more than is owed");
    const both = await Promise.allSettled([pay(ben, 2000), pay(ben, 2000)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await balancesNow()).Ben).toBe(0);
  });

  it("deletes and restores a payment", async () => {
    await store.saveExpense(db, asha, dinner(), null);
    const id = newId();
    await pay(ben, 3000, id);
    await store.deletePayment(db, asha, id);
    expect((await balancesNow()).Ben).toBe(-3000);
    await store.undo(db, asha, (await history())[0].id);
    expect((await balancesNow()).Ben).toBe(0);
  });
});

describe("undo", () => {
  it("restores the earlier balances after every kind of change, and undo can be undone", async () => {
    const e = dinner({ amount: 10000 });
    const steps = [
      () => store.saveExpense(db, asha, e, null),
      async () => store.saveExpense(db, ben, { ...e, amount: 4000, splitType: "shares", splits: [{ memberId: ben.memberId, value: 150 }, { memberId: chloe.memberId, value: 100 }] }, (await load()).expenses[0].version),
      () => store.recordPayment(db, asha, { id: newId(), from: ben.memberId, to: asha.memberId, amount: 500 }),
      async () => store.deleteExpense(db, chloe, e.id, (await load()).expenses[0].version),
    ];
    for (const step of steps) {
      const before = await load();
      await step();
      const after = await load();
      await store.undo(db, chloe, (await history())[0].id);
      expect((await load()).balances).toEqual(before.balances);
      expect((await load()).expenses.map((x) => x.splits)).toEqual(before.expenses.map((x) => x.splits));
      await store.undo(db, chloe, (await history())[0].id);
      expect((await load()).balances).toEqual(after.balances);
    }
  });

  it("only undoes the latest change to a record", async () => {
    const e = dinner();
    await store.saveExpense(db, asha, e, null);
    await store.saveExpense(db, asha, { ...e, amount: 3000 }, 1);
    const [edit, add] = await history();
    expect([edit.undoable, add.undoable]).toEqual([true, false]);
    await expect(store.undo(db, asha, add.id)).rejects.toThrow("Undo the newer change first");
    const twice = await Promise.allSettled([store.undo(db, asha, edit.id), store.undo(db, ben, edit.id)]);
    expect(twice.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

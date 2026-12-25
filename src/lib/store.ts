import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { z } from "zod";
import * as schema from "@/db/schema";
import {
  canUndo,
  type ActivityAction,
  type ExpenseSnapshot,
  type MemberSnapshot,
  type PaymentSnapshot,
  type Snapshot,
} from "./activity";
import { computeBalances } from "./balances";
import { newId } from "./id";
import type { Currency } from "./money";
import { computeSplits, type Split } from "./split";
import {
  currencySchema,
  expenseSchema,
  idSchema,
  MAX_MEMBERS,
  nameSchema,
  newTripSchema,
  paymentSchema,
  type ExpenseInput,
  type NewTrip,
  type PaymentInput,
} from "./validation";

const { trips, members, expenses, expenseSplits, payments, activity } = schema;

export type Db = LibSQLDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Trip = typeof trips.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Expense = typeof expenses.$inferSelect & ExpenseSnapshot;
export type Payment = typeof payments.$inferSelect;

/** Who is asking: the token from the trip's link, and the name picked on this device. */
export type Actor = { token: string; memberId: string };

/** A problem to explain to the person. The message is shown as is. */
export class UserError extends Error {}

const CHANGED = "Someone else changed this while you had it open. Load the latest version to see it.";

// ---------------------------------------------------------------- reading

export async function findTrip(db: Db | Tx, token: string): Promise<Trip | null> {
  if (!idSchema.safeParse(token).success) return null;
  return (await db.query.trips.findFirst({ where: eq(trips.linkToken, token) })) ?? null;
}

function ledgerQueries(db: Db | Tx, tripId: string) {
  const liveExpense = and(eq(expenses.tripId, tripId), isNull(expenses.deletedAt));
  return [
    db.select().from(members).where(eq(members.tripId, tripId)),
    db.select().from(expenses).where(liveExpense).orderBy(desc(expenses.spentOn), desc(expenses.createdAt)),
    db
      .select({
        expenseId: expenseSplits.expenseId,
        memberId: expenseSplits.memberId,
        value: expenseSplits.inputValue,
        owed: expenseSplits.owedAmount,
      })
      .from(expenseSplits)
      .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
      .where(liveExpense),
    db
      .select()
      .from(payments)
      .where(and(eq(payments.tripId, tripId), isNull(payments.deletedAt)))
      .orderBy(desc(payments.paidAt)),
  ] as const;
}

/** For use inside a transaction, which runs one query at a time. */
async function loadLedger(tx: Tx, tripId: string) {
  const [people, expenseRows, splitRows, paymentRows] = ledgerQueries(tx, tripId);
  return buildLedger(await people, await expenseRows, await splitRows, await paymentRows);
}

function buildLedger(
  people: Member[],
  expenseRows: (typeof expenses.$inferSelect)[],
  splitRows: (Split & { expenseId: string })[],
  paymentRows: Payment[],
) {
  const splitsOf = new Map<string, ExpenseSnapshot["splits"]>();
  for (const { expenseId, ...split } of splitRows) {
    const list = splitsOf.get(expenseId) ?? [];
    list.push(split);
    splitsOf.set(expenseId, list);
  }
  const fullExpenses: Expense[] = expenseRows.map((e) => ({ ...e, splits: splitsOf.get(e.id) ?? [] }));

  people.sort((a, b) => a.name.localeCompare(b.name, "en") || (a.id < b.id ? -1 : 1));
  const balances = computeBalances(
    people.map((m) => m.id),
    fullExpenses,
    paymentRows.map((p) => ({ from: p.fromMember, to: p.toMember, amount: p.amount })),
  );
  return { members: people, expenses: fullExpenses, payments: paymentRows, balances };
}

/** Everything the trip's pages show. The batch is one request and one consistent snapshot. */
export async function loadTrip(db: Db, token: string) {
  const trip = await findTrip(db, token);
  if (!trip) return null;
  return { trip, ...buildLedger(...(await db.batch(ledgerQueries(db, trip.id)))) };
}

export async function loadHistory(db: Db, tripId: string, limit = 200) {
  const rows = await db
    .select()
    .from(activity)
    .where(eq(activity.tripId, tripId))
    .orderBy(desc(activity.id))
    .limit(limit);
  // Only the latest change to a record can be undone. Undoing an older one
  // would silently throw away whatever happened after it.
  const seen = new Set<string>();
  return rows.map((row) => {
    const isLatest = !seen.has(row.recordId);
    seen.add(row.recordId);
    return { ...row, undoable: isLatest && canUndo(row.action) };
  });
}

/** The trips behind this device's saved links. Dead links and removed people drop out. */
export async function findSavedTrips(db: Db, saved: Actor[]) {
  if (saved.length === 0) return [];
  const rows = await db
    .select({ token: trips.linkToken, name: trips.name, memberId: members.id, memberName: members.name })
    .from(trips)
    .innerJoin(members, eq(members.tripId, trips.id))
    .where(and(inArray(members.id, saved.map((s) => s.memberId)), isNull(members.removedAt)));
  return saved.flatMap((s) => rows.find((r) => r.token === s.token && r.memberId === s.memberId) ?? []);
}

// ---------------------------------------------------------------- writing

function parse<T extends z.ZodType>(type: T, input: unknown): z.output<T> {
  const result = type.safeParse(input);
  if (!result.success) throw new UserError(result.error.issues[0].message);
  return result.data;
}

/** Write transactions queue in SQLite. If the wait times out, try again a few times. */
async function write<T>(db: Db, run: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.transaction(run);
    } catch (error) {
      if (attempt >= 6 || !isBusy(error)) throw error;
      await new Promise((r) => setTimeout(r, attempt * 40 * (0.5 + Math.random())));
    }
  }
}

function isBusy(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (/SQLITE_BUSY|database is locked/.test(`${"code" in e ? e.code : ""} ${e.message}`)) return true;
  }
  return false;
}

type Change = { tx: Tx; trip: Trip; log: (entry: LogEntry) => Promise<void> };
type LogEntry = { action: ActivityAction; recordId: string; before?: Snapshot | null; after?: Snapshot | null };

/** Checks the link and the person, then runs the change and its history entry together. */
function change<T>(db: Db, actor: Actor, run: (c: Change) => Promise<T>): Promise<T> {
  return write(db, async (tx) => {
    const trip = await findTrip(tx, actor.token);
    if (!trip) throw new UserError("This trip link no longer works. Ask your friends for the new one.");
    const me = await tx.query.members.findFirst({
      where: and(eq(members.id, actor.memberId), eq(members.tripId, trip.id), isNull(members.removedAt)),
    });
    if (!me) throw new UserError("Pick your name in this trip first.");
    return run({ tx, trip, log: (entry) => log(tx, trip.id, me.id, entry) });
  });
}

async function log(tx: Tx, tripId: string, memberId: string, entry: LogEntry) {
  await tx.insert(activity).values({
    tripId,
    memberId,
    action: entry.action,
    recordId: entry.recordId,
    before: entry.before ?? null,
    after: entry.after ?? null,
    createdAt: Date.now(),
  });
}

// Trips

export async function createTrip(db: Db, input: NewTrip): Promise<Actor> {
  const { name, currency, yourName, others } = parse(newTripSchema, input);
  const names = [yourName, ...others];
  if (new Set(names.map(nameKey)).size !== names.length) {
    throw new UserError("Two people have the same name. Add an initial to tell them apart.");
  }
  const trip = { id: newId(), linkToken: newId(), name, currency, createdAt: Date.now() };
  const people = names.map((n) => ({ id: newId(), tripId: trip.id, name: n }));
  await write(db, async (tx) => {
    await tx.insert(trips).values(trip);
    await tx.insert(members).values(people);
    await log(tx, trip.id, people[0].id, { action: "trip_created", recordId: trip.id });
  });
  return { token: trip.linkToken, memberId: people[0].id };
}

/** The old link stops working at once, for everyone. */
export function replaceLink(db: Db, actor: Actor): Promise<string> {
  return change(db, actor, async ({ tx, trip, log }) => {
    const linkToken = newId();
    await tx.update(trips).set({ linkToken }).where(eq(trips.id, trip.id));
    await log({ action: "link_replaced", recordId: trip.id });
    return linkToken;
  });
}

/** True once any expense was ever added. A deleted one counts, since undo can bring it back. */
export async function isCurrencyLocked(db: Db | Tx, tripId: string): Promise<boolean> {
  const any = await db.select({ id: expenses.id }).from(expenses).where(eq(expenses.tripId, tripId)).limit(1);
  return any.length > 0;
}

export function changeCurrency(db: Db, actor: Actor, input: string): Promise<void> {
  const currency: Currency = parse(currencySchema, input);
  return change(db, actor, async ({ tx, trip, log }) => {
    if (currency === trip.currency) return;
    if (await isCurrencyLocked(tx, trip.id)) {
      throw new UserError("The currency can't change once the trip has an expense.");
    }
    await tx.update(trips).set({ currency }).where(eq(trips.id, trip.id));
    await log({
      action: "currency_changed",
      recordId: trip.id,
      before: { currency: trip.currency },
      after: { currency },
    });
  });
}

// People

const nameKey = (name: string) => name.toLocaleLowerCase("en");

/** Adds a person, or brings them back if someone with that name was removed. */
async function insertMember(tx: Tx, tripId: string, name: string, actorId?: string): Promise<string> {
  const people = await tx.select().from(members).where(eq(members.tripId, tripId));
  const same = people.filter((m) => nameKey(m.name) === nameKey(name));
  if (same.some((m) => m.removedAt === null)) {
    throw new UserError(`${name} is already in this trip.`);
  }
  if (same.length > 0) {
    const { id } = same[0];
    await tx.update(members).set({ removedAt: null }).where(eq(members.id, id));
    await log(tx, tripId, actorId ?? id, { action: "member_restored", recordId: id, after: { name: same[0].name } });
    return id;
  }
  if (people.length >= MAX_MEMBERS) throw new UserError(`A trip can have up to ${MAX_MEMBERS} people.`);
  const id = newId();
  await tx.insert(members).values({ id, tripId, name });
  await log(tx, tripId, actorId ?? id, { action: "member_added", recordId: id, after: { name } });
  return id;
}

/** Someone with the link adds themselves. */
export async function joinAsNew(db: Db, token: string, input: string): Promise<Actor> {
  const name = parse(nameSchema, input);
  return write(db, async (tx) => {
    const trip = await findTrip(tx, token);
    if (!trip) throw new UserError("This trip link no longer works. Ask your friends for the new one.");
    return { token, memberId: await insertMember(tx, trip.id, name) };
  });
}

/** Someone with the link says which existing person they are. Runs on trust, by design. */
export async function joinAsExisting(db: Db, token: string, memberId: string): Promise<Actor> {
  const trip = await findTrip(db, token);
  const member =
    trip &&
    (await db.query.members.findFirst({
      where: and(eq(members.id, memberId), eq(members.tripId, trip.id), isNull(members.removedAt)),
    }));
  if (!member) throw new UserError("That person is no longer in this trip. Pick another name.");
  return { token, memberId };
}

export function addMember(db: Db, actor: Actor, input: string): Promise<string> {
  const name = parse(nameSchema, input);
  return change(db, actor, ({ tx, trip }) => insertMember(tx, trip.id, name, actor.memberId));
}

export function removeMember(db: Db, actor: Actor, memberId: string): Promise<void> {
  return change(db, actor, async ({ tx, trip, log }) => {
    const { members: people, balances } = await loadLedger(tx, trip.id);
    const active = people.filter((m) => m.removedAt === null);
    const member = active.find((m) => m.id === memberId);
    if (!member) return; // Already gone, which is what was asked for.
    if (balances.get(memberId) !== 0) {
      throw new UserError(`${member.name} still has a balance. Settle up first.`);
    }
    if (active.length === 1) throw new UserError("A trip needs at least one person.");
    await setMember(tx, trip.id, memberId, null);
    await log({ action: "member_removed", recordId: memberId, before: { name: member.name } });
  });
}

async function setMember(tx: Tx, tripId: string, id: string, to: MemberSnapshot | null) {
  if (to) {
    const people = await tx.select().from(members).where(and(eq(members.tripId, tripId), isNull(members.removedAt)));
    if (people.some((m) => m.id !== id && nameKey(m.name) === nameKey(to.name))) {
      throw new UserError(`Someone else is now called ${to.name}.`);
    }
  }
  await tx.update(members).set({ removedAt: to ? null : Date.now() }).where(eq(members.id, id));
}

// Expenses

async function getExpense(tx: Tx, tripId: string, id: string): Promise<Expense | null> {
  const row = await tx.query.expenses.findFirst({ where: eq(expenses.id, id) });
  if (!row) return null;
  if (row.tripId !== tripId) throw new UserError("That expense isn't in this trip.");
  const splits = await tx.select().from(expenseSplits).where(eq(expenseSplits.expenseId, id));
  return {
    ...row,
    splits: splits.map((s) => ({ memberId: s.memberId, value: s.inputValue, owed: s.owedAmount })),
  };
}

function snapshotOf({ title, amount, paidBy, splitType, spentOn, splits }: ExpenseSnapshot): ExpenseSnapshot {
  // Sorted so two snapshots of the same expense compare equal.
  const sorted = splits
    .map(({ memberId, value, owed }) => ({ memberId, value, owed }))
    .sort((a, b) => (a.memberId < b.memberId ? -1 : 1));
  return { title, amount, paidBy, splitType, spentOn, splits: sorted };
}

const same = (a: Snapshot, b: Snapshot) => JSON.stringify(a) === JSON.stringify(b);

/** Makes the expense match the snapshot, creating it if needed. Null deletes it. */
async function setExpense(tx: Tx, tripId: string, id: string, current: Expense | null, to: ExpenseSnapshot | null) {
  if (!to) {
    if (current) {
      await tx
        .update(expenses)
        .set({ deletedAt: Date.now(), version: current.version + 1 })
        .where(eq(expenses.id, id));
    }
    return;
  }
  const { splits, ...fields } = to;
  if (current) {
    await tx
      .update(expenses)
      .set({ ...fields, deletedAt: null, version: current.version + 1 })
      .where(eq(expenses.id, id));
    await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, id));
  } else {
    await tx.insert(expenses).values({ id, tripId, ...fields, createdAt: Date.now() });
  }
  await tx.insert(expenseSplits).values(
    splits.map((s) => ({ expenseId: id, memberId: s.memberId, inputValue: s.value, owedAmount: s.owed })),
  );
}

/** Adds an expense when baseVersion is null, otherwise edits the version that was open. */
export function saveExpense(
  db: Db,
  actor: Actor,
  input: ExpenseInput,
  baseVersion: number | null,
): Promise<void> {
  const { id, ...fields } = parse(expenseSchema, input);
  const result = computeSplits(fields.amount, fields.splitType, fields.splits, id);
  if (!result.ok) {
    throw new UserError(
      result.reason === "nobody" ? "Pick at least one person to split this with." : "The split doesn't add up to the total.",
    );
  }
  const next = snapshotOf({ ...fields, splits: result.splits });

  return change(db, actor, async ({ tx, trip, log }) => {
    const current = await getExpense(tx, trip.id, id);
    if (baseVersion !== null && !current) throw new UserError("That expense no longer exists.");
    const live = current && !current.deletedAt ? current : null;

    // A retry after a lost reply: the first try worked, so there is nothing to do.
    if (live && same(snapshotOf(live), next)) return;
    // A new expense already saved under this id was edited before the retry. Treat it as
    // an edit of version 1. Any other version means someone else got there first.
    if (current && (current.version !== (baseVersion ?? 1) || current.deletedAt)) throw new UserError(CHANGED);

    const people = await tx.select().from(members).where(eq(members.tripId, trip.id));
    const already = new Set(current ? [current.paidBy, ...current.splits.map((s) => s.memberId)] : []);
    for (const memberId of [next.paidBy, ...next.splits.map((s) => s.memberId)]) {
      const member = people.find((m) => m.id === memberId);
      if (!member) throw new UserError("Someone in this expense isn't in the trip.");
      if (member.removedAt && !already.has(memberId)) {
        throw new UserError(`${member.name} is no longer in this trip.`);
      }
    }

    await setExpense(tx, trip.id, id, current, next);
    await log({
      action: current ? "expense_edited" : "expense_added",
      recordId: id,
      before: current && snapshotOf(current),
      after: next,
    });
  });
}

export function deleteExpense(db: Db, actor: Actor, id: string, baseVersion: number): Promise<void> {
  return change(db, actor, async ({ tx, trip, log }) => {
    const current = await getExpense(tx, trip.id, id);
    if (!current || current.deletedAt) return;
    if (current.version !== baseVersion) throw new UserError(CHANGED);
    await setExpense(tx, trip.id, id, current, null);
    await log({ action: "expense_deleted", recordId: id, before: snapshotOf(current) });
  });
}

// Payments

async function getPayment(tx: Tx, tripId: string, id: string): Promise<Payment | null> {
  const row = await tx.query.payments.findFirst({ where: eq(payments.id, id) });
  if (row && row.tripId !== tripId) throw new UserError("That payment isn't in this trip.");
  return row ?? null;
}

const paymentSnapshot = (p: Payment): PaymentSnapshot => ({
  from: p.fromMember,
  to: p.toMember,
  amount: p.amount,
});

export function recordPayment(db: Db, actor: Actor, input: PaymentInput): Promise<void> {
  const { id, from, to, amount } = parse(paymentSchema, input);
  return change(db, actor, async ({ tx, trip, log }) => {
    if (await getPayment(tx, trip.id, id)) return; // A retry. The first try worked.

    // Stops two people from marking the same payment as paid, which would flip the debt.
    const { balances } = await loadLedger(tx, trip.id);
    const owes = -(balances.get(from) ?? 0);
    const isOwed = balances.get(to) ?? 0;
    if (owes <= 0 || isOwed <= 0) {
      throw new UserError("Balances changed, so this payment isn't needed any more. Check the updated list.");
    }
    if (amount > Math.min(owes, isOwed)) {
      throw new UserError("That's more than is owed between them now. Check the updated list.");
    }
    await tx
      .insert(payments)
      .values({ id, tripId: trip.id, fromMember: from, toMember: to, amount, paidAt: Date.now() });
    await log({ action: "payment_added", recordId: id, after: { from, to, amount } });
  });
}

const setPayment = (tx: Tx, id: string, exists: boolean) =>
  tx.update(payments).set({ deletedAt: exists ? null : Date.now() }).where(eq(payments.id, id));

export function deletePayment(db: Db, actor: Actor, id: string): Promise<void> {
  return change(db, actor, async ({ tx, trip, log }) => {
    const current = await getPayment(tx, trip.id, id);
    if (!current || current.deletedAt) return;
    await setPayment(tx, id, false);
    await log({ action: "payment_deleted", recordId: id, before: paymentSnapshot(current) });
  });
}

// Undo

/** Puts a record back to how it was before one history entry, and logs that as a new entry. */
export function undo(db: Db, actor: Actor, activityId: number): Promise<void> {
  return change(db, actor, async ({ tx, trip, log }) => {
    const entry = await tx.query.activity.findFirst({
      where: and(eq(activity.id, activityId), eq(activity.tripId, trip.id)),
    });
    if (!entry || !canUndo(entry.action)) throw new UserError("That can't be undone.");
    const { recordId } = entry;
    const latest = await tx.query.activity.findFirst({
      where: and(eq(activity.recordId, recordId), eq(activity.tripId, trip.id)),
      orderBy: desc(activity.id),
    });
    if (latest?.id !== entry.id) throw new UserError("This changed again since. Undo the newer change first.");

    // The entry's "after" is how the record is now, and its "before" is where it goes back to.
    const before = entry.after;
    const after = entry.before;
    const verb = !after ? "deleted" : !before ? "restored" : "edited";

    if (entry.action.startsWith("expense_")) {
      const current = await getExpense(tx, trip.id, recordId);
      await setExpense(tx, trip.id, recordId, current, after as ExpenseSnapshot | null);
      await log({ action: `expense_${verb}`, recordId, before, after });
    } else if (entry.action.startsWith("payment_")) {
      await setPayment(tx, recordId, after !== null);
      await log({ action: after ? "payment_restored" : "payment_deleted", recordId, before, after });
    } else {
      await setMember(tx, trip.id, recordId, after as MemberSnapshot);
      await log({ action: "member_restored", recordId, before, after });
    }
  });
}

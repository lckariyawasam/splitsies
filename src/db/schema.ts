import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { ActivityAction, Snapshot } from "@/lib/activity";
import type { Currency } from "@/lib/money";
import type { SplitType } from "@/lib/split";

// Amounts are whole minor units (cents). Timestamps are Unix milliseconds.

export const trips = sqliteTable("trips", {
  id: text("id").primaryKey(),
  /** The secret part of the trip's link. Replaceable, so nothing else refers to it. */
  linkToken: text("link_token").notNull().unique(),
  name: text("name").notNull(),
  currency: text("currency").$type<Currency>().notNull(),
  createdAt: integer("created_at").notNull(),
});

export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    name: text("name").notNull(),
    removedAt: integer("removed_at"),
  },
  (t) => [index("members_trip").on(t.tripId)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    title: text("title").notNull(),
    amount: integer("amount").notNull(),
    paidBy: text("paid_by").notNull().references(() => members.id),
    splitType: text("split_type").$type<SplitType>().notNull(),
    /** YYYY-MM-DD, as picked on the phone. A calendar day, not a moment. */
    spentOn: text("spent_on").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: integer("created_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [index("expenses_trip").on(t.tripId)],
);

export const expenseSplits = sqliteTable(
  "expense_splits",
  {
    expenseId: text("expense_id").notNull().references(() => expenses.id),
    memberId: text("member_id").notNull().references(() => members.id),
    /** What was typed. See SplitInput for the unit. */
    inputValue: integer("input_value").notNull(),
    owedAmount: integer("owed_amount").notNull(),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id").notNull().references(() => trips.id),
    fromMember: text("from_member").notNull().references(() => members.id),
    toMember: text("to_member").notNull().references(() => members.id),
    amount: integer("amount").notNull(),
    paidAt: integer("paid_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [index("payments_trip").on(t.tripId)],
);

export const activity = sqliteTable(
  "activity",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    tripId: text("trip_id").notNull().references(() => trips.id),
    /** Who did it. */
    memberId: text("member_id").notNull().references(() => members.id),
    action: text("action").$type<ActivityAction>().notNull(),
    /** The expense, payment, member or trip that changed. */
    recordId: text("record_id").notNull(),
    /** The record's contents on each side of the change. Null means it didn't exist. */
    before: text("before_json", { mode: "json" }).$type<Snapshot>(),
    after: text("after_json", { mode: "json" }).$type<Snapshot>(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("activity_trip").on(t.tripId, t.id), index("activity_record").on(t.recordId, t.id)],
);

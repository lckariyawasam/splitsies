import type { ActivityAction, ExpenseSnapshot, MemberSnapshot, PaymentSnapshot, Snapshot, TripSnapshot } from "./activity";
import { formatDay } from "./dates";
import { formatHundredths, formatMoney, type Currency } from "./money";

type Entry = {
  action: ActivityAction;
  memberId: string;
  recordId: string;
  before: Snapshot | null;
  after: Snapshot | null;
};

/** Words for one history entry, to follow the name of whoever did it. */
export function describeActivity(
  { action, memberId, recordId, before, after }: Entry,
  nameOf: (id: string) => string,
  currency: Currency,
): { text: string; details: string[] } {
  const money = (n: number) => formatMoney(n, currency);
  const only = (text: string, details: string[] = []) => ({ text, details });

  switch (action) {
    case "trip_created":
      return only("created the trip");
    case "link_replaced":
      return only("replaced the trip link");
    case "currency_changed":
      return only(`changed the currency from ${(before as TripSnapshot).currency} to ${(after as TripSnapshot).currency}`);
    case "member_added":
    case "member_restored": {
      const back = action === "member_restored";
      if (memberId === recordId) return only(back ? "rejoined" : "joined");
      return only(`${back ? "brought back" : "added"} ${(after as MemberSnapshot).name}`);
    }
    case "member_removed":
      return only(memberId === recordId ? "left the trip" : `removed ${(before as MemberSnapshot).name}`);
    case "payment_added":
    case "payment_deleted":
    case "payment_restored": {
      const p = (after ?? before) as PaymentSnapshot;
      const verb = { payment_added: "marked as paid", payment_deleted: "removed a payment", payment_restored: "restored a payment" }[action];
      return only(`${verb}: ${nameOf(p.from)} to ${nameOf(p.to)}, ${money(p.amount)}`);
    }
    case "expense_edited": {
      const from = before as ExpenseSnapshot;
      const to = after as ExpenseSnapshot;
      return only(`edited ${to.title}`, diffExpense(from, to, nameOf, money));
    }
    case "expense_added":
    case "expense_deleted":
    case "expense_restored": {
      const e = (after ?? before) as ExpenseSnapshot;
      return only(`${action.slice("expense_".length)} ${e.title}, ${money(e.amount)}`);
    }
  }
}

function diffExpense(
  from: ExpenseSnapshot,
  to: ExpenseSnapshot,
  nameOf: (id: string) => string,
  money: (n: number) => string,
): string[] {
  const lines: string[] = [];
  const add = (label: string, a: string, b: string) => {
    if (a !== b) lines.push(`${label}: ${a} → ${b}`);
  };
  add("Title", from.title, to.title);
  add("Amount", money(from.amount), money(to.amount));
  add("Paid by", nameOf(from.paidBy), nameOf(to.paidBy));
  add("Date", formatDay(from.spentOn), formatDay(to.spentOn));

  const splitText = (e: ExpenseSnapshot) =>
    [...e.splits]
      .map((s) => ({ name: nameOf(s.memberId), ...s }))
      .sort((a, b) => a.name.localeCompare(b.name, "en"))
      .map((s) => {
        if (e.splitType === "equal") return s.name;
        if (e.splitType === "exact") return `${s.name} ${money(s.value)}`;
        return `${s.name} ${formatHundredths(s.value)}${e.splitType === "percent" ? "%" : s.value === 100 ? " share" : " shares"}`;
      })
      .join(", ");
  add("Split", splitText(from), splitText(to));
  return lines;
}

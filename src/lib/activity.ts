import type { Currency } from "./money";
import type { Split, SplitType } from "./split";

export type ExpenseSnapshot = {
  title: string;
  amount: number;
  paidBy: string;
  splitType: SplitType;
  spentOn: string;
  splits: Split[];
};
export type PaymentSnapshot = { from: string; to: string; amount: number };
export type MemberSnapshot = { name: string };
export type TripSnapshot = { currency: Currency };
export type Snapshot = ExpenseSnapshot | PaymentSnapshot | MemberSnapshot | TripSnapshot;

export type ActivityAction =
  | "trip_created"
  | "currency_changed"
  | "link_replaced"
  | "member_added"
  | "member_removed"
  | "member_restored"
  | "expense_added"
  | "expense_edited"
  | "expense_deleted"
  | "expense_restored"
  | "payment_added"
  | "payment_deleted"
  | "payment_restored";

/** Undo puts a record back to how it was, so it only makes sense for actions on a record. */
export function canUndo(action: ActivityAction): boolean {
  return action.startsWith("expense_") || action.startsWith("payment_") || action === "member_removed";
}

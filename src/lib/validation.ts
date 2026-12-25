import { z } from "zod";
import { ID_PATTERN } from "./id";
import { CURRENCY_CODES, MAX_AMOUNT } from "./money";
import { SPLIT_TYPES } from "./split";

export const MAX_MEMBERS = 50;

export const idSchema = z.string().regex(ID_PATTERN, "That link or record isn't valid.");
export const currencySchema = z.enum(CURRENCY_CODES, "Pick a currency from the list.");

const text = (max: number, what: string) =>
  z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, `Enter ${what}.`).max(max, `Keep ${what} under ${max} characters.`));

export const nameSchema = text(40, "a name");
const amountSchema = z
  .int("Enter a valid amount.")
  .min(1, "Enter an amount above zero.")
  .max(MAX_AMOUNT, "That amount is too large.");

export const newTripSchema = z.object({
  name: text(60, "a trip name"),
  currency: currencySchema,
  yourName: nameSchema,
  others: z.array(nameSchema).max(MAX_MEMBERS - 1, `A trip can have up to ${MAX_MEMBERS} people.`),
});
export type NewTrip = z.input<typeof newTripSchema>;

export const expenseSchema = z.object({
  /** Made on the phone, so sending the same expense twice adds it once. */
  id: idSchema,
  title: text(100, "a title"),
  amount: amountSchema,
  paidBy: idSchema,
  spentOn: z.iso.date("Pick a date."),
  splitType: z.enum(SPLIT_TYPES),
  splits: z
    .array(z.object({ memberId: idSchema, value: z.int().min(0).max(MAX_AMOUNT) }))
    .max(MAX_MEMBERS * 2)
    .refine((s) => new Set(s.map((x) => x.memberId)).size === s.length, "Someone is listed twice."),
});
export type ExpenseInput = z.input<typeof expenseSchema>;

export const paymentSchema = z
  .object({ id: idSchema, from: idSchema, to: idSchema, amount: amountSchema })
  .refine((p) => p.from !== p.to, "Pick two different people.");
export type PaymentInput = z.input<typeof paymentSchema>;

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteExpense, saveExpense } from "@/app/actions";
import type { ExpenseSnapshot } from "@/lib/activity";
import { newId } from "@/lib/id";
import {
  digitsOf,
  formatHundredths,
  formatMoney,
  parseDecimal,
  parseHundredths,
  toDecimalString,
  type Currency,
} from "@/lib/money";
import { computeSplits, SPLIT_TYPES, type SplitType } from "@/lib/split";
import { useToday } from "./local-time";
import { ErrorNote } from "./ui";
import { useAction } from "./use-action";

type Props = {
  token: string;
  currency: Currency;
  people: { id: string; name: string }[];
  meId: string;
  existing?: ExpenseSnapshot & { id: string; version: number };
};

const LABELS: Record<SplitType, string> = { equal: "Equally", exact: "Amounts", shares: "Shares", percent: "Percent" };
const EQUAL_IN = "1";

export function ExpenseForm({ token, currency, people, meId, existing }: Props) {
  const router = useRouter();
  const { pending, error, setError, run } = useAction();
  const digits = digitsOf(currency);
  const money = (n: number) => formatMoney(n, currency);
  const today = useToday();

  // Kept from when the form opened, so a background refresh can't hide someone else's edit.
  const [{ id, version }] = useState(() => existing ?? { id: newId(), version: null });
  const [title, setTitle] = useState(existing?.title ?? "");
  const [amountText, setAmountText] = useState(existing ? toDecimalString(existing.amount, digits) : "");
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? meId);
  const [pickedDate, setPickedDate] = useState(existing?.spentOn ?? null);
  const [type, setType] = useState<SplitType>(existing?.splitType ?? "equal");
  // One set of answers per split type, so switching back and forth loses nothing.
  const [texts, setTexts] = useState<Record<SplitType, Record<string, string>>>(() => {
    const all = (text: string) => Object.fromEntries(people.map((p) => [p.id, text]));
    const start = { equal: all(EQUAL_IN), exact: all(""), shares: all("1"), percent: all("") };
    if (existing) {
      const show = (v: number) =>
        existing.splitType === "equal"
          ? EQUAL_IN
          : existing.splitType === "exact"
            ? toDecimalString(v, digits)
            : formatHundredths(v);
      start[existing.splitType] = {
        ...all(""),
        ...Object.fromEntries(existing.splits.map((s) => [s.memberId, show(s.value)])),
      };
    }
    return start;
  });

  const amount = parseDecimal(amountText, digits);
  const setText = (memberId: string, text: string) =>
    setTexts((t) => ({ ...t, [type]: { ...t[type], [memberId]: text } }));

  const typed = people.map((p) => {
    const text = (texts[type][p.id] ?? "").trim();
    const read = type === "equal" ? Number : type === "exact" ? (t: string) => parseDecimal(t, digits) : parseHundredths;
    return { memberId: p.id, value: text === "" ? 0 : read(text) };
  });
  const unreadable = typed.some((t) => t.value === null);
  const inputs = typed.map((t) => ({ ...t, value: t.value ?? 0 }));
  const result = amount && !unreadable ? computeSplits(amount, type, inputs, id) : null;
  const owedBy = new Map(result?.ok ? result.splits.map((s) => [s.memberId, s.owed]) : []);

  let splitProblem: string | null = null;
  if (unreadable) splitProblem = "One of these isn't a number we can read.";
  else if (result && !result.ok) {
    if (result.reason === "nobody") splitProblem = "Pick at least one person.";
    else {
      const left = type === "percent" ? `${formatHundredths(Math.abs(result.left))}%` : money(Math.abs(result.left));
      splitProblem = result.left > 0 ? `${left} left to assign.` : `${left} too much.`;
    }
  }

  const leave = () => {
    router.replace(`/t/${token}`);
    router.refresh();
  };

  function save() {
    if (!title.trim()) return setError("Enter a title.");
    if (amount === null) return setError(digits ? "Enter the amount as a number, like 12.50." : "Enter the amount as a whole number.");
    if (amount === 0) return setError("Enter an amount above zero.");
    if (splitProblem) return setError(splitProblem);
    run(
      () =>
        saveExpense(
          token,
          {
            id, title, amount, paidBy, splitType: type,
            spentOn: pickedDate ?? today,
            splits: inputs.filter((i) => i.value > 0),
          },
          version,
        ),
      leave,
    );
  }

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div>
        <label htmlFor="title" className="label">What was it?</label>
        <input id="title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Dinner" autoComplete="off" />
      </div>
      <div>
        <label htmlFor="amount" className="label">Amount in {currency}</label>
        <input
          id="amount"
          className="field min-h-14 text-2xl font-extrabold tabular-nums"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          inputMode={digits ? "decimal" : "numeric"}
          placeholder={toDecimalString(0, digits)}
          autoComplete="off"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="paidBy" className="label">Paid by</label>
          <select id="paidBy" className="field" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.id === meId ? `${p.name} (you)` : p.name}</option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="spentOn" className="label">Date</label>
          <input id="spentOn" type="date" className="field" value={pickedDate ?? today} onChange={(e) => setPickedDate(e.target.value)} />
        </div>
      </div>

      <fieldset>
        <legend className="label">Split</legend>
        <div className="grid grid-cols-4 rounded-lg bg-panel p-1">
          {SPLIT_TYPES.map((t) => (
            <label key={t} className="grid min-h-11 cursor-pointer place-items-center rounded-md text-sm font-semibold has-checked:bg-brand has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-sun">
              <input type="radio" name="splitType" className="sr-only" checked={type === t} onChange={() => setType(t)} />
              {LABELS[t]}
            </label>
          ))}
        </div>
        <ul className="rows mt-3">
          {people.map((p) => {
            const owed = owedBy.get(p.id);
            const text = texts[type][p.id] ?? "";
            const amountShown = owed !== undefined && type !== "exact" && (
              <span className="text-soft tabular-nums">{money(owed)}</span>
            );
            return (
              <li key={p.id}>
                {type === "equal" ? (
                  <label className="flex min-h-14 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-6 shrink-0 accent-brand"
                      checked={text === EQUAL_IN}
                      onChange={(e) => setText(p.id, e.target.checked ? EQUAL_IN : "")}
                    />
                    <span className="min-w-0 grow break-words">{p.name}</span>
                    {amountShown}
                  </label>
                ) : (
                  <div className="flex min-h-16 items-center gap-3">
                    <label htmlFor={`split-${p.id}`} className="min-w-0 grow break-words">{p.name}</label>
                    {amountShown}
                    <span className="flex shrink-0 items-center gap-1">
                      <input
                        id={`split-${p.id}`}
                        className={`field text-right tabular-nums ${type === "exact" ? "w-28" : "w-20"}`}
                        value={text}
                        onChange={(e) => setText(p.id, e.target.value)}
                        inputMode={type === "exact" && !digits ? "numeric" : "decimal"}
                        placeholder="0"
                        autoComplete="off"
                      />
                      {type === "percent" && "%"}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 min-h-6 font-semibold" aria-live="polite">{splitProblem}</p>
      </fieldset>

      <ErrorNote>{error}</ErrorNote>
      {error?.startsWith("Someone else changed") && (
        <button type="button" className="btn btn-plain w-full" onClick={() => window.location.reload()}>
          Load the latest version
        </button>
      )}
      <button className="btn btn-main w-full" disabled={pending}>
        {pending ? "Saving…" : existing ? "Save changes" : "Add expense"}
      </button>
      {version !== null && (
        <button
          type="button"
          className="btn w-full text-owe"
          disabled={pending}
          onClick={() => run(() => deleteExpense(token, id, version), leave)}
        >
          Delete expense
        </button>
      )}
    </form>
  );
}

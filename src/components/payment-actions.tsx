"use client";

import { useState } from "react";
import { deletePayment, recordPayment } from "@/app/actions";
import type { Transfer } from "@/lib/balances";
import { newId } from "@/lib/id";
import { digitsOf, formatMoney, parseDecimal, toDecimalString, type Currency } from "@/lib/money";
import { ErrorNote } from "./ui";
import { useAction } from "./use-action";

type MarkPaidProps = { token: string; currency: Currency; payment: Transfer; fromName: string; toName: string };

export function MarkPaid({ token, currency, payment, fromName, toName }: MarkPaidProps) {
  const { pending, error, setError, run } = useAction();
  const [id, setId] = useState(newId);
  const digits = digitsOf(currency);
  const [partText, setPartText] = useState<string | null>(null); // null: paying it all

  function pay() {
    const amount = partText === null ? payment.amount : parseDecimal(partText, digits);
    if (!amount) return setError("Enter the amount that was paid.");
    run(() => recordPayment(token, { id, from: payment.from, to: payment.to, amount }), () => setId(newId()));
  }
  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 break-words">
          {fromName} pays {toName}{" "}
          <b className="whitespace-nowrap tabular-nums">{formatMoney(payment.amount, currency)}</b>
        </span>
        <button className="btn btn-main shrink-0" disabled={pending} onClick={pay}>
          {pending ? "Saving…" : "Mark paid"}
        </button>
      </div>
      {partText === null ? (
        <button className="min-h-11 text-link underline" onClick={() => setPartText(toDecimalString(payment.amount, digits))}>
          Paid a different amount
        </button>
      ) : (
        <label className="flex items-center gap-3">
          <span className="grow">Amount paid</span>
          <input
            className="field w-32 text-right tabular-nums"
            value={partText}
            onChange={(e) => setPartText(e.target.value)}
            inputMode={digits ? "decimal" : "numeric"}
            autoComplete="off"
          />
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
    </li>
  );
}

export function DeletePayment({ token, id }: { token: string; id: string }) {
  const { pending, error, run } = useAction();
  return (
    <span className="shrink-0 text-right">
      <button className="btn btn-plain" disabled={pending} onClick={() => run(() => deletePayment(token, id))}>
        Undo
      </button>
      {error && <span role="alert" className="block text-sm text-owe">{error}</span>}
    </span>
  );
}

import { formatMoney, type Currency } from "@/lib/money";

/** "gets back €20.00" or "owes €20.00". The words carry the meaning, not only the colour. */
export function Balance({ amount, currency }: { amount: number; currency: Currency }) {
  if (amount === 0) return <span className="shrink-0 whitespace-nowrap text-soft">settled up</span>;
  return (
    <span className={`shrink-0 font-semibold whitespace-nowrap tabular-nums ${amount < 0 ? "text-owe" : "text-lent"}`}>
      {amount < 0 ? "owes" : "gets back"} {formatMoney(Math.abs(amount), currency)}
    </span>
  );
}

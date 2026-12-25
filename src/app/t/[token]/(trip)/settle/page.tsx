import { DeletePayment, MarkPaid } from "@/components/payment-actions";
import { LocalTime } from "@/components/local-time";
import { suggestPayments } from "@/lib/balances";
import { formatMoney } from "@/lib/money";
import { requireTrip } from "@/lib/trip";

export default async function SettlePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { trip, balances, payments, expenses, nameOf } = await requireTrip(token);
  const suggested = suggestPayments(balances);
  return (
    <>
      <section>
        <h2 className="mb-2 text-lg font-extrabold">Who pays whom</h2>
        {suggested.length === 0 ? (
          <p className="text-soft">{expenses.length ? "Everyone is settled up." : "Nothing to settle yet."}</p>
        ) : (
          <>
            <p className="mb-3 text-soft">The shortest way we found to clear every balance. Pay however you like, then mark it here.</p>
            <ul className="rows">
              {suggested.map((p) => (
                <MarkPaid
                  key={`${p.from}-${p.to}-${p.amount}`}
                  token={token}
                  currency={trip.currency}
                  payment={p}
                  fromName={nameOf(p.from)}
                  toName={nameOf(p.to)}
                />
              ))}
            </ul>
          </>
        )}
      </section>
      {payments.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-extrabold">Paid</h2>
          <ul className="rows">
            {payments.map((p) => (
              <li key={p.id} className="flex min-h-16 items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words">
                  {nameOf(p.fromMember)} paid {nameOf(p.toMember)}{" "}
                  <b className="whitespace-nowrap tabular-nums">{formatMoney(p.amount, trip.currency)}</b>
                  <span className="block text-sm text-soft"><LocalTime ms={p.paidAt} /></span>
                </span>
                <DeletePayment token={token} id={p.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

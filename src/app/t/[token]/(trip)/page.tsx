import Link from "next/link";
import { Balance } from "@/components/balance";
import { InviteLink } from "@/components/invite-link";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireTrip } from "@/lib/trip";

export default async function TripPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { trip, me, members, balances, expenses, nameOf } = await requireTrip(token);
  const money = (n: number) => formatMoney(n, trip.currency);
  const mine = balances.get(me.id) ?? 0;
  // Someone who left can owe again if an old expense is edited. Show them if so.
  const shown = members.filter((m) => m.removedAt === null || balances.get(m.id) !== 0);
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);

  return (
    <>
      <section>
        <p className="text-soft">{mine === 0 ? "Your balance" : mine > 0 ? "You get back" : "You owe"}</p>
        <p className={`text-4xl font-extrabold break-words tabular-nums ${mine < 0 ? "text-owe" : mine > 0 ? "text-lent" : ""}`}>
          {money(Math.abs(mine))}
        </p>
      </section>

      {/* Until something is spent, getting friends in matters most. */}
      {(shown.length === 1 || expenses.length === 0) && (
        <section>
          <h2 className="text-lg font-extrabold">Invite your friends</h2>
          <p className="mb-3 text-soft">Send this link to your group chat. Anyone who has it can see and edit the trip.</p>
          <InviteLink token={token} tripName={trip.name} />
        </section>
      )}

      {shown.length > 1 && (
        <section>
          <h2 className="mb-2 text-lg font-extrabold">Balances</h2>
          <ul className="rows">
            {shown.map((m) => (
              <li key={m.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words">{m.id === me.id ? `${m.name} (you)` : m.name}</span>
                <Balance amount={balances.get(m.id) ?? 0} currency={trip.currency} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pb-20">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-extrabold">Expenses</h2>
          {total > 0 && <span className="text-soft tabular-nums">{money(total)} in total</span>}
        </div>
        {expenses.length === 0 ? (
          <p className="text-soft">Nothing yet. Add the first thing someone paid for.</p>
        ) : (
          <ul className="rows">
            {expenses.map((e) => {
              const owed = e.splits.find((s) => s.memberId === me.id)?.owed ?? 0;
              const effect = (e.paidBy === me.id ? e.amount : 0) - owed;
              return (
                <li key={e.id}>
                  <Link href={`/t/${token}/e/${e.id}`} className="flex min-h-16 items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block font-semibold break-words">{e.title}</span>
                      <span className="block text-sm break-words text-soft">
                        {formatDay(e.spentOn)}, {e.paidBy === me.id ? "you" : nameOf(e.paidBy)} paid
                      </span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block font-semibold">{money(e.amount)}</span>
                      <span className={`block text-sm ${effect < 0 ? "text-owe" : effect > 0 ? "text-lent" : "text-soft"}`}>
                        {effect < 0 ? `you owe ${money(-effect)}` : effect > 0 ? `you lent ${money(effect)}` : "no change for you"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="fixed inset-x-0 bottom-0 bg-page px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <Link href={`/t/${token}/add`} className="btn btn-main mx-auto flex w-full max-w-lg">
          Add expense
        </Link>
      </div>
    </>
  );
}

import Link from "next/link";
import { Balance } from "@/components/balance";
import { InviteLink } from "@/components/invite-link";
import { AddPerson, ChangeCurrency, RemovePerson, ReplaceLink } from "@/components/people-actions";
import { getDb } from "@/db";
import { CURRENCIES } from "@/lib/money";
import { isCurrencyLocked } from "@/lib/store";
import { requireTrip } from "@/lib/trip";

export default async function PeoplePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { trip, me, members, balances } = await requireTrip(token);
  const locked = await isCurrencyLocked(getDb(), trip.id);
  const people = members.filter((m) => m.removedAt === null);
  return (
    <>
      <section>
        <h2 className="text-lg font-extrabold">Invite</h2>
        <p className="mb-3 text-soft">Anyone with this link can see and edit the trip.</p>
        <InviteLink token={token} tripName={trip.name} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">People</h2>
        <ul className="rows">
          {people.map((m) => {
            const balance = balances.get(m.id) ?? 0;
            return (
              <li key={m.id} className="flex min-h-14 items-center justify-between gap-3 py-1">
                <span className="min-w-0 break-words">{m.id === me.id ? `${m.name} (you)` : m.name}</span>
                {balance === 0 && people.length > 1 ? (
                  <RemovePerson token={token} id={m.id} name={m.name} isMe={m.id === me.id} />
                ) : (
                  <Balance amount={balance} currency={trip.currency} />
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-soft">You can remove someone once they&apos;re settled up.</p>
        <AddPerson token={token} />
        <p>
          Not {me.name}?{" "}
          <Link href={`/t/${token}/join`} className="inline-flex min-h-11 items-center text-link underline">Switch person</Link>
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-extrabold">Currency</h2>
        {locked ? (
          <p>{CURRENCIES[trip.currency].name}. <span className="text-soft">Fixed, because the trip has had expenses.</span></p>
        ) : (
          <ChangeCurrency token={token} currency={trip.currency} />
        )}
      </section>

      <section>
        <h2 className="text-lg font-extrabold">Replace the link</h2>
        <p className="mb-3 text-soft">Use this if the link reached someone it shouldn&apos;t have. The old link stops working for everyone, so you&apos;ll need to send the new one.</p>
        <ReplaceLink token={token} />
      </section>
    </>
  );
}

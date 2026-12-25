import Link from "next/link";
import { PasteLink } from "@/components/paste-link";
import { Header, Main } from "@/components/ui";
import { getDb } from "@/db";
import { getSavedTrips } from "@/lib/session";
import { findSavedTrips } from "@/lib/store";

export default async function Home() {
  const trips = await findSavedTrips(getDb(), await getSavedTrips());
  return (
    <>
      <Header title="Splitsies" />
      <Main>
        {trips.length > 0 ? (
          <section>
            <h2 className="mb-2 text-lg font-extrabold">Your trips</h2>
            <ul className="rows">
              {trips.map((t) => (
                <li key={t.token}>
                  <Link href={`/t/${t.token}`} className="flex min-h-16 flex-col justify-center py-2">
                    <span className="text-lg font-semibold break-words">{t.name}</span>
                    <span className="text-soft">You&apos;re {t.memberName}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-lg">
            Start a trip, send the link to your friends, and add what each of you paid. Splitsies works out who owes whom.
          </p>
        )}
        <Link href="/new" className="btn btn-main w-full">
          New trip
        </Link>
        <PasteLink />
      </Main>
    </>
  );
}

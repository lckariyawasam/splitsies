import { notFound } from "next/navigation";
import { JoinForm } from "@/components/join-form";
import { Header, Main } from "@/components/ui";
import { getDb } from "@/db";
import { getActor } from "@/lib/session";
import { loadTrip } from "@/lib/store";

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [data, actor] = await Promise.all([loadTrip(getDb(), token), getActor(token)]);
  if (!data) notFound();
  const people = data.members.filter((m) => m.removedAt === null).map(({ id, name }) => ({ id, name }));
  return (
    <>
      <Header title={data.trip.name} back="/" />
      <Main>
        <JoinForm token={token} people={people} currentId={actor?.memberId ?? null} />
      </Main>
    </>
  );
}

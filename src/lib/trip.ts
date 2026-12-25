import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { getActor } from "./session";
import { findTrip, loadTrip } from "./store";

export const getTrip = cache((token: string) => findTrip(getDb(), token));

/** Loads a trip for someone who has picked their name, or sends them to do that. */
export const requireTrip = cache(async (token: string) => {
  const [data, actor] = await Promise.all([loadTrip(getDb(), token), getActor(token)]);
  if (!data) notFound();
  const me = data.members.find((m) => m.id === actor?.memberId && m.removedAt === null);
  if (!me) redirect(`/t/${token}/join`);
  const nameOf = (id: string) => data.members.find((m) => m.id === id)?.name ?? "Someone";
  return { ...data, me, nameOf };
});

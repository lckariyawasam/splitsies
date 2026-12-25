import "server-only";
import { cookies } from "next/headers";
import { ID_PATTERN } from "./id";
import type { Actor } from "./store";

/**
 * Which trips this device has opened, and who its owner is in each, newest first.
 * The server sets this cookie because Safari can clear anything a page stores by
 * itself after seven days without a visit. It isn't signed: names run on trust.
 */
const COOKIE = "splitsies";
const MAX_AGE = 400 * 24 * 60 * 60; // The longest browsers allow.
const MAX_TRIPS = 60; // Keeps the cookie under the 4 KB limit.

export async function getSavedTrips(): Promise<Actor[]> {
  const value = (await cookies()).get(COOKIE)?.value ?? "";
  return value
    .split("~")
    .map((pair) => pair.split("."))
    .filter((p) => p.length === 2 && p.every((id) => ID_PATTERN.test(id)))
    .map(([token, memberId]) => ({ token, memberId }));
}

export async function getActor(token: string): Promise<Actor | null> {
  return (await getSavedTrips()).find((t) => t.token === token) ?? null;
}

/** Puts this trip first and renews the cookie. Only works inside a Server Action. */
export async function rememberTrip(actor: Actor, replacesToken = actor.token) {
  const rest = (await getSavedTrips()).filter((t) => t.token !== replacesToken && t.token !== actor.token);
  const value = [actor, ...rest]
    .slice(0, MAX_TRIPS)
    .map((t) => `${t.token}.${t.memberId}`)
    .join("~");
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE,
    path: "/",
  });
}

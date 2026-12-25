import { createHash, timingSafeEqual } from "node:crypto";

type Env = { TRIP_CREATION_CODE?: string; VERCEL?: string };

// Phones like to capitalise words and add spaces, so neither counts.
const normalise = (code: string) => code.trim().toLowerCase();
const digest = (code: string) => createHash("sha256").update(normalise(code)).digest();

/** Local development needs no code. Online it always does, even if nobody has set one yet. */
export function needsCreationCode(env: Env = process.env as Env): boolean {
  return Boolean(env.TRIP_CREATION_CODE?.trim() || env.VERCEL);
}

/** Why this code can't start a trip, or null if it can. */
export function creationCodeProblem(given: unknown, env: Env = process.env as Env): string | null {
  if (!needsCreationCode(env)) return null;
  const expected = env.TRIP_CREATION_CODE?.trim();
  if (!expected) return "New trips are off until the site's owner sets TRIP_CREATION_CODE.";
  // Comparing fixed-length hashes takes the same time however close the guess is.
  const matches = typeof given === "string" && timingSafeEqual(digest(given), digest(expected));
  return matches ? null : "That trip code isn't right. Ask whoever runs this site for it.";
}

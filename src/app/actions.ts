"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { creationCodeProblem } from "@/lib/creation-code";
import { getActor, rememberTrip } from "@/lib/session";
import * as store from "@/lib/store";
import type { ExpenseInput, NewTrip, PaymentInput } from "@/lib/validation";

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

/** Turns problems the person can fix into messages, and hides everything else. */
async function attempt<T>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof store.UserError) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Something went wrong on our side. Try again in a moment." };
  }
}

/** For changes inside a trip. The person comes from the cookie, never from the request. */
function asMember<T>(token: string, run: (db: store.Db, actor: store.Actor) => Promise<T>) {
  return attempt(async () => {
    const actor = await getActor(token);
    if (!actor) throw new store.UserError("Pick your name in this trip first.");
    return run(getDb(), actor);
  });
}

export async function createTrip(input: NewTrip, code: string): Promise<Result<string>> {
  return attempt(async () => {
    const problem = creationCodeProblem(code); // First, so a wrong code never reaches the database.
    if (problem) throw new store.UserError(problem);
    const actor = await store.createTrip(getDb(), input);
    await rememberTrip(actor);
    return actor.token;
  });
}

export async function joinAsNew(token: string, name: string): Promise<Result> {
  return attempt(async () => rememberTrip(await store.joinAsNew(getDb(), token, name)));
}

export async function joinAsExisting(token: string, memberId: string): Promise<Result> {
  return attempt(async () => rememberTrip(await store.joinAsExisting(getDb(), token, memberId)));
}

export async function saveExpense(token: string, input: ExpenseInput, baseVersion: number | null): Promise<Result> {
  return asMember(token, async (db, actor) => {
    await store.saveExpense(db, actor, input, baseVersion);
    await rememberTrip(actor); // Renews the cookie for people who use the app.
  });
}

export async function deleteExpense(token: string, id: string, baseVersion: number): Promise<Result> {
  return asMember(token, (db, actor) => store.deleteExpense(db, actor, id, baseVersion));
}

// The actions below change the page they are on, so they refresh it in the same reply.
// That includes failures, which usually mean the page was out of date.

export async function recordPayment(token: string, input: PaymentInput): Promise<Result> {
  const result = await asMember(token, (db, actor) => store.recordPayment(db, actor, input));
  refresh();
  return result;
}

export async function deletePayment(token: string, id: string): Promise<Result> {
  const result = await asMember(token, (db, actor) => store.deletePayment(db, actor, id));
  refresh();
  return result;
}

export async function undo(token: string, activityId: number): Promise<Result> {
  const result = await asMember(token, (db, actor) => store.undo(db, actor, activityId));
  refresh();
  return result;
}

export async function addMember(token: string, name: string): Promise<Result<string>> {
  const result = await asMember(token, (db, actor) => store.addMember(db, actor, name));
  refresh();
  return result;
}

export async function removeMember(token: string, memberId: string): Promise<Result> {
  const result = await asMember(token, (db, actor) => store.removeMember(db, actor, memberId));
  refresh();
  return result;
}

export async function changeCurrency(token: string, currency: string): Promise<Result> {
  const result = await asMember(token, (db, actor) => store.changeCurrency(db, actor, currency));
  refresh();
  return result;
}

export async function replaceLink(token: string): Promise<Result<string>> {
  return asMember(token, async (db, actor) => {
    const newToken = await store.replaceLink(db, actor);
    await rememberTrip({ ...actor, token: newToken }, token);
    return newToken;
  });
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addMember, changeCurrency, removeMember, replaceLink } from "@/app/actions";
import type { Currency } from "@/lib/money";
import { CurrencyOptions } from "./currency-options";
import { ErrorNote } from "./ui";
import { useAction } from "./use-action";

export function AddPerson({ token }: { token: string }) {
  const { pending, error, run } = useAction();
  const [name, setName] = useState("");
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addMember(token, name), () => setName(""));
      }}
    >
      <div className="flex gap-2">
        <input aria-label="Name of person to add" className="field" placeholder="Add someone" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <button className="btn btn-plain" disabled={pending}>Add</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function RemovePerson({ token, id, name, isMe }: { token: string; id: string; name: string; isMe: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <span className="shrink-0 text-right">
      <button className="btn btn-plain" aria-label={isMe ? "Leave trip" : `Remove ${name}`} disabled={pending} onClick={() => run(() => removeMember(token, id))}>
        {isMe ? "Leave" : "Remove"}
      </button>
      {error && <span role="alert" className="block text-sm text-owe">{error}</span>}
    </span>
  );
}

export function ChangeCurrency({ token, currency }: { token: string; currency: Currency }) {
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-2">
      <select aria-label="Currency" className="field" value={currency} disabled={pending} onChange={(e) => {
        const next = e.target.value;
        run(() => changeCurrency(token, next));
      }}>
        <CurrencyOptions />
      </select>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

export function ReplaceLink({ token }: { token: string }) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button className="btn btn-plain" onClick={() => setAsking(true)}>Replace link</button>;
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          className="btn btn-main"
          disabled={pending}
          onClick={() => run(() => replaceLink(token), (next) => router.replace(`/t/${next}/people`))}
        >
          {pending ? "Replacing…" : "Yes, replace it"}
        </button>
        <button className="btn btn-plain" disabled={pending} onClick={() => setAsking(false)}>Keep it</button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

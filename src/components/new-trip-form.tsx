"use client";

import { useRouter } from "next/navigation";
import { createTrip } from "@/app/actions";
import type { Currency } from "@/lib/money";
import { CurrencyOptions } from "./currency-options";
import { ErrorNote } from "./ui";
import { useAction } from "./use-action";

export function NewTripForm({ needsCode }: { needsCode: boolean }) {
  const router = useRouter();
  const { pending, error, run } = useAction();

  function submit(form: FormData) {
    const text = (name: string) => String(form.get(name));
    const input = {
      name: text("name"),
      currency: text("currency") as Currency,
      yourName: text("yourName"),
      others: text("others").split(/[\n,]/).filter((n) => n.trim()),
    };
    const code = needsCode ? text("code") : "";
    run(() => createTrip(input, code), (token) => router.replace(`/t/${token}`));
  }
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
    >
      <div>
        <label htmlFor="name" className="label">Trip name</label>
        <input id="name" name="name" className="field" required maxLength={60} placeholder="Lisbon weekend" autoComplete="off" />
      </div>
      <div>
        <label htmlFor="currency" className="label">Currency</label>
        <select id="currency" name="currency" className="field" defaultValue="" required>
          <option value="" disabled>Pick one</option>
          <CurrencyOptions />
        </select>
        <p className="mt-1 text-soft">Used for every expense. It can&apos;t change once you add one.</p>
      </div>
      <div>
        <label htmlFor="yourName" className="label">Your name</label>
        <input id="yourName" name="yourName" className="field" required maxLength={40} autoComplete="given-name" />
      </div>
      <div>
        <label htmlFor="others" className="label">Who else is going?</label>
        <textarea id="others" name="others" className="field min-h-24 py-2" placeholder="Ben, Chloe, Dan" autoComplete="off" />
        <p className="mt-1 text-soft">Optional. Friends can also add themselves from the link.</p>
      </div>
      {needsCode && (
        <div>
          <label htmlFor="code" className="label">Trip code</label>
          <input id="code" name="code" className="field" required maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <p className="mt-1 text-soft">Only needed to start a trip. Friends joining from your link won&apos;t be asked for it.</p>
        </div>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button className="btn btn-main w-full" disabled={pending}>
        {pending ? "Creating…" : "Create trip"}
      </button>
    </form>
  );
}

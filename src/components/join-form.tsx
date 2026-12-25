"use client";

import { useRouter } from "next/navigation";
import { joinAsExisting, joinAsNew } from "@/app/actions";
import { ErrorNote } from "./ui";
import { useAction } from "./use-action";

type Props = { token: string; people: { id: string; name: string }[]; currentId: string | null };

export function JoinForm({ token, people, currentId }: Props) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  const enter = () => {
    router.replace(`/t/${token}`);
    router.refresh();
  };
  return (
    <>
      <section>
        <h2 className="text-lg font-extrabold">Who are you?</h2>
        <p className="mb-3 text-soft">This device will remember. You can switch later under People.</p>
        <ul className="rows">
          {people.map((p) => (
            <li key={p.id}>
              <button
                className="flex min-h-14 w-full items-center justify-between gap-3 text-left text-lg font-semibold break-words"
                disabled={pending}
                onClick={() => run(() => joinAsExisting(token, p.id), enter)}
              >
                {p.name}
                {p.id === currentId && <span className="text-base font-normal text-soft">You now</span>}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <ErrorNote>{error}</ErrorNote>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("name"));
          run(() => joinAsNew(token, name), enter);
        }}
      >
        <label htmlFor="name" className="label">Not on the list?</label>
        <div className="flex gap-2">
          <input id="name" name="name" className="field" placeholder="Your name" required maxLength={40} autoComplete="given-name" />
          <button className="btn btn-main" disabled={pending}>Join</button>
        </div>
      </form>
    </>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "./ui";

export function PasteLink() {
  const router = useRouter();
  const [error, setError] = useState(false);

  function open(form: FormData) {
    const token = /\/t\/([\w-]{22})(?![\w-])/.exec(String(form.get("link")))?.[1];
    setError(!token);
    if (token) router.push(`/t/${token}`);
  }
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        open(new FormData(e.currentTarget));
      }}
    >
      <label htmlFor="link" className="label">
        Got a trip link?
      </label>
      <div className="flex gap-2">
        <input id="link" name="link" className="field" placeholder="Paste it here" autoComplete="off" inputMode="url" />
        <button className="btn btn-plain">Open</button>
      </div>
      <ErrorNote>{error && "That doesn't look like a trip link. Copy the whole link from your chat."}</ErrorNote>
    </form>
  );
}

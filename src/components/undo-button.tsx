"use client";

import { undo } from "@/app/actions";
import { useAction } from "./use-action";

export function UndoButton({ token, activityId }: { token: string; activityId: number }) {
  const { pending, error, run } = useAction();
  return (
    <span className="max-w-40 shrink-0 text-right">
      <button className="btn btn-plain" disabled={pending} onClick={() => run(() => undo(token, activityId))}>
        {pending ? "Undoing…" : "Undo"}
      </button>
      {error && <span role="alert" className="block text-sm text-owe">{error}</span>}
    </span>
  );
}

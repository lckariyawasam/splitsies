"use client";

import { useState, useTransition } from "react";
import type { Result } from "@/app/actions";

/** Runs a Server Action, tracking progress and turning a dropped connection into a message. */
export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run<T>(action: () => Promise<Result<T>>, onDone?: (data: T) => void) {
    startTransition(async () => {
      let result: Result<T>;
      try {
        result = await action();
      } catch {
        result = {
          ok: false,
          error: "Couldn't reach the server. Check your connection and try again. What you typed is still here.",
        };
      }
      startTransition(() => {
        setError(result.ok ? null : result.error);
        if (result.ok) onDone?.(result.data);
      });
    });
  }
  return { pending, error, setError, run };
}

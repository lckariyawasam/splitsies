"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Dates that depend on the phone's time zone are blank until the page is running on it. */
function useOnPhone(read: () => string): string {
  return useSyncExternalStore(never, read, () => "");
}

export function LocalTime({ ms }: { ms: number }) {
  const text = useOnPhone(() =>
    new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  );
  return <time dateTime={new Date(ms).toISOString()}>{text}</time>;
}

/** Today as YYYY-MM-DD where the phone is. */
export function useToday(): string {
  return useOnPhone(() => {
    const d = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  });
}

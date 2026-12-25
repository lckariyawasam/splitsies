"use client";

import { useState, useSyncExternalStore } from "react";

export function InviteLink({ token, tripName }: { token: string; tripName: string }) {
  const origin = useSyncExternalStore(() => () => {}, () => window.location.origin, () => "");
  const [copied, setCopied] = useState(false);
  const url = `${origin}/t/${token}`;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: tripName, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      // They closed the share sheet, or copying is blocked. The link is on screen to copy by hand.
    }
  }
  return (
    <div className="flex gap-2">
      <input
        aria-label="Trip link"
        className="field text-soft"
        readOnly
        value={origin && url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button className="btn btn-main" onClick={share}>
        {copied ? "Copied" : "Share"}
      </button>
    </div>
  );
}

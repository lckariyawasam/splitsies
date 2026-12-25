"use client";

import { Header, Main } from "@/components/ui";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <Header title="That didn't load" />
      <Main>
        <p>Check your connection, then try again. Everything already saved is safe.</p>
        <button className="btn btn-main" onClick={() => retry()}>
          Try again
        </button>
      </Main>
    </>
  );
}

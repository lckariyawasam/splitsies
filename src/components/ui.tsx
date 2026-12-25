import Link from "next/link";

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-panel px-3 py-2 font-semibold text-owe">
      {children}
    </p>
  );
}

/** The blue bar at the top of every page. */
export function Header({ title, back, children }: { title: string; back?: string; children?: React.ReactNode }) {
  return (
    <header className="bg-brand pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto max-w-xl px-4">
        <div className="flex min-h-16 items-center gap-1 py-2">
          {back && (
            <Link href={back} aria-label="Back" className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          )}
          <h1 className="min-w-0 text-2xl leading-tight font-extrabold break-words">{title}</h1>
        </div>
        {children}
      </div>
    </header>
  );
}

export function Main({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-xl space-y-8 px-4 pt-6 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">{children}</main>;
}

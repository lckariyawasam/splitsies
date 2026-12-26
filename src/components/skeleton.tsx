"use client";

import { useParams, usePathname } from "next/navigation";
import { Header, Main } from "./ui";

/*
 * Grey shapes that stand in for a page while it loads. They match the size of the
 * real content, so little moves when it arrives.
 */

function Bar({ className }: { className: string }) {
  return <div className={`max-w-full bg-line ${className.includes("rounded") ? "" : "rounded-md"} ${className}`} />;
}

/** Fades in after a moment, so a page that loads quickly doesn't flash grey. */
function Skeleton({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Loading…</span>
      <div aria-hidden className={`skeleton ${className ?? ""}`}>{children}</div>
    </div>
  );
}

const WIDTHS = ["w-36", "w-24", "w-44", "w-28"];

type RowsProps = { count: number; height: string; twoLines?: boolean; end?: string };

function Rows({ count, height, twoLines, end }: RowsProps) {
  return (
    <div className="rows">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`flex items-center justify-between gap-3 ${height}`}>
          <div className="min-w-0 space-y-2">
            <Bar className={`h-4 ${WIDTHS[i % WIDTHS.length]}`} />
            {twoLines && <Bar className="h-3 w-28" />}
          </div>
          {end && <Bar className={`shrink-0 ${end}`} />}
        </div>
      ))}
    </div>
  );
}

function TextLines({ count }: { count: number }) {
  return (
    <div className="mb-4 space-y-2">
      {Array.from({ length: count }, (_, i) => (
        <Bar key={i} className={`h-4 ${count > 1 && i === count - 1 ? "w-20" : "w-72"}`} />
      ))}
    </div>
  );
}

export function TripListSkeleton({ count }: { count: number }) {
  return (
    <Skeleton>
      <Bar className="mt-1 mb-3 h-5 w-24" />
      <Rows count={count} height="h-17" twoLines />
    </Skeleton>
  );
}

function ExpensesSkeleton() {
  return (
    <Skeleton className="space-y-8">
      <div>
        <Bar className="mt-1 mb-3 h-4 w-24" />
        <Bar className="h-9 w-40" />
      </div>
      <div>
        <Bar className="mt-1 mb-3 h-5 w-24" />
        <Rows count={3} height="h-11" end="h-4 w-28" />
      </div>
      <div>
        <Bar className="mt-1 mb-3 h-5 w-24" />
        <Rows count={4} height="h-16" twoLines end="h-4 w-16" />
      </div>
    </Skeleton>
  );
}

function SettleSkeleton() {
  return (
    <Skeleton>
      <Bar className="mt-1 mb-4 h-5 w-36" />
      <TextLines count={3} />
      <Rows count={2} height="h-30" twoLines end="h-11 w-28 rounded-full" />
    </Skeleton>
  );
}

function HistorySkeleton() {
  return (
    <Skeleton>
      <Bar className="mt-1 mb-2 h-5 w-36" />
      <TextLines count={1} />
      <Rows count={5} height="h-17" twoLines end="h-11 w-20 rounded-full" />
    </Skeleton>
  );
}

function PeopleSkeleton() {
  return (
    <Skeleton className="space-y-8">
      <div>
        <Bar className="mt-1 mb-2 h-5 w-20" />
        <TextLines count={2} />
        <Bar className="h-12 w-full" />
      </div>
      <div>
        <Bar className="mt-1 mb-4 h-5 w-20" />
        <Rows count={4} height="h-14" end="h-4 w-28" />
      </div>
    </Skeleton>
  );
}

/** The shape of whichever trip tab is opening. */
export function TabSkeleton() {
  const pathname = usePathname();
  if (pathname.endsWith("/settle")) return <SettleSkeleton />;
  if (pathname.endsWith("/history")) return <HistorySkeleton />;
  if (pathname.endsWith("/people")) return <PeopleSkeleton />;
  return <ExpensesSkeleton />;
}

/** The add and edit expense pages. The title and back button are real, so you can leave at once. */
export function ExpenseFormSkeleton({ title }: { title: string }) {
  const { token } = useParams<{ token: string }>();
  return (
    <>
      <Header title={title} back={`/t/${token}`} />
      <Main>
        <Skeleton className="space-y-5">
          <Field height="h-12" />
          <Field height="h-14" />
          <div className="grid grid-cols-2 gap-3">
            <Field height="h-12" />
            <Field height="h-12" />
          </div>
          <div>
            <Field height="h-13" />
            <div className="mt-3"><Rows count={4} height="h-14" end="h-4 w-16" /></div>
          </div>
        </Skeleton>
      </Main>
    </>
  );
}

function Field({ height }: { height: string }) {
  return (
    <div>
      <Bar className="mt-1 mb-2 h-4 w-24" />
      <Bar className={`w-full ${height}`} />
    </div>
  );
}

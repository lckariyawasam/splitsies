"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Tabs({ token }: { token: string }) {
  const pathname = usePathname();
  const root = `/t/${token}`;
  const tabs = [
    [root, "Expenses"],
    [`${root}/settle`, "Settle up"],
    [`${root}/history`, "History"],
    [`${root}/people`, "People"],
  ];
  return (
    <nav aria-label="Trip" className="-mx-2 flex justify-between">
      {tabs.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="flex min-h-11 items-center border-b-4 border-transparent px-2 font-semibold whitespace-nowrap aria-[current]:border-sun"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

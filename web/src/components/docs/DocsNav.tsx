"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCS_NAV } from "@/content/docs-nav";

export function DocsNav() {
  const path = usePathname();
  const items = DOCS_NAV.map((s) => (
    <div key={s.title} className="mb-6">
      <p className="eyebrow mb-2">{s.title}</p>
      <ul className="space-y-0.5">
        {s.pages.map((p) => {
          const active = path === p.href || path === p.href.replace(/\/$/, "");
          return (
            <li key={p.href}>
              <Link href={p.href} aria-current={active ? "page" : undefined}
                className={`block rounded-md px-2.5 py-1.5 text-[14px] transition-colors ${active ? "bg-surface-2 font-medium text-fg" : "text-fg-2 hover:text-fg"}`}>
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ));
  return (
    <>
      <details className="mb-6 rounded-xl border border-line bg-surface p-3 lg:hidden">
        <summary className="cursor-pointer text-[14px] font-medium">Documentation menu</summary>
        <div className="mt-4">{items}</div>
      </details>
      <nav aria-label="Documentation" className="sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-y-auto pr-2 lg:block">{items}</nav>
    </>
  );
}

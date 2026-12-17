import Link from "next/link";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/investigations/", label: "Investigations" },
  { href: "/verify/", label: "Verify" },
  { href: "/docs/", label: "Docs" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="wrap flex h-14 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Surety, home">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">Surety</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hidden rounded-md px-3 py-1.5 text-sm text-fg-2 transition-colors hover:text-fg sm:inline-block">
              {n.label}
            </Link>
          ))}
          <ThemeToggle />
          <Link href="/new/" className="btn btn-primary btn-sm">
            New investigation
          </Link>
        </nav>
      </div>
      <nav aria-label="Sections" className="wrap flex gap-1 pb-2 sm:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className="rounded-md px-2 py-1 text-[13px] text-fg-2 hover:text-fg">
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

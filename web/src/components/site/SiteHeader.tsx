import Link from "next/link";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/#investigations", label: "Replays" },
  { href: "/live/", label: "Live" },
  { href: "/method/", label: "Method" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-rule">
      <div className="wrap flex h-14 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 text-ink" aria-label="Surety, home">
          <Logo className="h-6 w-6" />
          <span className="font-serif text-[1.375rem] leading-none tracking-[-0.01em]">Surety</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-4">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="px-1.5 py-2 text-sm text-ink-2 transition-colors hover:text-ink sm:px-2">
              {n.label}
            </Link>
          ))}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}

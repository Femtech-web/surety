import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-rule">
      <div className="wrap grid gap-6 py-10 text-sm text-ink-2 md:grid-cols-[1fr_auto] md:items-end">
        <div className="max-w-xl space-y-2">
          <p className="font-serif text-lg text-ink">Surety</p>
          <p>
            Whole-record investigation and assurance, built on SubQ Savant. Every step is written to a hash-chained journal that
            anyone can re-verify offline.
          </p>
          <p className="font-mono text-xs text-ink-3">web build {process.env.NEXT_PUBLIC_WEB_BUILD}</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link className="link" href="/#investigations">Replays</Link>
          <Link className="link" href="/live/">Live</Link>
          <Link className="link" href="/method/">Method</Link>
        </nav>
      </div>
    </footer>
  );
}

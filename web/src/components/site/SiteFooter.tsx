import Link from "next/link";

const REPO = "https://github.com/Femtech-web/surety";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="wrap flex flex-col gap-4 py-8 text-[13px] text-fg-3 sm:flex-row sm:items-center sm:justify-between">
        <p>
          Surety · built on SubQ Savant · <span className="font-mono">web build {process.env.NEXT_PUBLIC_WEB_BUILD}</span>
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link className="hover:text-fg" href="/investigations/">Investigations</Link>
          <Link className="hover:text-fg" href="/docs/">Docs</Link>
          <Link className="hover:text-fg" href="/docs/api/">API</Link>
          <Link className="hover:text-fg" href="/docs/security/">Security</Link>
          <a className="hover:text-fg" href={REPO}>Source</a>
        </nav>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { DOCS_NAV } from "@/content/docs-nav";
import { CopyButton } from "./CopyButton";

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function DocPage({ eyebrow, title, lead, children }: { eyebrow?: string; title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <article className="min-w-0 max-w-3xl">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1 className="title mt-2 text-[32px] sm:text-[38px]">{title}</h1>
      {lead ? <p className="mt-4 text-[16px] leading-relaxed text-fg-2">{lead}</p> : null}
      <div className="mt-8 space-y-5 text-[15px] leading-relaxed text-fg-2 [&_strong]:text-fg">{children}</div>
      <Pager />
    </article>
  );
}

export function H2({ children, id }: { children: string; id?: string }) {
  const anchor = id ?? slug(children);
  return (
    <h2 id={anchor} className="group scroll-mt-24 pt-6 text-[21px] font-medium tracking-tight text-fg">
      {children}
      <a href={`#${anchor}`} className="ml-2 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100" aria-label={`Link to ${children}`}>#</a>
    </h2>
  );
}

export function H3({ children, id }: { children: string; id?: string }) {
  const anchor = id ?? slug(children);
  return <h3 id={anchor} className="scroll-mt-24 pt-2 text-[16px] font-medium text-fg">{children}</h3>;
}

export function Code({ children, label }: { children: string; label?: string }) {
  const text = children.replace(/\n$/, "");
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface-2">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[11px] text-fg-3">{label ?? ""}</span>
        <CopyButton text={text} />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-fg"><code>{text}</code></pre>
    </div>
  );
}

export function C({ children }: { children: React.ReactNode }) {
  return <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-fg">{children}</code>;
}

export function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  return (
    <div className={`rounded-xl border px-4 py-3 text-[14px] ${tone === "warn" ? "border-warn/40 bg-warn-wash" : "border-line bg-surface"}`}>{children}</div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
        <thead className="bg-surface-2 text-fg-2">
          <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line bg-surface">
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-2 align-top text-fg-2">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-fg-3">{children}</ul>;
}

function Pager() {
  const flat = DOCS_NAV.flatMap((s) => s.pages);
  return (
    <nav aria-label="Pages" className="mt-14 flex flex-wrap justify-between gap-3 border-t border-line pt-6 text-[14px]">
      <Link href="/docs/" className="text-fg-3 hover:text-fg">All documentation</Link>
      <span className="text-fg-3">{flat.length} pages</span>
    </nav>
  );
}

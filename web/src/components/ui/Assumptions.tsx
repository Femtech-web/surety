/** Shown wherever an estimate is shown: every estimate depends on these. */
export function Assumptions({ items, className = "" }: { items: readonly string[] | null; className?: string }) {
  return (
    <details className={`group border-t border-rule pt-3 text-sm ${className}`}>
      <summary className="flex items-center justify-between gap-3 text-ink-2 marker:content-none hover:text-ink">
        <span>
          Assumptions behind every estimate{items ? ` (${items.length})` : ""}
        </span>
        <span aria-hidden="true" className="font-mono text-xs text-ink-3 transition-transform group-open:rotate-45">+</span>
      </summary>
      {items ? (
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-2 marker:font-mono marker:text-xs marker:text-ink-3">
          {items.map((a) => (
            <li key={a} className="pl-1">{a}</li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-ink-3">The assumptions arrive with the investigation report.</p>
      )}
      <p className="mt-3 text-ink-3">An estimate is not a guarantee. An item that every method used cannot see lies outside every bound.</p>
    </details>
  );
}

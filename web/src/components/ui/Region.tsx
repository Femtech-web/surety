/** A titled region of a page: a hairline, a small label, an optional serif title. */
export function Region({
  id, label, title, aside, children, className = "",
}: {
  id?: string;
  label: string;
  title?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section id={id} aria-labelledby={headingId} className={`min-w-0 border-t border-ink pt-4 ${className}`}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id={headingId} className="label">{label}</h2>
          {title ? <p className="mt-2 font-serif text-[1.5rem] leading-tight text-ink sm:text-[1.75rem]">{title}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

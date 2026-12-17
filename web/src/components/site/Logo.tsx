/** The mark: a single arc joining two passages far apart on one record. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M4 17 Q12 1.5 20 17" fill="none" stroke="var(--supported)" strokeWidth="1.75" />
      <path d="M2 17.5 H22" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

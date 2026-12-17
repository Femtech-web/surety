/** Two passages joined by an arc over a record: the shape of a finding Surety checks. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="var(--fg)" />
      <path d="M6 16.5 Q12 3.5 18 16.5" fill="none" stroke="var(--bg)" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4.5 18.5 H19.5" stroke="var(--bg)" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
      <circle cx="6" cy="16.5" r="1.6" fill="var(--bg)" />
      <circle cx="18" cy="16.5" r="1.6" fill="var(--bg)" />
    </svg>
  );
}

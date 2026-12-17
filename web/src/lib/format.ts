const integer = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });

export function formatInt(n: number): string {
  return integer.format(n);
}

/** A count rounded the way the engine's messages round it (Python's half-to-even), so "up to 2" agrees everywhere. */
export function formatCount(x: number): string {
  const r = Math.round(x);
  const even = Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
  return integer.format(even);
}

/** Costs exactly as recorded, to at most four decimal places. */
export function formatUsd(n: number): string {
  return usd.format(n);
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${trim(n / 1_000_000, 2)}M`;
  if (n >= 10_000) return `${trim(n / 1_000, 0)}K`;
  if (n >= 1_000) return `${trim(n / 1_000, 1)}K`;
  return integer.format(n);
}

export function formatDecimal(n: number, digits = 1): string {
  return trim(n, digits);
}

function trim(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${m} min ${String(r).padStart(2, "0")} s`;
}

/** Elapsed recorded time as a clock offset, e.g. "+12:04" or "+1:02:09". */
export function formatOffset(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `+${h > 0 ? `${h}:` : ""}${mm}:${String(r).padStart(2, "0")}`;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
});

export function formatRecordedAt(unixSeconds: number): string {
  return `${dateFmt.format(new Date(unixSeconds * 1000))} UTC`;
}

export function formatPercent(x: number): string {
  return `${trim(x * 100, 1)}%`;
}

export function shortHash(h: string, n = 12): string {
  return h.slice(0, n);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatInt(n)} ${n === 1 ? one : many}`;
}

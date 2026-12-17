import type { Excerpts } from "./contract";
import { tokenAt, type CorpusLayout } from "./corpus";
import type { Item } from "./investigation";
import { STATUS_ORDER } from "./vocabulary";

export const CONTEXT_WINDOW = 128_000;

export type Placed =
  | { kind: "arc"; item: Item; x1: number; x2: number; height: number; distance: number }
  | { kind: "mark"; item: Item; x: number; level: number };

/** Draw order: open and failed findings underneath, supported findings on top. */
const PAINT = [...STATUS_ORDER].reverse();

/**
 * Places every finding on a record drawn `width` wide. Two-anchor findings become arcs whose height grows with the
 * distance between the passages; single-anchor findings become marks, stacked when they would collide.
 */
export function placeItems(items: readonly Item[], layout: CorpusLayout, excerpts: Excerpts | null, width: number, maxArc: number): Placed[] {
  const scale = width / Math.max(1, layout.tokens);
  const placed: Placed[] = [];
  const marks: { item: Item; x: number }[] = [];
  for (const item of items) {
    const xs = item.anchors
      .map((a) => tokenAt(layout, excerpts, a))
      .filter((t): t is number => t !== null)
      .sort((a, b) => a - b);
    if (xs.length === 0) continue;
    const first = xs[0]!;
    const last = xs[xs.length - 1]!;
    if (xs.length === 1 || item.anchors.length === 1) {
      marks.push({ item, x: first * scale });
      continue;
    }
    const x1 = first * scale;
    const x2 = last * scale;
    const height = Math.min(maxArc, 10 + ((x2 - x1) / Math.max(1, width)) * (maxArc - 10));
    placed.push({ kind: "arc", item, x1, x2, height, distance: last - first });
  }
  const levels: number[] = [];
  for (const m of marks.sort((a, b) => a.x - b.x)) {
    let level = levels.findIndex((lastX) => m.x - lastX >= 9);
    if (level < 0) level = levels.length;
    levels[level] = m.x;
    placed.push({ kind: "mark", item: m.item, x: m.x, level: Math.min(level, 5) });
  }
  return placed.sort((a, b) => PAINT.indexOf(a.item.status) - PAINT.indexOf(b.item.status));
}

export function arcPath(x1: number, x2: number, base: number, height: number): string {
  return `M${x1.toFixed(1)} ${base} Q${((x1 + x2) / 2).toFixed(1)} ${(base - 2 * height).toFixed(1)} ${x2.toFixed(1)} ${base}`;
}

/** Token offsets of each 128K-token boundary inside the record. */
export function windowBoundaries(tokens: number): number[] {
  const out: number[] = [];
  for (let t = CONTEXT_WINDOW; t < tokens; t += CONTEXT_WINDOW) out.push(t);
  return out;
}

/** The token distance between the two passages of the farthest supported two-anchor finding. */
export function farthestSupported(items: readonly Item[], layout: CorpusLayout, excerpts: Excerpts | null): number | null {
  let best: number | null = null;
  for (const item of items) {
    if (item.status !== "supported" || item.anchors.length < 2) continue;
    const xs = item.anchors.map((a) => tokenAt(layout, excerpts, a)).filter((t): t is number => t !== null);
    if (xs.length < 2) continue;
    const d = Math.max(...xs) - Math.min(...xs);
    if (best === null || d > best) best = d;
  }
  return best;
}

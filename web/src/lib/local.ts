"use client";

import { useSyncExternalStore } from "react";

/* Per-browser state: review decisions and the investigations started here. Storage can be unavailable (private
 * windows, blocked site data), so every access is guarded and the page works without it. */

const EVENT = "surety-local-change";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* unavailable storage: the change lasts for this page only */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const cache = new Map<string, { raw: string | null; value: unknown }>();

/** A stable snapshot per key, so React only re-renders when the stored value changes. */
function snapshot<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    raw = null;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  const value = raw ? read(key, fallback) : fallback;
  cache.set(key, { raw, value });
  return value;
}

/* ---------------------------------------------------------------- review decisions */

export type Decision = "accepted" | "rejected" | "follow_up";
export type Review = { decision: Decision; note: string; at: string };
export type Reviews = Record<string, Review>;

const EMPTY: Reviews = {};
const reviewKey = (investigation: string) => `surety-review:${investigation}`;

export function useReviews(investigation: string): Reviews {
  return useSyncExternalStore(subscribe, () => snapshot(reviewKey(investigation), EMPTY), () => EMPTY);
}

export function setReview(investigation: string, item: string, review: Review | null): void {
  const all = { ...read<Reviews>(reviewKey(investigation), {}) };
  if (review) all[item] = review;
  else delete all[item];
  write(reviewKey(investigation), all);
}

/* ---------------------------------------------------------------- investigations started in this browser */

export type Started = { id: string; record: string; task: "contradictions" | "change_impact"; objective: string; at: string };
const HISTORY = "surety-history";
const NONE: Started[] = [];

export function useHistory(): Started[] {
  return useSyncExternalStore(subscribe, () => snapshot(HISTORY, NONE), () => NONE);
}

export function remember(entry: Started): void {
  const all = read<Started[]>(HISTORY, []).filter((e) => e.id !== entry.id);
  write(HISTORY, [entry, ...all].slice(0, 50));
}

export function forget(id: string): void {
  write(HISTORY, read<Started[]>(HISTORY, []).filter((e) => e.id !== id));
}

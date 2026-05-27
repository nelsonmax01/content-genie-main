import type { Row } from "./types";

export type RowDiff = {
  added: number;
  removed: number;
  changed: number;
  unchanged: number;
};

function rowSignature(r: Row): string {
  const keys = Object.keys(r).filter((k) => k !== "__id").sort();
  return keys.map((k) => `${k}=${r[k]}`).join("");
}

/**
 * Diff rows by a key column (best for sheets with a natural ID like Title).
 * Falls back to positional diff if keyCol is missing or non-unique.
 */
export function diffRows(prev: Row[], next: Row[], keyCol: string | null): RowDiff {
  if (keyCol && hasUniqueKeys(prev, keyCol) && hasUniqueKeys(next, keyCol)) {
    return diffByKey(prev, next, keyCol);
  }
  return diffBySignature(prev, next);
}

function hasUniqueKeys(rows: Row[], col: string): boolean {
  const seen = new Set<string>();
  for (const r of rows) {
    const v = r[col];
    if (!v) return false;
    if (seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}

function diffByKey(prev: Row[], next: Row[], col: string): RowDiff {
  const prevMap = new Map(prev.map((r) => [r[col], r] as const));
  const nextMap = new Map(next.map((r) => [r[col], r] as const));
  let added = 0;
  let removed = 0;
  let changed = 0;
  let unchanged = 0;
  for (const [k, n] of nextMap) {
    const p = prevMap.get(k);
    if (!p) added++;
    else if (rowSignature(p) !== rowSignature(n)) changed++;
    else unchanged++;
  }
  for (const k of prevMap.keys()) {
    if (!nextMap.has(k)) removed++;
  }
  return { added, removed, changed, unchanged };
}

function diffBySignature(prev: Row[], next: Row[]): RowDiff {
  const prevSigs = new Set(prev.map(rowSignature));
  const nextSigs = new Set(next.map(rowSignature));
  let added = 0;
  let removed = 0;
  for (const s of nextSigs) if (!prevSigs.has(s)) added++;
  for (const s of prevSigs) if (!nextSigs.has(s)) removed++;
  // Without keys we can't tell "changed" from "added+removed", so attribute all to add/remove.
  const unchanged = next.length - added;
  return { added, removed, changed: 0, unchanged };
}

export function formatDiff(d: RowDiff): string {
  const parts: string[] = [];
  if (d.added) parts.push(`+${d.added} new`);
  if (d.removed) parts.push(`-${d.removed} removed`);
  if (d.changed) parts.push(`~${d.changed} changed`);
  if (parts.length === 0) return "No changes";
  return parts.join(", ");
}

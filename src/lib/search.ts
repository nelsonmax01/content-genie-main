import Fuse from "fuse.js";
import type { Row, ColumnMap } from "./types";

export function buildIndex(rows: Row[], map: ColumnMap, extraColumns: string[]) {
  const keys: { name: string; weight: number }[] = [];
  if (map.articleTitle) keys.push({ name: map.articleTitle, weight: 1 });
  if (map.exhaustiveTitle) keys.push({ name: map.exhaustiveTitle, weight: 0.9 });
  if (map.primaryKeyword) keys.push({ name: map.primaryKeyword, weight: 0.8 });
  if (map.secondaryKeyword) keys.push({ name: map.secondaryKeyword, weight: 0.6 });
  if (map.description) keys.push({ name: map.description, weight: 0.3 });
  for (const c of extraColumns) {
    if (!keys.find((k) => k.name === c)) keys.push({ name: c, weight: 0.2 });
  }
  return new Fuse(rows, {
    keys,
    threshold: 0.35,
    ignoreLocation: true,
    minMatchCharLength: 2,
    includeScore: true,
  });
}

export function search(fuse: Fuse<Row>, q: string, limit = 100): Row[] {
  if (!q.trim()) return [];
  return fuse.search(q, { limit }).map((r) => r.item);
}

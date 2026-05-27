import { get, set, del } from "idb-keyval";

const PREFIX = "cw:sheet-csv:";

function key(sheetId: string, gid: string, range?: string) {
  return `${PREFIX}${sheetId}:${gid}:${range ?? ""}`;
}

export type CachedSheet = {
  csvText: string;
  fetchedAt: number;
};

export async function getCachedSheet(
  sheetId: string,
  gid: string,
  range?: string
): Promise<CachedSheet | null> {
  return (await get<CachedSheet>(key(sheetId, gid, range))) ?? null;
}

export async function setCachedSheet(
  sheetId: string,
  gid: string,
  range: string | undefined,
  csvText: string
): Promise<void> {
  await set(key(sheetId, gid, range), { csvText, fetchedAt: Date.now() });
}

export async function clearCachedSheet(
  sheetId: string,
  gid: string,
  range?: string
): Promise<void> {
  await del(key(sheetId, gid, range));
}

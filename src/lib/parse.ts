import Papa from "papaparse";
import * as XLSX from "xlsx";
import type { Row } from "./types";

export type ParsedFile = {
  columns: string[];
  rows: Row[];
};

export type GoogleSheetMeta = {
  sheetId: string;
  gid: string;
  range?: string;
  csvUrl: string;
};

function normalizeRows(records: Record<string, unknown>[]): ParsedFile {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    for (const k of Object.keys(r)) {
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
    }
  }
  const rows: Row[] = records.map((r, i) => {
    const out: Row = { __id: String(i) } as Row;
    for (const c of columns) {
      const v = r[c];
      out[c] = v == null ? "" : String(v);
    }
    return out;
  });
  return { columns, rows };
}

export function parseCsvText(text: string): ParsedFile {
  const res = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  return normalizeRows(res.data);
}

export function buildSheetCsvUrl(sheetId: string, gid: string, range?: string): string {
  let url = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
  if (range && range.trim()) {
    url += `&range=${encodeURIComponent(range.trim())}`;
  }
  return url;
}

export function parseGoogleSheetsUrl(url: string): GoogleSheetMeta | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return null;
  const sheetId = idMatch[1];
  const gidMatch =
    trimmed.match(/[#&?]gid=([0-9]+)/) ?? trimmed.match(/\/gid=([0-9]+)/);
  const gid = gidMatch ? gidMatch[1] : "0";
  const rangeMatch = trimmed.match(/[#&?]range=([A-Za-z0-9:]+)/);
  const range = rangeMatch ? rangeMatch[1] : undefined;
  return {
    sheetId,
    gid,
    range,
    csvUrl: buildSheetCsvUrl(sheetId, gid, range),
  };
}

function looksLikeAuthHtml(text: string, contentType: string): boolean {
  return (
    contentType.includes("text/html") ||
    text.startsWith("<!DOCTYPE") ||
    text.startsWith("<html")
  );
}

async function fetchCsv(csvUrl: string): Promise<string> {
  // Try direct first.
  try {
    const res = await fetch(csvUrl, { redirect: "follow" });
    if (res.ok) {
      const contentType = res.headers.get("content-type") ?? "";
      const text = await res.text();
      if (!looksLikeAuthHtml(text, contentType)) return text;
    }
  } catch {
    // network/CORS — fall through to proxy
  }
  // Proxy fallback (same-origin server route).
  const proxied = await fetch(`/api/sheet-proxy?url=${encodeURIComponent(csvUrl)}`);
  if (!proxied.ok) {
    throw new Error(
      `Failed to fetch sheet (HTTP ${proxied.status}). Make sure the sheet is shared as "Anyone with the link → Viewer".`
    );
  }
  const contentType = proxied.headers.get("content-type") ?? "";
  const text = await proxied.text();
  if (looksLikeAuthHtml(text, contentType)) {
    throw new Error(
      'Sheet is not public. Share it as "Anyone with the link → Viewer".'
    );
  }
  return text;
}

export async function fetchGoogleSheetByMeta(meta: {
  sheetId: string;
  gid: string;
  range?: string;
}): Promise<{ csvText: string; parsed: ParsedFile }> {
  const csvUrl = buildSheetCsvUrl(meta.sheetId, meta.gid, meta.range);
  const csvText = await fetchCsv(csvUrl);
  return { csvText, parsed: parseCsvText(csvText) };
}

export async function fetchGoogleSheet(url: string): Promise<ParsedFile> {
  const meta = parseGoogleSheetsUrl(url);
  if (!meta) throw new Error("Not a valid Google Sheets URL");
  const { parsed } = await fetchGoogleSheetByMeta(meta);
  return parsed;
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".tsv") || file.type === "text/csv") {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: true,
        complete: (res) => resolve(normalizeRows(res.data)),
        error: reject,
      });
    });
  }
  // xlsx / xls
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  return normalizeRows(json);
}

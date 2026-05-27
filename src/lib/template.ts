import type { Row, ColumnMap, Template } from "./types";
import { FIELD_LABELS, FIELD_KEYS } from "./types";

/**
 * Render a template body. {{Column Name}} placeholders are replaced with
 * the row's value. Field labels (Article Title, etc.) also resolve through
 * the column map so the default template works regardless of source column names.
 */
export function renderTemplate(tpl: Template, row: Row, map: ColumnMap): string {
  return tpl.body.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, name: string) => {
    const trimmed = name.trim();
    // Match by field label (Article Title -> map.articleTitle -> column name)
    for (const key of FIELD_KEYS) {
      if (FIELD_LABELS[key].toLowerCase() === trimmed.toLowerCase()) {
        const col = map[key];
        return col ? row[col] ?? "" : "";
      }
    }
    // Otherwise treat as a literal column name
    return row[trimmed] ?? "";
  });
}

export function renderBulk(rows: Row[], tpl: Template, map: ColumnMap): string {
  return rows.map((r) => renderTemplate(tpl, r, map)).join("\n\n---\n\n");
}

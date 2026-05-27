export type Row = Record<string, string> & { __id: string };

export type FieldKey =
  | "articleTitle"
  | "exhaustiveTitle"
  | "primaryKeyword"
  | "secondaryKeyword"
  | "description";

export type ColumnMap = Record<FieldKey, string | null>;

export const FIELD_LABELS: Record<FieldKey, string> = {
  articleTitle: "Article Title",
  exhaustiveTitle: "Exhaustive Title",
  primaryKeyword: "Primary Keyword",
  secondaryKeyword: "Secondary Keyword",
  description: "Description",
};

export const FIELD_KEYS: FieldKey[] = [
  "articleTitle",
  "exhaustiveTitle",
  "primaryKeyword",
  "secondaryKeyword",
  "description",
];

export type Template = {
  id: string;
  name: string;
  body: string; // uses {{Column Name}} placeholders
};

export type SheetTab = {
  gid: string;
  name: string; // user-editable
  range?: string; // e.g. "A1:F500"
};

export type DatasetSource =
  | { type: "file" }
  | {
      type: "gsheet";
      sheetId: string;
      activeGid: string;
      tabs: SheetTab[];
      originalUrl: string;
    };

export type Dataset = {
  name: string;
  uploadedAt: number;
  columns: string[];
  rows: Row[];
  columnMap: ColumnMap;
  source?: DatasetSource;
};

export type Settings = {
  autoCopy: boolean;
  filterColumns: string[]; // columns to expose as filter dropdowns
  autoSyncMinutes?: number; // 0 / undefined = off
};

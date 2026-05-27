import { get, set, del } from "idb-keyval";
import type { Dataset, Settings, Template, ColumnMap, FieldKey } from "./types";
import { FIELD_LABELS } from "./types";

const DATASET_KEY = "cw:dataset";
const TEMPLATES_KEY = "cw:templates";
const SETTINGS_KEY = "cw:settings";

export const DEFAULT_TEMPLATE_ID = "default";

export const defaultTemplate: Template = {
  id: DEFAULT_TEMPLATE_ID,
  name: "Default (5-field)",
  body: [
    "Article Title: {{Article Title}}",
    "",
    "Exhaustive Title: {{Exhaustive Title}}",
    "",
    "Primary Keyword: {{Primary Keyword}}",
    "",
    "Secondary Keyword: {{Secondary Keyword}}",
    "",
    "Description: {{Description}}",
  ].join("\n"),
};

export const builtinTemplates: Template[] = [
  defaultTemplate,
  {
    id: "title-only",
    name: "Title only",
    body: "{{Article Title}}",
  },
  {
    id: "keywords-only",
    name: "Keywords only",
    body: "Primary: {{Primary Keyword}}\nSecondary: {{Secondary Keyword}}",
  },
  {
    id: "prompt",
    name: "Writing prompt",
    body: "Write an SEO article titled \"{{Article Title}}\".\nPrimary keyword: {{Primary Keyword}}\nSecondary keyword: {{Secondary Keyword}}\nBrief: {{Description}}",
  },
];

export const defaultSettings: Settings = {
  autoCopy: true,
  filterColumns: [],
};

export async function loadDataset(): Promise<Dataset | null> {
  return (await get<Dataset>(DATASET_KEY)) ?? null;
}
export async function saveDataset(ds: Dataset) {
  await set(DATASET_KEY, ds);
}
export async function clearDataset() {
  await del(DATASET_KEY);
}

export async function loadTemplates(): Promise<Template[]> {
  const stored = await get<Template[]>(TEMPLATES_KEY);
  if (!stored || stored.length === 0) return builtinTemplates;
  // Ensure default exists
  const hasDefault = stored.some((t) => t.id === DEFAULT_TEMPLATE_ID);
  return hasDefault ? stored : [defaultTemplate, ...stored];
}
export async function saveTemplates(templates: Template[]) {
  await set(TEMPLATES_KEY, templates);
}

export async function loadSettings(): Promise<Settings> {
  const stored = await get<Settings>(SETTINGS_KEY);
  return { ...defaultSettings, ...(stored ?? {}) };
}
export async function saveSettings(s: Settings) {
  await set(SETTINGS_KEY, s);
}

export function autoDetectColumns(columns: string[]): ColumnMap {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const map: ColumnMap = {
    articleTitle: null,
    exhaustiveTitle: null,
    primaryKeyword: null,
    secondaryKeyword: null,
    description: null,
  };
  const candidates: Record<FieldKey, string[]> = {
    articleTitle: ["articletitle", "title", "articlename", "name"],
    exhaustiveTitle: ["exhaustivetitle", "fulltitle", "longtitle", "seotitle"],
    primaryKeyword: ["primarykeyword", "primary", "mainkeyword", "keyword", "focuskeyword"],
    secondaryKeyword: ["secondarykeyword", "secondary", "secondarykeywords", "relatedkeyword", "lsikeyword"],
    description: ["description", "metadescription", "summary", "brief", "metadesc"],
  };
  for (const key of Object.keys(candidates) as FieldKey[]) {
    const cand = candidates[key];
    const found = columns.find((c) => cand.includes(norm(c)));
    if (found) map[key] = found;
  }
  return map;
}

export { FIELD_LABELS };

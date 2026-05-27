## Goal

A fast, internal, browser-only productivity tool. Upload a content sheet once → search any keyword/title/related term → get the row instantly formatted in the required notepad layout → one-click copy. No backend, no logins, no delays.

## Stack & approach

- TanStack Start (existing template), React, Tailwind, shadcn/ui — dark-mode by default.
- Data lives in `localStorage` (+ IndexedDB fallback via `idb-keyval` if dataset exceeds ~5MB) — survives reloads, no server.
- Parsing: `papaparse` (CSV) + `xlsx` (Excel).
- Search: `fuse.js` for fast fuzzy/partial matching across all text fields with weighted keys (Title > Keywords > Description). Indexed once on data load; sub-50ms for thousands of rows.
- Auto-copy formatted output to clipboard whenever a result is selected (toggle in settings).

## Pages / routes

Single-page app — one route is enough:

- `/` — Main workspace (upload state + search workspace)
- `/settings` — Column mapping, templates, shortcuts reference

## Main workspace layout

```
┌─────────────────────────────────────────────────────────┐
│ Topbar: Logo · Dataset name (N rows) · Re-upload · ⚙   │
├──────────────┬──────────────────────────────────────────┤
│ Search panel │ Notepad output                           │
│              │                                          │
│ [search...]  │ Article Title: ...                       │
│ filters:     │ Exhaustive Title: ...                    │
│  category ▾  │ Primary Keyword: ...                     │
│  status ▾    │ Secondary Keyword: ...                   │
│              │ Description: ...                         │
│ Results list │                                          │
│ ─ row 1 ●    │ [Copy]  [Export]  [Template ▾]           │
│ ─ row 2      │                                          │
│ ─ row 3      │                                          │
└──────────────┴──────────────────────────────────────────┘
```

- Empty state: large drop zone "Drop CSV/XLSX or click to upload".
- Bulk mode toggle → search input becomes textarea (one keyword per line) → output area shows stacked formatted blocks separated by `---`, single "Copy all" button.

## Features in v1

1. **Upload & parse** CSV/XLSX → preview first 5 rows → confirm column mapping (auto-detected by header name, user can override). Required fields map to: Article Title, Exhaustive Title, Primary Keyword, Secondary Keyword, Description. Extra columns are preserved and shown in an "Extra fields" accordion in output.
2. **Instant live search** — fuzzy match as you type; results virtualized (`@tanstack/react-virtual`) so thousands of rows stay smooth. Arrow keys navigate, Enter selects.
3. **Notepad output** — monospace, preserves the exact label/colon/line-break structure.
4. **One-click copy** + auto-copy on select (toggleable). Toast confirms.
5. **Bulk search & bulk copy** — paste many keywords, get all matches formatted and copyable together.
6. **Export** — current result(s) or full filtered set → `.txt`, `.csv`, `.json`.
7. **Reusable templates** — default template ships with the 5-field layout. Users can add more (e.g. SEO brief, prompt template) via a simple `{{Article Title}}` placeholder editor. Stored in localStorage.
8. **Filters** — category / status dropdowns auto-populated from unique values in those columns (if present); combine with search.
9. **Quick actions** — buttons above output: "Copy as prompt", "Copy keywords only", "Copy title only" — driven by templates.
10. **Keyboard shortcuts**:
    - `/` focus search
    - `↑ ↓` navigate results
    - `Enter` select
    - `⌘/Ctrl + C` copy formatted output (when output focused)
    - `⌘/Ctrl + B` toggle bulk mode
    - `⌘/Ctrl + E` export
    - `?` shortcuts cheatsheet modal
11. **Dark mode** by default, light toggle in topbar.
12. **Performance** — index built in a `useMemo`; rebuilt only on data change. Virtualized result list. Debounce-free (Fuse is fast enough), but input updates wrapped in `startTransition` to keep typing snappy on huge datasets.

## Out of scope for v1 (noted for future)

- Multi-user / shared dataset (would require Lovable Cloud + auth — easy to add later without rewriting UI).
- Inline row editing.
- Versioning of templates.

## Technical notes

- New deps: `papaparse`, `xlsx`, `fuse.js`, `idb-keyval`, `@tanstack/react-virtual`.
- Files to add:
  - `src/routes/index.tsx` — workspace
  - `src/routes/settings.tsx` — templates + mapping + shortcuts
  - `src/lib/storage.ts` — load/save dataset, templates, settings
  - `src/lib/parse.ts` — CSV/XLSX → rows + column detection
  - `src/lib/search.ts` — Fuse index factory
  - `src/lib/template.ts` — `{{field}}` renderer + default template
  - `src/components/UploadZone.tsx`
  - `src/components/SearchPanel.tsx`
  - `src/components/ResultList.tsx` (virtualized)
  - `src/components/NotepadOutput.tsx`
  - `src/components/BulkPanel.tsx`
  - `src/components/ShortcutsDialog.tsx`
  - `src/components/TemplateEditor.tsx`
- Dark mode: add `.dark` class to `<html>` on load; toggle via topbar; tokens already exist in `src/styles.css`.

## Done = 

Open app → drop CSV → type "saffron benefits" → row appears formatted, already on clipboard. Switch to bulk → paste 20 keywords → "Copy all" → done.

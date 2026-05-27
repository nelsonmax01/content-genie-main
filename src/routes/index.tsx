import { createFileRoute } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Fuse from "fuse.js";
import { toast } from "sonner";
import {
  Copy,
  Download,
  Keyboard,
  Layers,
  RefreshCw,
  Search,
  Settings2,
  FileText,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { UploadZone } from "@/components/UploadZone";
import { ResultList } from "@/components/ResultList";
import { ShortcutsDialog } from "@/components/ShortcutsDialog";
import { ColumnMapDialog } from "@/components/ColumnMapDialog";
import { TemplateEditor } from "@/components/TemplateEditor";
import { SheetSourceBar } from "@/components/SheetSourceBar";

import {
  loadDataset,
  saveDataset,
  clearDataset,
  loadTemplates,
  saveTemplates,
  loadSettings,
  saveSettings,
  defaultTemplate,
  autoDetectColumns,
} from "@/lib/storage";
import type { Dataset, Row, Settings, Template } from "@/lib/types";
import { buildIndex, search as fuseSearch } from "@/lib/search";
import { renderTemplate, renderBulk } from "@/lib/template";
import { download, rowsToCSV } from "@/lib/export";
import { fetchGoogleSheetByMeta, parseCsvText } from "@/lib/parse";
import { getCachedSheet, setCachedSheet } from "@/lib/sheet-cache";
import { diffRows, formatDiff } from "@/lib/diff";

export const Route = createFileRoute("/")({
  component: Workspace,
});

function Workspace() {
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [templates, setTemplates] = useState<Template[]>([defaultTemplate]);
  const [activeTemplateId, setActiveTemplateId] = useState<string>("default");
  const [settings, setSettings] = useState<Settings>({
    autoCopy: true,
    filterColumns: [],
  });

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();

  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  // Bootstrap
  useEffect(() => {
    (async () => {
      const [ds, tpls, st] = await Promise.all([
        loadDataset(),
        loadTemplates(),
        loadSettings(),
      ]);
      if (ds) setDataset(ds);
      setTemplates(tpls);
      setSettings(st);

      // For Google Sheets datasets: refresh in the background.
      if (ds?.source?.type === "gsheet") {
        const src = ds.source;
        const tab = src.tabs.find((t) => t.gid === src.activeGid) ?? src.tabs[0];
        if (!tab) return;
        try {
          const { csvText, parsed } = await fetchGoogleSheetByMeta({
            sheetId: src.sheetId,
            gid: tab.gid,
            range: tab.range,
          });
          await setCachedSheet(src.sheetId, tab.gid, tab.range, csvText);
          const newMap =
            parsed.columns.join("|") === ds.columns.join("|")
              ? ds.columnMap
              : autoDetectColumns(parsed.columns);
          const keyCol = newMap.articleTitle ?? parsed.columns[0] ?? null;
          const d = diffRows(ds.rows, parsed.rows, keyCol);
          if (d.added || d.removed || d.changed) {
            toast.success(`Synced · ${formatDiff(d)}`);
          }
          setDataset({
            ...ds,
            uploadedAt: Date.now(),
            columns: parsed.columns,
            rows: parsed.rows,
            columnMap: newMap,
          });
        } catch {
          // Offline / fetch failed — keep whatever rows were persisted.
          const cached = await getCachedSheet(src.sheetId, tab.gid, tab.range);
          if (cached && (!ds.rows || ds.rows.length === 0)) {
            const parsed = parseCsvText(cached.csvText);
            setDataset({
              ...ds,
              columns: parsed.columns,
              rows: parsed.rows,
              columnMap: autoDetectColumns(parsed.columns),
            });
          }
        }
      }
    })();
  }, []);

  // Persist
  useEffect(() => {
    if (dataset) saveDataset(dataset);
  }, [dataset]);

  // Build search index
  const fuse = useMemo(() => {
    if (!dataset) return null;
    return buildIndex(dataset.rows, dataset.columnMap, dataset.columns);
  }, [dataset]);

  const filterableColumns = useMemo(() => {
    if (!dataset) return [];
    return dataset.columns.filter((c) => {
      const uniques = new Set<string>();
      for (const r of dataset.rows) {
        const v = r[c];
        if (v) uniques.add(v);
        if (uniques.size > 30) return false;
      }
      return uniques.size > 1 && uniques.size <= 30;
    });
  }, [dataset]);

  // Apply filters then search
  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    const activeFilters = Object.entries(filters).filter(([, v]) => v);
    if (activeFilters.length === 0) return dataset.rows;
    return dataset.rows.filter((r) =>
      activeFilters.every(([col, val]) => r[col] === val)
    );
  }, [dataset, filters]);

  const filteredFuse = useMemo(() => {
    if (!dataset || !fuse) return null;
    if (Object.values(filters).every((v) => !v)) return fuse;
    return buildIndex(filteredRows, dataset.columnMap, dataset.columns);
  }, [dataset, fuse, filteredRows, filters]);

  const results = useMemo<Row[]>(() => {
    if (!dataset) return [];
    if (!query.trim()) return filteredRows.slice(0, 200);
    if (!filteredFuse) return [];
    return fuseSearch(filteredFuse as Fuse<Row>, query, 200);
  }, [dataset, query, filteredFuse, filteredRows]);

  const selectedRow = useMemo<Row | null>(() => {
    if (!dataset || !selectedId) return null;
    return dataset.rows.find((r) => r.__id === selectedId) ?? null;
  }, [dataset, selectedId]);

  const activeTemplate =
    templates.find((t) => t.id === activeTemplateId) ?? templates[0] ?? defaultTemplate;

  // Bulk: one query per non-empty line -> top match for each
  const bulkRows = useMemo<Row[]>(() => {
    if (!bulkMode || !filteredFuse || !dataset) return [];
    const lines = query.split("\n").map((l) => l.trim()).filter(Boolean);
    const seen = new Set<string>();
    const out: Row[] = [];
    for (const line of lines) {
      const hit = fuseSearch(filteredFuse as Fuse<Row>, line, 1)[0];
      if (hit && !seen.has(hit.__id)) {
        seen.add(hit.__id);
        out.push(hit);
      }
    }
    return out;
  }, [bulkMode, query, filteredFuse, dataset]);

  const output = useMemo(() => {
    if (!dataset) return "";
    if (bulkMode) return renderBulk(bulkRows, activeTemplate, dataset.columnMap);
    if (!selectedRow) return "";
    return renderTemplate(activeTemplate, selectedRow, dataset.columnMap);
  }, [dataset, bulkMode, bulkRows, selectedRow, activeTemplate]);

  // Auto-copy when selection changes
  const lastCopied = useRef<string>("");
  useEffect(() => {
    if (!settings.autoCopy || !output || bulkMode) return;
    if (output === lastCopied.current) return;
    lastCopied.current = output;
    navigator.clipboard.writeText(output).catch(() => {});
  }, [output, settings.autoCopy, bulkMode]);

  // Auto-select first result when query changes
  useEffect(() => {
    if (bulkMode) return;
    if (results.length > 0) setSelectedId(results[0].__id);
    else setSelectedId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, bulkMode]);

  const copyOutput = useCallback(() => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    toast.success("Copied to clipboard");
  }, [output]);

  const exportOutput = useCallback(
    (format: "txt" | "csv" | "json") => {
      if (!dataset) return;
      const rows = bulkMode ? bulkRows : selectedRow ? [selectedRow] : results;
      if (rows.length === 0) {
        toast.error("Nothing to export");
        return;
      }
      const base = `contentdesk-${Date.now()}`;
      if (format === "txt") {
        download(`${base}.txt`, renderBulk(rows, activeTemplate, dataset.columnMap), "text/plain");
      } else if (format === "csv") {
        download(`${base}.csv`, rowsToCSV(rows), "text/csv");
      } else {
        const clean = rows.map(({ __id: _id, ...rest }) => rest);
        download(`${base}.json`, JSON.stringify(clean, null, 2), "application/json");
      }
      toast.success(`Exported ${rows.length} row(s)`);
    },
    [dataset, bulkMode, bulkRows, selectedRow, results, activeTemplate]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inField = tag === "INPUT" || tag === "TEXTAREA";
      const mod = e.metaKey || e.ctrlKey;

      if (e.key === "?" && !inField) {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (e.key === "/" && !inField) {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (e.key === "Escape" && inField) {
        if (query) {
          setQuery("");
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setBulkMode((b) => !b);
        return;
      }
      if (mod && e.key.toLowerCase() === "e") {
        e.preventDefault();
        exportOutput("txt");
        return;
      }
      if (mod && e.key.toLowerCase() === "c" && outputRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        copyOutput();
        return;
      }
      if (!bulkMode && (e.key === "ArrowDown" || e.key === "ArrowUp") && document.activeElement === searchRef.current) {
        if (results.length === 0) return;
        e.preventDefault();
        const idx = results.findIndex((r) => r.__id === selectedId);
        const next = e.key === "ArrowDown"
          ? Math.min(results.length - 1, idx + 1)
          : Math.max(0, idx - 1);
        setSelectedId(results[next].__id);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [query, results, selectedId, bulkMode, copyOutput, exportOutput]);

  if (!dataset) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-background via-background to-muted/20 flex flex-col">
        <header className="border-b border-border/60 backdrop-blur-sm px-6 py-4">
          <div className="max-w-5xl mx-auto flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-primary-foreground font-bold text-sm">
              C
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">ContentDesk</h1>
              <p className="text-[11px] text-muted-foreground">
                Instant content lookup for your team
              </p>
            </div>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-xl">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-semibold tracking-tight">
                Start by loading a dataset
              </h2>
              <p className="text-sm text-muted-foreground mt-2">
                Upload a spreadsheet or sync directly from a Google Sheet.
              </p>
            </div>
            <UploadZone onLoaded={setDataset} />
            <p className="mt-6 text-center text-[11px] text-muted-foreground">
              Files stay on your device. Sheets are fetched directly by your browser
              (proxied via this server only if Google blocks the direct call).
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background flex flex-col">
      {/* Topbar */}
      <header className="border-b border-border/60 px-3 py-2 flex items-center gap-2 bg-card/30">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-primary-foreground font-bold text-[10px]">
            C
          </div>
          <h1 className="text-sm font-semibold tracking-tight">ContentDesk</h1>
        </div>
        <div className="text-xs text-muted-foreground flex items-center gap-1.5 pl-2 border-l border-border/60 ml-1">
          {dataset.source?.type === "gsheet" ? (
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" title="Live sheet" />
          ) : (
            <FileText className="h-3.5 w-3.5" />
          )}
          <span className="truncate max-w-[220px]">{dataset.name}</span>
          <span className="text-muted-foreground/60">·</span>
          <span>{dataset.rows.length.toLocaleString()} rows</span>
        </div>

        {dataset.source?.type === "gsheet" && (
          <div className="ml-2 pl-2 border-l border-border/60">
            <SheetSourceBar
              dataset={dataset}
              onUpdate={setDataset}
              autoSyncMinutes={settings.autoSyncMinutes ?? 0}
              onAutoSyncChange={(m) => {
                const s = { ...settings, autoSyncMinutes: m };
                setSettings(s);
                saveSettings(s);
              }}
            />
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant={bulkMode ? "default" : "ghost"}
            onClick={() => setBulkMode((b) => !b)}
            title="Toggle bulk mode (⌘B)"
            className="h-7"
          >
            <Layers className="h-3.5 w-3.5 mr-1" /> Bulk
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMapOpen(true)} title="Map columns" className="h-7 w-7 p-0">
            <Settings2 className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setTplOpen(true)} title="Templates" className="h-7 w-7 p-0">
            <FileText className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShortcutsOpen(true)} title="Shortcuts (?)" className="h-7 w-7 p-0">
            <Keyboard className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            onClick={async () => {
              if (!confirm("Replace current dataset?")) return;
              await clearDataset();
              setDataset(null);
              setQuery("");
              setSelectedId(null);
            }}
            title="Load different dataset"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 grid grid-cols-[360px_1fr] min-h-0">
        {/* Left: search + filters + results — frosted glass */}
        <aside
          className="relative z-10 border-r border-border/60 flex flex-col min-h-0 bg-background/75 backdrop-blur-xl shadow-[6px_0_24px_-12px_rgba(0,0,0,0.35)]"
        >
          <div className="p-3 space-y-2 border-b border-border">
            <div className="relative">
              {bulkMode ? (
                <Textarea
                  ref={searchRef as never}
                  value={query}
                  onChange={(e) => startTransition(() => setQuery(e.target.value))}
                  placeholder="One keyword per line…"
                  className="min-h-[120px] font-mono text-sm"
                />
              ) : (
                <>
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    ref={searchRef}
                    value={query}
                    onChange={(e) => startTransition(() => setQuery(e.target.value))}
                    placeholder="Search keywords, titles…  ( / )"
                    className="pl-8 pr-8"
                    autoFocus
                  />
                  {query && (
                    <button
                      onClick={() => setQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>

            {filterableColumns.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {filterableColumns.slice(0, 4).map((col) => {
                  const uniques = Array.from(
                    new Set(dataset.rows.map((r) => r[col]).filter(Boolean))
                  ).sort();
                  return (
                    <Select
                      key={col}
                      value={filters[col] ?? "__all__"}
                      onValueChange={(v) =>
                        setFilters((f) => ({
                          ...f,
                          [col]: v === "__all__" ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger className="h-7 text-xs w-auto min-w-[100px]">
                        <SelectValue placeholder={col} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__all__">All {col}</SelectItem>
                        {uniques.map((v) => (
                          <SelectItem key={v} value={v}>
                            {v}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  );
                })}
              </div>
            )}

            <div className="text-xs text-muted-foreground">
              {bulkMode
                ? `${bulkRows.length} matched`
                : `${results.length} result${results.length === 1 ? "" : "s"}`}
            </div>
          </div>

          {!bulkMode && (
            <ResultList
              rows={results}
              selectedId={selectedId}
              onSelect={(r) => setSelectedId(r.__id)}
              columnMap={dataset.columnMap}
            />
          )}
          {bulkMode && (
            <div className="flex-1 overflow-auto p-3 text-xs text-muted-foreground">
              {bulkRows.length === 0
                ? "Paste keywords above to see matches."
                : bulkRows.map((r, i) => (
                    <div key={r.__id} className="py-1 border-b border-border/40">
                      {i + 1}.{" "}
                      {(dataset.columnMap.articleTitle && r[dataset.columnMap.articleTitle]) ||
                        "(untitled)"}
                    </div>
                  ))}
            </div>
          )}
        </aside>

        {/* Right: notepad output — ambient video background */}
        <section className="relative flex flex-col min-h-0 overflow-hidden">
          {/* Ambient video (blurred, dimmed) */}
          <video
            className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-110 opacity-25 blur-3xl"
            src="/ambient.mp4"
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
          />
          {/* Soft gradient overlay for readability */}
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-background/70 via-background/50 to-background/80"
            aria-hidden="true"
          />
          {/* Subtle vignette on the left edge to deepen the shadow under the left aside */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-32 bg-gradient-to-r from-background/60 to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-10 px-4 py-2 border-b border-border/60 flex items-center gap-2 bg-background/40 backdrop-blur-md">
            <Select value={activeTemplateId} onValueChange={setActiveTemplateId}>
              <SelectTrigger className="h-8 text-xs w-auto min-w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="ml-auto flex items-center gap-1">
              <label className="text-xs text-muted-foreground flex items-center gap-1.5 mr-2">
                <input
                  type="checkbox"
                  checked={settings.autoCopy}
                  onChange={(e) => {
                    const s = { ...settings, autoCopy: e.target.checked };
                    setSettings(s);
                    saveSettings(s);
                  }}
                />
                Auto-copy
              </label>
              <Button size="sm" variant="default" onClick={copyOutput} disabled={!output}>
                <Copy className="h-3.5 w-3.5 mr-1.5" />
                Copy
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" disabled={!output}>
                    <Download className="h-3.5 w-3.5 mr-1.5" /> Export
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => exportOutput("txt")}>
                    .txt (formatted)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportOutput("csv")}>.csv</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportOutput("json")}>.json</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div
            ref={outputRef}
            tabIndex={0}
            className="relative z-10 flex-1 overflow-auto p-6 outline-none focus:bg-muted/10"
          >
            {output ? (
              <pre className="font-mono text-sm whitespace-pre-wrap leading-relaxed text-foreground">
                {output}
              </pre>
            ) : (
              <div className="text-sm text-muted-foreground">
                {bulkMode
                  ? "Paste keywords on the left to generate bulk output."
                  : "Start typing to search. Results appear instantly."}
              </div>
            )}
          </div>
        </section>
      </div>

      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <ColumnMapDialog
        open={mapOpen}
        onOpenChange={setMapOpen}
        columns={dataset.columns}
        value={dataset.columnMap}
        onSave={(m) => setDataset({ ...dataset, columnMap: m })}
      />
      <TemplateEditor
        open={tplOpen}
        onOpenChange={setTplOpen}
        templates={templates}
        availableColumns={dataset.columns}
        onSave={(t) => {
          setTemplates(t);
          saveTemplates(t);
          if (!t.find((x) => x.id === activeTemplateId)) {
            setActiveTemplateId(t[0]?.id ?? "default");
          }
        }}
      />
    </main>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Pencil, Plus, RefreshCw, Trash2, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchGoogleSheetByMeta, parseGoogleSheetsUrl } from "@/lib/parse";
import { setCachedSheet } from "@/lib/sheet-cache";
import { autoDetectColumns } from "@/lib/storage";
import { diffRows, formatDiff } from "@/lib/diff";
import type { Dataset, SheetTab } from "@/lib/types";

const SYNC_OPTIONS = [
  { value: "0", label: "Off" },
  { value: "1", label: "1 min" },
  { value: "5", label: "5 min" },
  { value: "15", label: "15 min" },
  { value: "60", label: "1 hr" },
];

export function SheetSourceBar({
  dataset,
  onUpdate,
  autoSyncMinutes,
  onAutoSyncChange,
}: {
  dataset: Dataset;
  onUpdate: (ds: Dataset) => void;
  autoSyncMinutes: number;
  onAutoSyncChange: (m: number) => void;
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [newTabUrl, setNewTabUrl] = useState("");
  const [renamingGid, setRenamingGid] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  if (dataset.source?.type !== "gsheet") return null;
  const src = dataset.source;
  const activeTab = src.tabs.find((t) => t.gid === src.activeGid) ?? src.tabs[0];

  const loadTab = useCallback(
    async (tab: SheetTab, opts: { showDiff?: boolean } = {}) => {
      setRefreshing(true);
      try {
        const { csvText, parsed } = await fetchGoogleSheetByMeta({
          sheetId: src.sheetId,
          gid: tab.gid,
          range: tab.range,
        });
        await setCachedSheet(src.sheetId, tab.gid, tab.range, csvText);
        const newColumnMap =
          parsed.columns.join("|") === dataset.columns.join("|")
            ? dataset.columnMap
            : autoDetectColumns(parsed.columns);
        if (opts.showDiff) {
          const keyCol = newColumnMap.articleTitle ?? parsed.columns[0] ?? null;
          const d = diffRows(dataset.rows, parsed.rows, keyCol);
          toast.success(`Refreshed · ${formatDiff(d)}`);
        } else {
          toast.success(`Loaded ${parsed.rows.length} rows`);
        }
        onUpdate({
          ...dataset,
          name: `Google Sheet · ${tab.name}`,
          uploadedAt: Date.now(),
          columns: parsed.columns,
          rows: parsed.rows,
          columnMap: newColumnMap,
          source: { ...src, activeGid: tab.gid },
        });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Refresh failed");
      } finally {
        setRefreshing(false);
      }
    },
    [src, dataset, onUpdate]
  );

  const onRefresh = useCallback(() => {
    if (activeTab) loadTab(activeTab, { showDiff: true });
  }, [activeTab, loadTab]);

  const onSwitchTab = useCallback(
    (gid: string) => {
      const tab = src.tabs.find((t) => t.gid === gid);
      if (tab) loadTab(tab);
    },
    [src.tabs, loadTab]
  );

  const onAddTab = useCallback(() => {
    const meta = parseGoogleSheetsUrl(newTabUrl);
    if (!meta) {
      toast.error("Paste a Google Sheets URL to add a tab");
      return;
    }
    if (meta.sheetId !== src.sheetId) {
      toast.error("URL is for a different spreadsheet");
      return;
    }
    if (src.tabs.some((t) => t.gid === meta.gid)) {
      toast.info("That tab is already added");
      return;
    }
    const newTab: SheetTab = {
      gid: meta.gid,
      name: `Tab ${meta.gid}`,
      range: meta.range,
    };
    setNewTabUrl("");
    loadTab(newTab).then(() => {
      onUpdate({
        ...dataset,
        source: {
          ...src,
          tabs: [...src.tabs, newTab],
          activeGid: newTab.gid,
        },
      });
    });
  }, [newTabUrl, src, dataset, onUpdate, loadTab]);

  const onRemoveTab = useCallback(
    (gid: string) => {
      if (src.tabs.length <= 1) {
        toast.error("Can't remove the only tab");
        return;
      }
      const filtered = src.tabs.filter((t) => t.gid !== gid);
      onUpdate({
        ...dataset,
        source: {
          ...src,
          tabs: filtered,
          activeGid: src.activeGid === gid ? filtered[0].gid : src.activeGid,
        },
      });
    },
    [src, dataset, onUpdate]
  );

  const startRename = (tab: SheetTab) => {
    setRenamingGid(tab.gid);
    setRenameValue(tab.name);
  };
  const commitRename = (gid: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      onUpdate({
        ...dataset,
        source: {
          ...src,
          tabs: src.tabs.map((t) => (t.gid === gid ? { ...t, name: trimmed } : t)),
        },
      });
    }
    setRenamingGid(null);
  };

  // Auto-sync
  const lastSync = useRef(Date.now());
  useEffect(() => {
    if (!autoSyncMinutes || autoSyncMinutes <= 0) return;
    const ms = autoSyncMinutes * 60 * 1000;
    const id = setInterval(() => {
      if (Date.now() - lastSync.current >= ms - 1000 && activeTab) {
        lastSync.current = Date.now();
        loadTab(activeTab, { showDiff: true });
      }
    }, Math.min(ms, 30_000));
    return () => clearInterval(id);
  }, [autoSyncMinutes, activeTab, loadTab]);

  return (
    <div className="flex items-center gap-1.5">
      {/* Tab switcher */}
      <Select value={src.activeGid} onValueChange={onSwitchTab}>
        <SelectTrigger className="h-7 text-xs w-auto min-w-[140px] max-w-[220px]">
          <SelectValue>{activeTab?.name ?? "Select tab"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {src.tabs.map((t) => (
            <SelectItem key={t.gid} value={t.gid}>
              <span className="font-medium">{t.name}</span>
              <span className="text-muted-foreground ml-2 text-[10px]">gid {t.gid}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Manage tabs */}
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" title="Manage tabs">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 space-y-3">
          <div className="text-xs font-medium">Tabs</div>
          <div className="space-y-1.5 max-h-60 overflow-auto">
            {src.tabs.map((t) => (
              <div
                key={t.gid}
                className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1"
              >
                {renamingGid === t.gid ? (
                  <>
                    <Input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(t.gid);
                        if (e.key === "Escape") setRenamingGid(null);
                      }}
                      className="h-6 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0"
                      onClick={() => commitRename(t.gid)}
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium truncate">{t.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        gid {t.gid}
                        {t.range && ` · ${t.range}`}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0"
                      onClick={() => startRename(t)}
                      title="Rename"
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-destructive"
                      onClick={() => onRemoveTab(t.gid)}
                      title="Remove"
                      disabled={src.tabs.length <= 1}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-1.5 border-t border-border pt-2">
            <div className="text-[11px] text-muted-foreground">Add another tab</div>
            <div className="flex gap-1.5">
              <Input
                value={newTabUrl}
                onChange={(e) => setNewTabUrl(e.target.value)}
                placeholder="Paste sheet URL with #gid=…"
                className="h-7 text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") onAddTab();
                }}
              />
              <Button size="sm" className="h-7" onClick={onAddTab}>
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Refresh */}
      <Button
        size="sm"
        variant="ghost"
        className="h-7 w-7 p-0"
        onClick={onRefresh}
        disabled={refreshing}
        title="Refresh sheet"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
      </Button>

      {/* Auto-sync */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            size="sm"
            variant={autoSyncMinutes > 0 ? "default" : "ghost"}
            className="h-7 px-2"
            title="Auto-sync"
          >
            <Zap className="h-3.5 w-3.5 mr-1" />
            <span className="text-[10px]">
              {autoSyncMinutes > 0 ? `${autoSyncMinutes}m` : "Sync"}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-48 space-y-2">
          <div className="text-xs font-medium">Auto-sync interval</div>
          <Select
            value={String(autoSyncMinutes)}
            onValueChange={(v) => onAutoSyncChange(Number(v))}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SYNC_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-[10px] text-muted-foreground leading-snug">
            Re-fetches the active tab in the background. Diff is shown as a toast.
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

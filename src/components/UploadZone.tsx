import { useCallback, useMemo, useState } from "react";
import {
  fetchGoogleSheetByMeta,
  parseFile,
  parseGoogleSheetsUrl,
} from "@/lib/parse";
import { setCachedSheet } from "@/lib/sheet-cache";
import { autoDetectColumns } from "@/lib/storage";
import type { Dataset, SheetTab } from "@/lib/types";
import { CheckCircle2, FileSpreadsheet, Link2, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function UploadZone({ onLoaded }: { onLoaded: (ds: Dataset) => void }) {
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [range, setRange] = useState("");

  const meta = useMemo(() => parseGoogleSheetsUrl(sheetUrl), [sheetUrl]);
  const showValidation = sheetUrl.trim().length > 0;

  const handleFile = useCallback(
    async (file: File) => {
      setBusy(true);
      try {
        const parsed = await parseFile(file);
        if (parsed.rows.length === 0) {
          toast.error("No rows found");
          return;
        }
        onLoaded({
          name: file.name,
          uploadedAt: Date.now(),
          columns: parsed.columns,
          rows: parsed.rows,
          columnMap: autoDetectColumns(parsed.columns),
          source: { type: "file" },
        });
        toast.success(`Loaded ${parsed.rows.length} rows`);
      } catch (e) {
        toast.error("Failed to parse file");
        console.error(e);
      } finally {
        setBusy(false);
      }
    },
    [onLoaded]
  );

  const handleSheet = useCallback(async () => {
    if (!meta) {
      toast.error("Paste a valid Google Sheets URL");
      return;
    }
    const effectiveRange = range.trim() || meta.range;
    setBusy(true);
    try {
      const { csvText, parsed } = await fetchGoogleSheetByMeta({
        sheetId: meta.sheetId,
        gid: meta.gid,
        range: effectiveRange,
      });
      if (parsed.rows.length === 0) {
        toast.error("Sheet has no rows");
        return;
      }
      await setCachedSheet(meta.sheetId, meta.gid, effectiveRange, csvText);
      const firstTab: SheetTab = {
        gid: meta.gid,
        name: `Tab ${meta.gid}`,
        range: effectiveRange,
      };
      onLoaded({
        name: `Google Sheet (${meta.sheetId.slice(0, 8)}…)`,
        uploadedAt: Date.now(),
        columns: parsed.columns,
        rows: parsed.rows,
        columnMap: autoDetectColumns(parsed.columns),
        source: {
          type: "gsheet",
          sheetId: meta.sheetId,
          activeGid: meta.gid,
          tabs: [firstTab],
          originalUrl: sheetUrl.trim(),
        },
      });
      toast.success(`Loaded ${parsed.rows.length} rows`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to load Google Sheet";
      toast.error(msg);
      console.error(e);
    } finally {
      setBusy(false);
    }
  }, [meta, range, sheetUrl, onLoaded]);

  return (
    <div className="space-y-5">
      {/* File drop zone */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
        className={`group flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-12 cursor-pointer transition-all ${
          dragOver
            ? "border-primary bg-primary/5 scale-[1.01]"
            : "border-border hover:border-primary/50 hover:bg-muted/30"
        }`}
      >
        <div className="rounded-full bg-muted p-3 group-hover:bg-primary/10 transition-colors">
          <Upload className="h-6 w-6 text-muted-foreground group-hover:text-primary transition-colors" />
        </div>
        <div className="text-center">
          <p className="text-base font-medium">
            {busy ? "Loading…" : "Drop a CSV or XLSX file"}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            or click to browse — .csv, .tsv, .xlsx, .xls
          </p>
        </div>
        <input
          type="file"
          accept=".csv,.tsv,.xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
      </label>

      {/* divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* Google Sheets */}
      <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="rounded-md bg-emerald-500/10 p-1.5">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <div className="text-sm font-medium">Load from Google Sheets</div>
            <div className="text-[11px] text-muted-foreground">
              Share as <b>Anyone with the link → Viewer</b>
            </div>
          </div>
        </div>

        <div className="relative">
          <Link2 className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={sheetUrl}
            onChange={(e) => setSheetUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/…/edit?gid=0"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSheet();
              }
            }}
            disabled={busy}
            className="pl-8 pr-9"
          />
          {showValidation && (
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
              {meta ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-destructive" />
              )}
            </div>
          )}
        </div>

        {showValidation && meta && (
          <div className="text-[11px] text-muted-foreground flex items-center gap-2 pl-1">
            <span className="font-mono bg-muted px-1.5 py-0.5 rounded">
              {meta.sheetId.slice(0, 12)}…
            </span>
            <span>·</span>
            <span>tab gid {meta.gid}</span>
            {meta.range && (
              <>
                <span>·</span>
                <span>range {meta.range}</span>
              </>
            )}
          </div>
        )}
        {showValidation && !meta && (
          <div className="text-[11px] text-destructive pl-1">
            Doesn't look like a Google Sheets URL.
          </div>
        )}

        <div className="flex gap-2">
          <Input
            value={range}
            onChange={(e) => setRange(e.target.value)}
            placeholder="Range (optional) e.g. A1:F500"
            disabled={busy}
            className="text-xs"
          />
          <Button onClick={handleSheet} disabled={busy || !meta} className="shrink-0">
            {busy ? "Loading…" : "Load Sheet"}
          </Button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { ColumnMap, FieldKey } from "@/lib/types";
import { FIELD_LABELS, FIELD_KEYS } from "@/lib/types";

const NONE = "__none__";

export function ColumnMapDialog({
  open,
  onOpenChange,
  columns,
  value,
  onSave,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  columns: string[];
  value: ColumnMap;
  onSave: (m: ColumnMap) => void;
}) {
  const [draft, setDraft] = useState<ColumnMap>(value);
  useEffect(() => setDraft(value), [value, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Map columns</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {FIELD_KEYS.map((k: FieldKey) => (
            <div key={k} className="grid grid-cols-[1fr_2fr] items-center gap-3">
              <Label className="text-sm">{FIELD_LABELS[k]}</Label>
              <Select
                value={draft[k] ?? NONE}
                onValueChange={(v) =>
                  setDraft({ ...draft, [k]: v === NONE ? null : v })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="— none —" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>— none —</SelectItem>
                  {columns.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onSave(draft);
              onOpenChange(false);
            }}
          >
            Save mapping
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

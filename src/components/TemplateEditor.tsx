import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Template } from "@/lib/types";
import { Plus, Trash2 } from "lucide-react";

export function TemplateEditor({
  open,
  onOpenChange,
  templates,
  onSave,
  availableColumns,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
  templates: Template[];
  onSave: (t: Template[]) => void;
  availableColumns: string[];
}) {
  const [draft, setDraft] = useState<Template[]>(templates);
  const [activeId, setActiveId] = useState<string>(templates[0]?.id ?? "");

  useEffect(() => {
    if (open) {
      setDraft(templates);
      setActiveId(templates[0]?.id ?? "");
    }
  }, [open, templates]);

  const active = draft.find((t) => t.id === activeId);

  const addNew = () => {
    const id = `tpl_${Date.now()}`;
    const t: Template = { id, name: "New template", body: "" };
    setDraft([...draft, t]);
    setActiveId(id);
  };

  const remove = (id: string) => {
    if (id === "default") return;
    const next = draft.filter((t) => t.id !== id);
    setDraft(next);
    setActiveId(next[0]?.id ?? "");
  };

  const update = (patch: Partial<Template>) => {
    setDraft(draft.map((t) => (t.id === activeId ? { ...t, ...patch } : t)));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Output templates</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-[180px_1fr] gap-4 min-h-[400px]">
          <div className="border-r border-border pr-2 space-y-1">
            {draft.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveId(t.id)}
                className={`w-full text-left px-2 py-1.5 rounded text-sm truncate ${
                  t.id === activeId ? "bg-accent" : "hover:bg-accent/50"
                }`}
              >
                {t.name}
              </button>
            ))}
            <Button variant="ghost" size="sm" className="w-full justify-start" onClick={addNew}>
              <Plus className="h-3.5 w-3.5 mr-1" /> New
            </Button>
          </div>
          {active && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={active.name}
                  onChange={(e) => update({ name: e.target.value })}
                  disabled={active.id === "default"}
                />
                {active.id !== "default" && (
                  <Button variant="ghost" size="icon" onClick={() => remove(active.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <Textarea
                value={active.body}
                onChange={(e) => update({ body: e.target.value })}
                className="font-mono text-sm min-h-[280px]"
                placeholder="Use {{Column Name}} or {{Article Title}} placeholders"
              />
              <div className="text-xs text-muted-foreground">
                Placeholders:{" "}
                {["Article Title", "Exhaustive Title", "Primary Keyword", "Secondary Keyword", "Description", ...availableColumns]
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .slice(0, 12)
                  .map((c) => `{{${c}}}`)
                  .join("  ")}
              </div>
            </div>
          )}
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
            Save templates
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

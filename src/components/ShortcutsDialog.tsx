import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SHORTCUTS: [string, string][] = [
  ["/", "Focus search"],
  ["↑ / ↓", "Navigate results"],
  ["Enter", "Select result"],
  ["⌘/Ctrl + C", "Copy formatted output"],
  ["⌘/Ctrl + B", "Toggle bulk mode"],
  ["⌘/Ctrl + E", "Export"],
  ["?", "Show shortcuts"],
  ["Esc", "Clear search"],
];

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (b: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{d}</span>
              <kbd className="px-2 py-1 text-xs font-mono rounded bg-muted">{k}</kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

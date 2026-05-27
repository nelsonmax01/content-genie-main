import { useVirtualizer } from "@tanstack/react-virtual";
import { useRef } from "react";
import type { Row, ColumnMap } from "@/lib/types";

export function ResultList({
  rows,
  selectedId,
  onSelect,
  columnMap,
}: {
  rows: Row[];
  selectedId: string | null;
  onSelect: (r: Row) => void;
  columnMap: ColumnMap;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 8,
  });

  if (rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
        No results
      </div>
    );
  }

  return (
    <div ref={parentRef} className="flex-1 overflow-auto">
      <div style={{ height: v.getTotalSize(), position: "relative" }}>
        {v.getVirtualItems().map((vi) => {
          const r = rows[vi.index];
          const title =
            (columnMap.articleTitle && r[columnMap.articleTitle]) ||
            (columnMap.exhaustiveTitle && r[columnMap.exhaustiveTitle]) ||
            "(untitled)";
          const sub =
            (columnMap.primaryKeyword && r[columnMap.primaryKeyword]) || "";
          const selected = r.__id === selectedId;
          return (
            <button
              key={r.__id}
              data-index={vi.index}
              onClick={() => onSelect(r)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: vi.size,
                transform: `translateY(${vi.start}px)`,
              }}
              className={`text-left px-3 py-2 border-b border-border/50 hover:bg-accent transition-colors ${
                selected ? "bg-accent" : ""
              }`}
            >
              <div className="text-sm font-medium truncate">{title}</div>
              {sub && (
                <div className="text-xs text-muted-foreground truncate">{sub}</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

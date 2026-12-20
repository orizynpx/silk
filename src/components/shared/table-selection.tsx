"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";

interface TableSelectionContextValue {
  selectedIds: ReadonlySet<string>;
  isSelected: (id: string) => boolean;
  toggle: (id: string, checked?: boolean) => void;
  setMany: (ids: readonly string[], checked: boolean) => void;
  clear: () => void;
}

const TableSelectionContext =
  createContext<TableSelectionContextValue | null>(null);

export function TableSelectionProvider({ children }: { children: ReactNode }) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const isSelected = useCallback(
    (id: string) => selectedIds.has(id),
    [selectedIds]
  );

  const setMany = useCallback((ids: readonly string[], checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  const toggle = useCallback((id: string, checked?: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const nextChecked = checked ?? !next.has(id);
      if (nextChecked) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const value = useMemo<TableSelectionContextValue>(
    () => ({ selectedIds, isSelected, toggle, setMany, clear }),
    [selectedIds, isSelected, toggle, setMany, clear]
  );

  return (
    <TableSelectionContext.Provider value={value}>
      {children}
    </TableSelectionContext.Provider>
  );
}

export function useTableSelection(): TableSelectionContextValue {
  const context = useContext(TableSelectionContext);
  if (!context) {
    throw new Error(
      "useTableSelection harus digunakan di dalam TableSelectionProvider."
    );
  }
  return context;
}

export function SelectAllCheckbox({
  ids,
  label = "Pilih semua baris di halaman ini",
}: {
  ids: readonly string[];
  label?: string;
}) {
  const { isSelected, setMany } = useTableSelection();
  const selectedCount = ids.filter((id) => isSelected(id)).length;
  const allSelected = ids.length > 0 && selectedCount === ids.length;
  const someSelected = selectedCount > 0 && !allSelected;

  return (
    <Checkbox
      checked={allSelected}
      indeterminate={someSelected}
      aria-label={label}
      onCheckedChange={(checked) => setMany(ids, checked)}
    />
  );
}

export function RowSelectionCheckbox({
  id,
  label,
}: {
  id: string;
  label: string;
}) {
  const { isSelected, toggle } = useTableSelection();
  return (
    <Checkbox
      checked={isSelected(id)}
      aria-label={label}
      onCheckedChange={(checked) => toggle(id, checked)}
    />
  );
}

export function SelectionToolbar({ children }: { children: ReactNode }) {
  const { selectedIds, clear } = useTableSelection();
  if (selectedIds.size === 0) return null;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
      <span className="font-medium text-foreground">
        {selectedIds.size} dipilih
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <Button
        type="button"
        size="xs"
        variant="ghost"
        onClick={clear}
        className="ml-auto"
      >
        Bersihkan pilihan
      </Button>
    </div>
  );
}

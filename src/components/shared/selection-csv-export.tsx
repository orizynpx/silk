"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadCsv, type CsvValue } from "@/lib/client-csv";
import { useTableSelection } from "@/components/shared/table-selection";

export interface CsvColumn {
  key: string;
  label: string;
}

export interface CsvRow {
  id: string;
  [key: string]: CsvValue;
}

interface SelectionCsvExportProps {
  rows: readonly CsvRow[];
  columns: readonly CsvColumn[];
  filename: string;
  label?: string;
  selectedOnly?: boolean;
  size?: "xs" | "sm" | "default";
  variant?: "outline" | "secondary" | "ghost" | "default";
  className?: string;
}

export function SelectionCsvExport({
  rows,
  columns,
  filename,
  label = "Ekspor CSV",
  selectedOnly = false,
  size = "xs",
  variant = "outline",
  className,
}: SelectionCsvExportProps) {
  const { selectedIds } = useTableSelection();
  const targetRows = selectedOnly
    ? rows.filter((row) => selectedIds.has(row.id))
    : rows;
  const disabled = targetRows.length === 0;

  function handleExport() {
    downloadCsv(
      filename,
      columns.map((column) => column.label),
      targetRows.map((row) => columns.map((column) => row[column.key]))
    );
  }

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={disabled}
      onClick={handleExport}
      className={className}
    >
      <Download />
      {label}
      {selectedOnly && !disabled ? ` (${targetRows.length})` : null}
    </Button>
  );
}

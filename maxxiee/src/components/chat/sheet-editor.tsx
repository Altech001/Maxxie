"use client";

// Use class-based dark mode detection (matches Sidebar.tsx toggle)
function useResolvedTheme() {
  const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return isDark ? "dark" : "light";
}

import { parse, unparse } from "papaparse";
import { memo, useMemo, useRef, useCallback } from "react";
import { AgGridReact } from "ag-grid-react";
import { ColDef, CellValueChangedEvent } from "ag-grid-community";
import { cn } from "@/lib/utils";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";

type SheetEditorProps = {
  content: string;
  saveContent: (content: string, isCurrentVersion: boolean) => void;
  currentVersionIndex: number;
  isCurrentVersion: boolean;
  status: string;
};

const MIN_ROWS = 50;
const MIN_COLS = 26;

const PureSpreadsheetEditor = ({ content, saveContent }: SheetEditorProps) => {
  const resolvedTheme = useResolvedTheme();
  const gridRef = useRef<AgGridReact>(null);

  const parseData = useMemo(() => {
    if (!content) {
      return new Array(MIN_ROWS).fill(new Array(MIN_COLS).fill(""));
    }
    const result = parse<string[]>(content, { skipEmptyLines: true });

    const paddedData = result.data.map((row) => {
      const paddedRow = [...row];
      while (paddedRow.length < MIN_COLS) {
        paddedRow.push("");
      }
      return paddedRow;
    });

    while (paddedData.length < MIN_ROWS) {
      paddedData.push(new Array(MIN_COLS).fill(""));
    }

    return paddedData;
  }, [content]);

  const columns = useMemo<ColDef[]>(() => {
    const rowNumberColumn: ColDef = {
      headerName: "",
      valueGetter: "node.rowIndex + 1",
      pinned: "left",
      width: 60,
      suppressMovable: true,
      editable: false,
      cellClass: "dark:bg-neutral-950 dark:text-neutral-50 bg-neutral-100",
      headerClass: "dark:bg-neutral-900 dark:text-neutral-50",
    };

    const dataColumns: ColDef[] = Array.from({ length: MIN_COLS }, (_, i) => ({
      field: i.toString(),
      headerName: String.fromCharCode(65 + i),
      editable: true,
      width: 120,
    }));

    return [rowNumberColumn, ...dataColumns];
  }, []);

  const rowData = useMemo(() => {
    return parseData.map((row) => {
      const rd: Record<string, string> = {};
      row.forEach((cell, index) => {
        rd[index.toString()] = cell || "";
      });
      return rd;
    });
  }, [parseData]);

  const handleCellValueChanged = useCallback((event: CellValueChangedEvent) => {
    const updatedData: string[][] = [];
    event.api.forEachNode((node) => {
      const data = node.data;
      const rowCsv = Array.from({ length: MIN_COLS }, (_, i) => String(data[i] ?? ""));
      updatedData.push(rowCsv);
    });

    const newCsvContent = unparse(updatedData);
    saveContent(newCsvContent, true);
  }, [saveContent]);

  return (
    <div
      className={resolvedTheme === "dark" ? "ag-theme-quartz-dark" : "ag-theme-quartz"}
      style={{ height: "100%", width: "100%" }}
    >
      <AgGridReact
        ref={gridRef}
        rowData={rowData}
        columnDefs={columns}
        defaultColDef={{
          resizable: true,
          sortable: true,
          filter: true,
        }}
        onCellValueChanged={handleCellValueChanged}
        suppressRowClickSelection={true}
      />
    </div>
  );
};

function areEqual(prevProps: SheetEditorProps, nextProps: SheetEditorProps) {
  return (
    prevProps.currentVersionIndex === nextProps.currentVersionIndex &&
    prevProps.isCurrentVersion === nextProps.isCurrentVersion &&
    !(prevProps.status === "streaming" && nextProps.status === "streaming") &&
    prevProps.content === nextProps.content &&
    prevProps.saveContent === nextProps.saveContent
  );
}

export const SpreadsheetEditor = memo(PureSpreadsheetEditor, areEqual);

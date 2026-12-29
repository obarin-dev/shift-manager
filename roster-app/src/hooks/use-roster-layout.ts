"use client";

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";

const LS_KEY_COLUMN_WIDTHS = "roster:layout:columnWidths";
const LS_KEY_ROW_HEIGHTS_PREFIX = "roster:layout:rowHeights:";

const MIN_COLUMN_WIDTH = 76;
const MIN_ROW_HEIGHT = 44;
const DEFAULT_COLUMN_WIDTH = 120;
const DEFAULT_ROW_HEIGHT = 56;

function loadColumnWidthsFromStorage(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LS_KEY_COLUMN_WIDTHS);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function loadRowHeightsFromStorage(dateKey: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${LS_KEY_ROW_HEIGHTS_PREFIX}${dateKey}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveColumnWidthsToStorage(widths: Record<string, number>) {
  try {
    localStorage.setItem(LS_KEY_COLUMN_WIDTHS, JSON.stringify(widths));
  } catch {
    // localStorage unavailable (SSR or private browsing) — silently ignore
  }
}

function saveRowHeightsToStorage(dateKey: string, heights: Record<string, number>) {
  try {
    localStorage.setItem(`${LS_KEY_ROW_HEIGHTS_PREFIX}${dateKey}`, JSON.stringify(heights));
  } catch {
    // localStorage unavailable — silently ignore
  }
}

/**
 * 体制表の「見た目」だけを預かるフック。
 *
 * 列幅・行高のドラッグ操作と localStorage への永続化を担当し、
 * 体制表の中身（行・配置・園児数など）には一切関与しない。
 *
 * 行高は日付ごとに別キーで保存する。保存先の日付は ref で追うため、
 * 日付を切り替えた直後に前日の行高が新しい日付へ書き込まれることはない。
 */
export function useRosterLayout(focusDate: string) {
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});

  const columnResizeState = useRef<{
    classroomId: string;
    startX: number;
    startWidth: number;
  } | null>(null);
  const rowResizeState = useRef<{ rowId: string; startY: number; startHeight: number } | null>(
    null,
  );
  const rowHeightsDateRef = useRef(focusDate);

  useEffect(() => {
    rowHeightsDateRef.current = focusDate;
  }, [focusDate]);

  useEffect(() => {
    setColumnWidths(loadColumnWidthsFromStorage());
  }, []);

  useEffect(() => {
    saveColumnWidthsToStorage(columnWidths);
  }, [columnWidths]);

  useEffect(() => {
    saveRowHeightsToStorage(rowHeightsDateRef.current, rowHeights);
  }, [rowHeights]);

  useEffect(() => {
    const onMouseMove = (event: MouseEvent) => {
      if (columnResizeState.current) {
        const { classroomId, startX, startWidth } = columnResizeState.current;
        const nextWidth = Math.max(MIN_COLUMN_WIDTH, startWidth + (event.clientX - startX));
        setColumnWidths((current) => ({ ...current, [classroomId]: nextWidth }));
      }

      if (rowResizeState.current) {
        const { rowId, startY, startHeight } = rowResizeState.current;
        const nextHeight = Math.max(MIN_ROW_HEIGHT, startHeight + (event.clientY - startY));
        setRowHeights((current) => ({ ...current, [rowId]: nextHeight }));
      }
    };

    const onMouseUp = () => {
      columnResizeState.current = null;
      rowResizeState.current = null;
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  const startColumnResize = (classroomId: string, event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const currentWidth = columnWidths[classroomId] ?? DEFAULT_COLUMN_WIDTH;
    columnResizeState.current = {
      classroomId,
      startX: event.clientX,
      startWidth: currentWidth,
    };
  };

  const startRowResize = (rowId: string, event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const currentHeight = rowHeights[rowId] ?? DEFAULT_ROW_HEIGHT;
    rowResizeState.current = {
      rowId,
      startY: event.clientY,
      startHeight: currentHeight,
    };
  };

  /** その日付について保存済みの行高を読み直す（体制表の読み込み時に呼ぶ） */
  const restoreRowHeightsForDate = (dateKey: string) => {
    setRowHeights(loadRowHeightsFromStorage(dateKey));
  };

  /** 行を削除したときに、その行の高さも捨てる */
  const forgetRowHeight = (rowId: string) => {
    setRowHeights((current) => {
      const next = { ...current };
      delete next[rowId];
      return next;
    });
  };

  return {
    columnWidths,
    rowHeights,
    startColumnResize,
    startRowResize,
    restoreRowHeightsForDate,
    forgetRowHeight,
  };
}

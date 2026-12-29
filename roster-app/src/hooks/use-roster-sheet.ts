"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import type { Classroom } from "@/lib/classroom-helpers";
import {
  buildMockRosterAssignments,
  buildRosterAssignmentMap,
  buildRosterTimeSlots,
  buildTemplateAwareAssignments,
  dailyChildCountKey,
  getRosterCellStaffIds,
  migrateRosterAssignments,
  setRosterCellStaffIds,
  type RosterCellAssignment,
  type RosterTimeSlot,
  type StaffPresence,
} from "@/lib/roster-helpers";

export type RosterRow =
  | { id: string; kind: "schedule"; timeSlot: RosterTimeSlot }
  | { id: string; kind: "note"; label: string; notesByClassroom: Record<string, string> };

export type RosterPersistencePayload = {
  rows: RosterRow[];
  assignments: RosterCellAssignment[];
  todayChildCounts: Record<string, number>;
  slotCountsByRowAndClass: Record<string, number>;
};

type TemplateData = {
  rows: RosterRow[];
  slotCountsByRowAndClass: Record<string, number>;
};

const DEFAULT_START_TIME = "07:00";
const DEFAULT_END_TIME = "19:00";
const DEFAULT_STEP_MINUTES = 60;

const createRowId = () =>
  `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function createDefaultRows(): RosterRow[] {
  return buildRosterTimeSlots(DEFAULT_START_TIME, DEFAULT_END_TIME, DEFAULT_STEP_MINUTES).map(
    (timeSlot) => ({
      id: createRowId(),
      kind: "schedule" as const,
      timeSlot,
    }),
  );
}

type UseRosterSheetOptions = {
  focusDate: string;
  classrooms: Classroom[];
  /** 体制表を読み込み直したタイミングで呼ばれる（保存済みの行高の復元に使う） */
  onSheetLoaded?: (dateKey: string) => void;
};

/**
 * 体制表の「中身」とサーバーとのやり取りを預かるフック。
 *
 * 行・配置・園児数・プルダウン数と、読み込み／保存／たたき台生成を担当する。
 * 列幅や行高といった見た目は useRosterLayout、開閉メニューなどの一時的な
 * UI 状態は呼び出し側が持つ。
 *
 * セル単位の数（cellSlotCounts）と園児数（dailyChildCounts）は、日付を
 * またいで保持できるよう `日付:行:クラス` 形式のキーで一つの Record に
 * まとめている。そのため日付を指定した削除・書き込みは接頭辞で絞り込む。
 */
export function useRosterSheet({ focusDate, classrooms, onSheetLoaded }: UseRosterSheetOptions) {
  const [rows, setRows] = useState<RosterRow[]>(() => createDefaultRows());
  const [assignments, setAssignments] = useState<RosterCellAssignment[]>([]);
  /** 日付×クラスごとの「今日の園児数」 */
  const [dailyChildCounts, setDailyChildCounts] = useState<Record<string, number>>({});
  /** 日付×クラス×時間ごとの表示プルダウン数 */
  const [cellSlotCounts, setCellSlotCounts] = useState<Record<string, number>>({});

  const [saveMessage, setSaveMessage] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const [hasPublishedSchedule, setHasPublishedSchedule] = useState<boolean | null>(null);
  const [draftPayload, setDraftPayload] = useState<RosterPersistencePayload | null>(null);
  const [staffPresences, setStaffPresences] = useState<StaffPresence[]>([]);
  const [hasExistingRoster, setHasExistingRoster] = useState(false);

  const focusDateRef = useRef(focusDate);
  const onSheetLoadedRef = useRef(onSheetLoaded);

  useEffect(() => {
    focusDateRef.current = focusDate;
  }, [focusDate]);

  useEffect(() => {
    onSheetLoadedRef.current = onSheetLoaded;
  }, [onSheetLoaded]);

  const assignmentMap = useMemo(() => buildRosterAssignmentMap(assignments), [assignments]);

  const scheduleTimeSlots = useMemo(
    () =>
      rows
        .filter((row): row is Extract<RosterRow, { kind: "schedule" }> => row.kind === "schedule")
        .map((row) => row.timeSlot),
    [rows],
  );

  /** その日付ぶんのセル数キーをすべて捨てる */
  const clearCellSlotCountsForDate = (current: Record<string, number>) => {
    const next = { ...current };
    const prefix = `${focusDate}:`;
    for (const key of Object.keys(next)) {
      if (key.startsWith(prefix)) {
        delete next[key];
      }
    }
    return next;
  };

  // --- 園児数 -------------------------------------------------------------

  const updateTodayChildCount = (classroomId: string, count: number) => {
    const key = dailyChildCountKey(focusDate, classroomId);
    setDailyChildCounts((current) => ({ ...current, [key]: count }));
  };

  const resetTodayChildCount = (classroomId: string) => {
    const key = dailyChildCountKey(focusDate, classroomId);
    setDailyChildCounts((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  // --- セル（職員の割り当て） ---------------------------------------------

  const updateCellStaffAtIndex = (
    rowId: string,
    classroomId: string,
    slotIndex: number,
    staffId: string,
  ) => {
    setAssignments((current) => {
      const map = buildRosterAssignmentMap(current);
      const currentIds = getRosterCellStaffIds(map, classroomId, rowId);
      const slots = [...currentIds];

      while (slots.length <= slotIndex) {
        slots.push("");
      }

      slots[slotIndex] = staffId;

      const nextIds = slots.filter(Boolean);
      return setRosterCellStaffIds(current, rowId, classroomId, nextIds);
    });
    const key = `${focusDate}:${rowId}:${classroomId}`;
    setCellSlotCounts((current) => ({
      ...current,
      [key]: Math.max(slotIndex + 1, current[key] ?? 0),
    }));
  };

  const getCellSlotCount = (classroomId: string, rowId: string, assignedStaffCount: number) => {
    const key = `${focusDate}:${rowId}:${classroomId}`;
    return Math.max(0, cellSlotCounts[key] ?? assignedStaffCount);
  };

  const changeCellSlotCount = (
    rowId: string,
    classroomId: string,
    delta: number,
    assignedStaffIds: string[],
  ) => {
    const key = `${focusDate}:${rowId}:${classroomId}`;
    setCellSlotCounts((current) => {
      const base = Math.max(0, current[key] ?? assignedStaffIds.length);
      const clippedValue = Math.max(0, base + delta);
      if (clippedValue < assignedStaffIds.length) {
        setAssignments((prev) =>
          setRosterCellStaffIds(prev, rowId, classroomId, assignedStaffIds.slice(0, clippedValue)),
        );
      }
      return { ...current, [key]: clippedValue };
    });
  };

  const applyTemplateCellSlotCounts = (
    templateRows: RosterRow[],
    slotCountsByRowAndClass: Record<string, number>,
  ) => {
    setCellSlotCounts((current) => {
      const next = clearCellSlotCountsForDate(current);
      const prefix = `${focusDate}:`;
      for (const row of templateRows) {
        for (const classroom of classrooms) {
          const subKey = `${row.id}:${classroom.id}`;
          next[`${prefix}${subKey}`] = slotCountsByRowAndClass[subKey] ?? 0;
        }
      }
      return next;
    });
  };

  // --- 行の編集 -----------------------------------------------------------

  const updateTimeSlotAt = (rowId: string, value: string) => {
    setRows((current) =>
      current.map((row) =>
        row.id === rowId && row.kind === "schedule" ? { ...row, timeSlot: value } : row,
      ),
    );
  };

  const insertRowAfter = (targetRowId: string, nextRow: RosterRow) => {
    setRows((current) => {
      const index = current.findIndex((row) => row.id === targetRowId);
      if (index < 0) {
        return [...current, nextRow];
      }
      return [...current.slice(0, index + 1), nextRow, ...current.slice(index + 1)];
    });
  };

  const createNoteRow = (): RosterRow => ({
    id: createRowId(),
    kind: "note",
    label: "",
    notesByClassroom: classrooms.reduce<Record<string, string>>((acc, classroom) => {
      acc[classroom.id] = "";
      return acc;
    }, {}),
  });

  const addScheduleRowAfter = (targetRowId: string) => {
    insertRowAfter(targetRowId, { id: createRowId(), kind: "schedule", timeSlot: "" });
  };

  const addNoteRowAfter = (targetRowId: string) => {
    insertRowAfter(targetRowId, createNoteRow());
  };

  const addScheduleRowAtTop = () => {
    setRows((current) => [{ id: createRowId(), kind: "schedule", timeSlot: "" }, ...current]);
  };

  const addNoteRowAtTop = () => {
    setRows((current) => [createNoteRow(), ...current]);
  };

  const updateNoteRow = (rowId: string, classroomId: string, value: string) => {
    setRows((current) =>
      current.map((row) =>
        row.id === rowId && row.kind === "note"
          ? {
              ...row,
              notesByClassroom: { ...row.notesByClassroom, [classroomId]: value },
            }
          : row,
      ),
    );
  };

  const updateNoteRowLabel = (rowId: string, label: string) => {
    setRows((current) =>
      current.map((row) => (row.id === rowId && row.kind === "note" ? { ...row, label } : row)),
    );
  };

  const removeRow = (rowId: string) => {
    setRows((current) => current.filter((row) => row.id !== rowId));
    setAssignments((current) => current.filter((assignment) => assignment.row_id !== rowId));
    setCellSlotCounts((current) => {
      const next = { ...current };
      const prefix = `${focusDate}:${rowId}:`;
      for (const key of Object.keys(next)) {
        if (key.startsWith(prefix)) {
          delete next[key];
        }
      }
      return next;
    });
  };

  // --- 生成 ---------------------------------------------------------------

  const runAiGeneration = () => {
    const scheduleRows = rows
      .filter((row): row is Extract<RosterRow, { kind: "schedule" }> => row.kind === "schedule")
      .map((row) => ({ id: row.id, timeSlot: row.timeSlot }));
    setAssignments(buildMockRosterAssignments(focusDate, scheduleRows, classrooms));
  };

  const applyDraftPayload = (payload: RosterPersistencePayload) => {
    setRows(payload.rows);
    setAssignments(migrateRosterAssignments(payload.rows, payload.assignments, classrooms));
    setHasExistingRoster(false);
    setCellSlotCounts(clearCellSlotCountsForDate);
    setSaveMessage("シフト表からたたき台を生成しました。内容を確認して「保存」してください。");
  };

  const generateFromShift = async () => {
    if (hasPublishedSchedule !== true) return;

    if (hasExistingRoster) {
      if (
        !window.confirm(
          "現在の体制表をシフト表から生成した内容で上書きします。\n\n「保存」ボタンを押すまで DB には反映されません。",
        )
      ) {
        return;
      }
    }

    const capturedDate = focusDate;

    try {
      const templateRes = await apiFetch("/api/roster/template", { cache: "no-store" });

      // 取得中に日付が切り替わっていたら、古い結果を今の表へ書き込まない
      if (focusDateRef.current !== capturedDate) return;

      let templateRows: RosterRow[] | null = null;
      let templateSlotCounts: Record<string, number> = {};
      if (templateRes.ok) {
        const body = (await templateRes.json()) as { data: TemplateData | null };
        if (body.data) {
          templateRows = body.data.rows;
          templateSlotCounts = body.data.slotCountsByRowAndClass ?? {};
        }
      }

      if (templateRows) {
        setRows(templateRows);
        setAssignments(
          buildTemplateAwareAssignments(
            templateRows,
            staffPresences,
            templateSlotCounts,
            classrooms.map((classroom) => classroom.id),
          ),
        );
        applyTemplateCellSlotCounts(templateRows, templateSlotCounts);
        setSaveMessage(
          "テンプレートにシフト表のスタッフを配置しました。内容を確認して「保存」してください。",
        );
      } else if (draftPayload) {
        applyDraftPayload(draftPayload);
      } else {
        setSaveMessage("テンプレートも公開済みシフト表のデータもありません。");
      }
    } catch {
      setSaveMessage("生成に失敗しました");
    }
  };

  // --- 保存 ---------------------------------------------------------------

  const buildPersistencePayload = (): RosterPersistencePayload => {
    const todayChildCounts = classrooms.reduce<Record<string, number>>((acc, classroom) => {
      const key = dailyChildCountKey(focusDate, classroom.id);
      if (key in dailyChildCounts) {
        acc[classroom.id] = dailyChildCounts[key]!;
      }
      return acc;
    }, {});

    const prefix = `${focusDate}:`;
    const slotCountsByRowAndClass = Object.entries(cellSlotCounts).reduce<Record<string, number>>(
      (acc, [key, value]) => {
        if (!key.startsWith(prefix)) {
          return acc;
        }
        acc[key.slice(prefix.length)] = value;
        return acc;
      },
      {},
    );

    return { rows, assignments, todayChildCounts, slotCountsByRowAndClass };
  };

  const save = async () => {
    setIsSaving(true);
    setSaveMessage("");
    try {
      const response = await apiFetch(`/api/roster?date=${focusDate}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPersistencePayload()),
      });
      if (!response.ok) {
        throw new Error("save_failed");
      }
      setSaveMessage("保存しました");
    } catch {
      setSaveMessage("保存に失敗しました");
    } finally {
      setIsSaving(false);
    }
  };

  // --- 読み込み -----------------------------------------------------------

  useEffect(() => {
    let active = true;

    const loadRoster = async () => {
      setIsLoading(true);
      setSaveMessage("");
      setHasPublishedSchedule(null);
      setDraftPayload(null);
      setStaffPresences([]);
      try {
        const [rosterResponse, draftResponse, templateResponse] = await Promise.all([
          apiFetch(`/api/roster?date=${focusDate}`, { method: "GET", cache: "no-store" }),
          apiFetch(`/api/roster/draft?date=${focusDate}`, { method: "GET", cache: "no-store" }),
          apiFetch("/api/roster/template", { cache: "no-store" }),
        ]);

        if (!rosterResponse.ok) {
          throw new Error("load_failed");
        }
        const data = (await rosterResponse.json()) as { data: RosterPersistencePayload | null };

        if (draftResponse.ok) {
          const draftData = (await draftResponse.json()) as {
            hasPublishedSchedule: boolean;
            draft: RosterPersistencePayload | null;
            staffPresences: StaffPresence[];
          };
          if (active) {
            setHasPublishedSchedule(draftData.hasPublishedSchedule);
            setDraftPayload(draftData.draft);
            setStaffPresences(draftData.staffPresences ?? []);
          }
        } else if (active) {
          setHasPublishedSchedule(false);
        }

        let templateData: TemplateData | null = null;
        if (templateResponse.ok) {
          const tbody = (await templateResponse.json()) as { data: TemplateData | null };
          templateData = tbody.data;
        }

        if (!active) {
          return;
        }

        const forgetChildCountsForDate = (current: Record<string, number>) => {
          const next = { ...current };
          for (const classroom of classrooms) {
            delete next[dailyChildCountKey(focusDate, classroom.id)];
          }
          return next;
        };

        if (!data.data) {
          // その日の体制表がまだ無い: テンプレートがあればそれを、無ければ既定の行を置く
          setHasExistingRoster(false);
          setAssignments([]);
          onSheetLoadedRef.current?.(focusDate);
          setDailyChildCounts(forgetChildCountsForDate);
          if (templateData) {
            setRows(templateData.rows);
            applyTemplateCellSlotCounts(templateData.rows, templateData.slotCountsByRowAndClass);
          } else {
            setRows(createDefaultRows());
            setCellSlotCounts(clearCellSlotCountsForDate);
          }
          return;
        }

        const loaded = data.data;
        setHasExistingRoster(true);
        setRows(loaded.rows);
        setAssignments(migrateRosterAssignments(loaded.rows, loaded.assignments, classrooms));
        onSheetLoadedRef.current?.(focusDate);
        setDailyChildCounts((current) => {
          const next = { ...current };
          for (const classroom of classrooms) {
            const key = dailyChildCountKey(focusDate, classroom.id);
            if (classroom.id in loaded.todayChildCounts) {
              next[key] = loaded.todayChildCounts[classroom.id]!;
            } else {
              delete next[key];
            }
          }
          return next;
        });
        setCellSlotCounts((current) => {
          const next = clearCellSlotCountsForDate(current);
          const prefix = `${focusDate}:`;
          for (const [key, value] of Object.entries(loaded.slotCountsByRowAndClass ?? {})) {
            next[`${prefix}${key}`] = value;
          }
          return next;
        });
      } catch {
        if (!active) {
          return;
        }
        setSaveMessage("読込に失敗しました");
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadRoster();
    return () => {
      active = false;
    };
    // 日付とクラス一覧が変わったときだけ読み直す。
    // ここで参照している applyTemplateCellSlotCounts などは毎レンダー作り直されるが、
    // 依存に入れると読み込みが延々と走るため、意図的に除いている。
  }, [focusDate, classrooms]);

  return {
    rows,
    assignmentMap,
    scheduleTimeSlots,
    dailyChildCounts,

    isLoading,
    isSaving,
    saveMessage,
    hasPublishedSchedule,

    updateTodayChildCount,
    resetTodayChildCount,
    updateCellStaffAtIndex,
    getCellSlotCount,
    changeCellSlotCount,

    updateTimeSlotAt,
    addScheduleRowAfter,
    addNoteRowAfter,
    addScheduleRowAtTop,
    addNoteRowAtTop,
    updateNoteRow,
    updateNoteRowLabel,
    removeRow,

    runAiGeneration,
    generateFromShift,
    save,
  };
}

"use client";

import Link from "next/link";
import { useMemo, useState, type CSSProperties } from "react";
import { useClassroomsList } from "@/hooks/use-classrooms-list";
import { useRosterLayout } from "@/hooks/use-roster-layout";
import { useRosterSheet } from "@/hooks/use-roster-sheet";
import { useStaffList } from "@/hooks/use-staff-list";
import { useTodayEvents } from "@/hooks/use-today-events";
import { sortClassrooms } from "@/lib/classroom-helpers";
import { formatCalendarEntrySummary } from "@/lib/nursery-helpers";
import { RosterClassColumnHeader } from "@/components/roster/roster-class-column-header";
import { RosterStaffSelect } from "@/components/roster/roster-staff-select";
import {
  addDaysToDateKey,
  formatRosterDateHeading,
  formatRosterStaffLabels,
  getRosterCellStaffIds,
  toDateKey,
} from "@/lib/roster-helpers";

type DailyRosterGridProps = {
  nurseryName?: string;
  readOnly?: boolean;
  showEvents?: boolean;
  className?: string;
};

const HEADER_ADD_MENU_ID = "__header_add_menu__";

export function DailyRosterGrid({
  nurseryName = "保育園",
  readOnly = false,
  showEvents = true,
  className,
}: DailyRosterGridProps) {
  const {
    classrooms: loadedClassrooms,
    isLoading: isClassroomsLoading,
    error: classroomsError,
  } = useClassroomsList();
  const { staff, isLoading: isStaffLoading, error: staffError, getStaffName } = useStaffList();

  const classrooms = useMemo(() => sortClassrooms(loadedClassrooms), [loadedClassrooms]);

  const [focusDate, setFocusDate] = useState(() => toDateKey(new Date()));
  /** 開いている「行を追加」メニュー。表の中身ではなく一時的な UI 状態なので画面側で持つ */
  const [addMenuRowId, setAddMenuRowId] = useState<string | null>(null);

  const todayEvents = useTodayEvents(focusDate);
  const {
    columnWidths,
    rowHeights,
    startColumnResize,
    startRowResize,
    restoreRowHeightsForDate,
    forgetRowHeight,
  } = useRosterLayout(focusDate);

  const sheet = useRosterSheet({
    focusDate,
    classrooms,
    onSheetLoaded: restoreRowHeightsForDate,
  });

  const {
    rows,
    assignmentMap,
    scheduleTimeSlots,
    dailyChildCounts,
    isSaving,
    saveMessage,
    hasPublishedSchedule,
    updateTodayChildCount,
    resetTodayChildCount,
    updateCellStaffAtIndex,
    getCellSlotCount,
    changeCellSlotCount,
    updateTimeSlotAt,
    updateNoteRow,
    updateNoteRowLabel,
    runAiGeneration,
  } = sheet;

  const dateHeading = formatRosterDateHeading(focusDate);
  const bodyRowCount = Math.max(rows.length, 1);
  const rosterPrintStyle = {
    "--roster-body-rows": bodyRowCount,
  } as CSSProperties;

  const resolveStaffName = useMemo(
    () => (staffId: string) => getStaffName(staffId),
    [getStaffName],
  );

  const isMasterLoading = isClassroomsLoading || isStaffLoading;
  const masterLoadError = classroomsError ?? staffError;
  const isLoading = isMasterLoading || sheet.isLoading;

  const closeAddMenu = () => setAddMenuRowId(null);

  // 行の追加・削除は「表の中身の変更」と「メニューを閉じる」の 2 つを伴うため、
  // 中身だけを担うフックの関数をここで包んでいる。
  const addScheduleRowAfter = (targetRowId: string) => {
    sheet.addScheduleRowAfter(targetRowId);
    closeAddMenu();
  };

  const addNoteRowAfter = (targetRowId: string) => {
    sheet.addNoteRowAfter(targetRowId);
    closeAddMenu();
  };

  const addScheduleRowFromHeader = () => {
    sheet.addScheduleRowAtTop();
    closeAddMenu();
  };

  const addNoteRowFromHeader = () => {
    sheet.addNoteRowAtTop();
    closeAddMenu();
  };

  const removeRow = (rowId: string) => {
    sheet.removeRow(rowId);
    forgetRowHeight(rowId);
    if (addMenuRowId === rowId) {
      closeAddMenu();
    }
  };

  const handleGenerateFromShift = sheet.generateFromShift;
  const handleSave = sheet.save;

  if (isMasterLoading) {
    return <p className="classes-panel__count">読み込み中…</p>;
  }

  if (masterLoadError) {
    return <p style={{ color: "var(--danger)" }}>{masterLoadError}</p>;
  }

  if (classrooms.length === 0) {
    return (
      <p style={{ color: "var(--muted)" }}>
        クラスが登録されていません。園管理の「クラス管理」でクラスを追加してください。
      </p>
    );
  }

  return (
    <section
      className={[
        "classes-panel classes-panel--scroll-body roster-panel roster-print-layout",
        readOnly ? "roster-panel--readonly" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-label="体制表"
      style={rosterPrintStyle}
    >
      <div className="roster-print-header roster-print-only">
        <h2 className="roster-print-header__title">体制表</h2>
        <p className="roster-print-header__date">{dateHeading}</p>
        <div className="roster-print-header__events">
          <p className="roster-print-header__events-title">本日の行事</p>
          {todayEvents.length === 0 ? (
            <p className="roster-print-header__events-empty">本日の登録行事はありません。</p>
          ) : (
            <ul className="roster-print-header__event-list">
              {todayEvents.map((entry) => (
                <li key={entry.id}>{formatCalendarEntrySummary(entry)}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="classes-panel__fixed no-print">
        <div className="classes-panel__toolbar">
          <p className="classes-panel__count">{dateHeading}</p>
          {!readOnly ? (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="primary-button"
                type="button"
                onClick={runAiGeneration}
                style={{ padding: "8px 14px" }}
              >
                AIで作成
              </button>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                disabled={hasPublishedSchedule !== true}
                title={
                  hasPublishedSchedule === false
                    ? "この月の確認中・確定済み・公開済みシフト表がありません"
                    : hasPublishedSchedule === null
                      ? "確認中..."
                      : "テンプレートにシフト表のスタッフを配置します"
                }
                onClick={() => void handleGenerateFromShift()}
              >
                シフト表から生成
              </button>
              <Link
                href="/roster/template"
                className="secondary-button secondary-button--compact"
                style={{ textDecoration: "none" }}
                title="毎日使い回すテンプレートを編集します"
              >
                テンプレート編集
              </Link>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                disabled={isSaving || isLoading}
                onClick={handleSave}
              >
                {isSaving ? "保存中..." : "保存"}
              </button>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                onClick={() => window.print()}
              >
                印刷
              </button>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                onClick={() => setFocusDate((current) => addDaysToDateKey(current, -1))}
              >
                前日
              </button>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                onClick={() => setFocusDate(toDateKey(new Date()))}
              >
                今日
              </button>
              <button
                className="secondary-button secondary-button--compact"
                type="button"
                onClick={() => setFocusDate((current) => addDaysToDateKey(current, 1))}
              >
                翌日
              </button>
            </div>
          ) : null}
        </div>
        <p style={{ margin: 0, color: "var(--muted)", fontWeight: 600, fontSize: "0.92rem" }}>
          {nurseryName} · 縦軸は
          {scheduleTimeSlots.length > 0
            ? ` ${scheduleTimeSlots[0]}〜${scheduleTimeSlots[scheduleTimeSlots.length - 1]}`
            : " 未設定"}
          、横軸はクラスごとの配置です。
          {readOnly ? "本日の配置を確認できます。" : "各列の「今日」で園児数、各セルで職員を編集できます。"}
        </p>
        {isLoading ? (
          <p style={{ margin: "6px 0 0", color: "var(--muted)", fontWeight: 700, fontSize: "0.82rem" }}>
            保存データを読込中です...
          </p>
        ) : null}
        {!isLoading && saveMessage ? (
          <p style={{ margin: "6px 0 0", color: "var(--muted)", fontWeight: 700, fontSize: "0.82rem" }}>
            {saveMessage}
          </p>
        ) : null}
        {showEvents ? (
          <section className="roster-sheet-head">
            <div className="roster-sheet-head__events">
              <p className="roster-sheet-head__title">本日の行事</p>
              {todayEvents.length === 0 ? (
                <p className="roster-sheet-head__empty">本日の登録行事はありません。</p>
              ) : (
                <ul className="roster-sheet-head__event-list">
                  {todayEvents.map((entry) => (
                    <li key={entry.id}>{formatCalendarEntrySummary(entry)}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : null}
      </div>

      <div className="classes-panel__scroll-region roster-grid-wrap roster-print-table-wrap">
        <table className="roster-grid roster-print-table">
            <thead>
              <tr>
                <th className="roster-grid__corner" scope="col">
                  <div className="roster-grid__time-header">
                    <span>時間</span>
                  </div>
                  <div className="roster-grid__time-cell-tools no-print">
                    <button
                      type="button"
                      className="roster-grid__required-btn"
                      aria-label="末尾に行を追加"
                      onClick={() =>
                        setAddMenuRowId((current) =>
                          current === HEADER_ADD_MENU_ID ? null : HEADER_ADD_MENU_ID,
                        )
                      }
                    >
                      ＋
                    </button>
                    {addMenuRowId === HEADER_ADD_MENU_ID ? (
                      <div className="roster-grid__add-row-menu roster-grid__add-row-menu--down">
                        <button type="button" onClick={addScheduleRowFromHeader}>
                          スケジュール行
                        </button>
                        <button type="button" onClick={addNoteRowFromHeader}>
                          備考行
                        </button>
                      </div>
                    ) : null}
                  </div>
                </th>
                {classrooms.map((classroom) => (
                  <th
                    key={classroom.id}
                    className="roster-grid__class"
                    scope="col"
                    style={{
                      width: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                      minWidth: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                    }}
                  >
                    <RosterClassColumnHeader
                      classroom={classroom}
                      focusDate={focusDate}
                      dailyChildCounts={dailyChildCounts}
                      onTodayCountChange={updateTodayChildCount}
                      onTodayCountReset={resetTodayChildCount}
                    />
                    <div
                      className="roster-grid__col-resizer no-print"
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`${classroom.name} 列幅を調整`}
                      onMouseDown={(event) => startColumnResize(classroom.id, event)}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isTopBodyRow = rows[0]?.id === row.id;
                if (row.kind === "note") {
                  return (
                    <tr
                      key={row.id}
                      className="roster-grid__note-row roster-grid__body-row"
                      style={{
                        height: rowHeights[row.id] ? `${rowHeights[row.id]}px` : undefined,
                      }}
                    >
                      <th
                        className={
                          addMenuRowId === row.id
                            ? "roster-grid__time roster-grid__time--menu-open"
                            : "roster-grid__time"
                        }
                        scope="row"
                      >
                        <textarea
                          className="roster-grid__note-time-input no-print"
                          value={row.label}
                          placeholder="記入"
                          aria-label="備考行の時間列メモ"
                          onChange={(event) => updateNoteRowLabel(row.id, event.target.value)}
                        />
                        <span className="roster-grid__print-value roster-print-only">
                          {row.label ? row.label : "—"}
                        </span>
                        <div className="roster-grid__time-cell-tools no-print">
                          <button
                            type="button"
                            className="roster-grid__required-btn"
                            aria-label="この行を削除"
                            onClick={() => removeRow(row.id)}
                          >
                            −
                          </button>
                          <button
                            type="button"
                            className="roster-grid__required-btn"
                            aria-label="この行の下に行を追加"
                            onClick={() =>
                              setAddMenuRowId((current) => (current === row.id ? null : row.id))
                            }
                          >
                            ＋
                          </button>
                          {addMenuRowId === row.id ? (
                            <div
                              className={
                                isTopBodyRow
                                  ? "roster-grid__add-row-menu roster-grid__add-row-menu--down"
                                  : "roster-grid__add-row-menu"
                              }
                            >
                              <button type="button" onClick={() => addScheduleRowAfter(row.id)}>
                                スケジュール行
                              </button>
                              <button type="button" onClick={() => addNoteRowAfter(row.id)}>
                                備考行
                              </button>
                            </div>
                          ) : null}
                        </div>
                        <div
                          className="roster-grid__row-resizer no-print"
                          role="separator"
                          aria-orientation="horizontal"
                          aria-label="行の高さを調整"
                          onMouseDown={(event) => startRowResize(row.id, event)}
                        />
                      </th>
                      {classrooms.map((classroom) => {
                        const noteValue = row.notesByClassroom[classroom.id] ?? "";
                        return (
                          <td
                            key={`${row.id}-${classroom.id}`}
                            className="roster-grid__note-cell"
                            style={{
                              width: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                              minWidth: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                            }}
                          >
                            <textarea
                              className="roster-grid__note-input no-print"
                              value={noteValue}
                              placeholder="記入"
                              aria-label={`${classroom.name} の備考`}
                              onChange={(event) =>
                                updateNoteRow(row.id, classroom.id, event.target.value)
                              }
                            />
                            <span className="roster-grid__print-value roster-print-only">
                              {noteValue ? noteValue : "—"}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                }

                const timeSlot = row.timeSlot;
                return (
                  <tr
                    key={row.id}
                    className="roster-grid__body-row"
                    style={{
                      height: rowHeights[row.id] ? `${rowHeights[row.id]}px` : undefined,
                    }}
                  >
                    <th
                      className={
                        addMenuRowId === row.id
                          ? "roster-grid__time roster-grid__time--menu-open"
                          : "roster-grid__time"
                      }
                      scope="row"
                    >
                      <div className="roster-grid__time-editor">
                        <span className="roster-print-only">{timeSlot}</span>
                        <input
                          type="time"
                          step={1800}
                          className="roster-grid__time-input"
                          value={timeSlot}
                          onChange={(event) => updateTimeSlotAt(row.id, event.target.value)}
                        />
                      </div>
                      <div className="roster-grid__time-cell-tools no-print">
                        <button
                          type="button"
                          className="roster-grid__required-btn"
                          aria-label="この行を削除"
                          onClick={() => removeRow(row.id)}
                        >
                          −
                        </button>
                        <button
                          type="button"
                          className="roster-grid__required-btn"
                          aria-label="この行の下に行を追加"
                          onClick={() =>
                            setAddMenuRowId((current) => (current === row.id ? null : row.id))
                          }
                        >
                          ＋
                        </button>
                        {addMenuRowId === row.id ? (
                          <div
                            className={
                              isTopBodyRow
                                ? "roster-grid__add-row-menu roster-grid__add-row-menu--down"
                                : "roster-grid__add-row-menu"
                            }
                          >
                            <button type="button" onClick={() => addScheduleRowAfter(row.id)}>
                              スケジュール行
                            </button>
                            <button type="button" onClick={() => addNoteRowAfter(row.id)}>
                              備考行
                            </button>
                          </div>
                        ) : null}
                      </div>
                      <div
                        className="roster-grid__row-resizer no-print"
                        role="separator"
                        aria-orientation="horizontal"
                        aria-label="行の高さを調整"
                        onMouseDown={(event) => startRowResize(row.id, event)}
                      />
                    </th>
                    {classrooms.map((classroom) => {
                      const hasTimeValue = Boolean(timeSlot);
                      const staffIds = getRosterCellStaffIds(
                        assignmentMap,
                        classroom.id,
                        row.id,
                      );
                      const slotCount = getCellSlotCount(
                        classroom.id,
                        row.id,
                        staffIds.length,
                      );
                      const slots = Array.from({ length: slotCount }, (_, index) => staffIds[index] ?? "");
                      const printLabels = formatRosterStaffLabels(staffIds, resolveStaffName);
                      const printValue = printLabels.length > 0 ? printLabels.join(" / ") : "—";

                      return (
                        <td
                          key={`${classroom.id}-${row.id}`}
                          className="roster-grid__cell"
                          style={{
                            width: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                            minWidth: columnWidths[classroom.id] ? `${columnWidths[classroom.id]}px` : undefined,
                          }}
                        >
                          <div className="roster-grid__required-controls">
                            <button
                              type="button"
                              className="roster-grid__required-btn"
                              aria-label={`${classroom.name} ${timeSlot} の職員欄を減らす`}
                              disabled={!hasTimeValue}
                              onClick={() =>
                                changeCellSlotCount(row.id, classroom.id, -1, staffIds)
                              }
                            >
                              −
                            </button>
                            <button
                              type="button"
                              className="roster-grid__required-btn"
                              aria-label={`${classroom.name} ${timeSlot} の職員欄を増やす`}
                              disabled={!hasTimeValue}
                              onClick={() =>
                                changeCellSlotCount(row.id, classroom.id, 1, staffIds)
                              }
                            >
                              ＋
                            </button>
                          </div>
                          <span className="roster-grid__print-value roster-print-only">
                            {printValue}
                          </span>
                          <div className="roster-grid__editors">
                            {slots.length === 0 ? (
                              <span className="roster-grid__empty">—</span>
                            ) : (
                              slots.map((staffId, slotIndex) => (
                                <RosterStaffSelect
                                  key={`${classroom.id}-${row.id}-${slotIndex}`}
                                  staff={staff}
                                  value={staffId}
                                  excludedStaffIds={slots.filter((_, index) => index !== slotIndex)}
                                  ariaLabel={`${classroom.name} ${timeSlot} の職員${slotIndex + 1}`}
                                  disabled={!hasTimeValue}
                                  onChange={(nextStaffId) =>
                                    updateCellStaffAtIndex(
                                      row.id,
                                      classroom.id,
                                      slotIndex,
                                      nextStaffId,
                                    )
                                  }
                                />
                              ))
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
        </table>
      </div>
    </section>
  );
}

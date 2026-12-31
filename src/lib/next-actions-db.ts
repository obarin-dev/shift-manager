import { isClosedDate } from "@/lib/holiday-settings";
import { buildNextActions, type NextAction } from "@/lib/next-actions";
import { getRequestDeadlineDay } from "@/lib/nursery-db";
import { getHolidaySettings } from "@/lib/nursery-holiday-settings-db";
import { getTodayJst } from "@/lib/nursery-time";
import { hasRosterSheet } from "@/lib/roster-db";
import { shiftTargetMonth } from "@/lib/shift-helpers";
import { getShiftScheduleStatus } from "@/lib/shift-schedule-db";
import { countStaffWithRequestsInMonth, countSubmittedRequestsInMonth } from "@/lib/staff-request-db";

export async function getNextActions(
  nurseryId: string,
  canPublish: boolean,
  today: string = getTodayJst(),
): Promise<NextAction[]> {
  const thisMonth = today.slice(0, 7);
  const nextMonth = shiftTargetMonth(thisMonth, 1);

  const [
    thisStatus,
    nextStatus,
    thisCount,
    nextCount,
    requestedStaffCount,
    requestDeadlineDay,
    hasTodayRoster,
    holidaySettings,
  ] = await Promise.all([
    getShiftScheduleStatus(thisMonth, nurseryId),
    getShiftScheduleStatus(nextMonth, nurseryId),
    countSubmittedRequestsInMonth(nurseryId, thisMonth, today),
    countSubmittedRequestsInMonth(nurseryId, nextMonth, today),
    countStaffWithRequestsInMonth(nurseryId, nextMonth),
    getRequestDeadlineDay(nurseryId),
    hasRosterSheet(today, nurseryId),
    getHolidaySettings(nurseryId),
  ]);

  return buildNextActions({
    today,
    thisMonth: { month: thisMonth, status: thisStatus, pendingRequestCount: thisCount },
    nextMonth: { month: nextMonth, status: nextStatus, pendingRequestCount: nextCount },
    requestedStaffCount,
    requestDeadlineDay,
    hasTodayRoster,
    isTodayClosed: isClosedDate(today, holidaySettings),
    canPublish,
  });
}

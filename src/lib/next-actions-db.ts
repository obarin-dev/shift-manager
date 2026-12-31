import { isClosedDate } from "@/lib/holiday-settings";
import { buildNextActions, type MonthSummary, type NextAction } from "@/lib/next-actions";
import { getRequestDeadlineDay } from "@/lib/nursery-db";
import { getHolidaySettings } from "@/lib/nursery-holiday-settings-db";
import { getTodayJst } from "@/lib/nursery-time";
import { hasRosterSheet } from "@/lib/roster-db";
import { shiftTargetMonth } from "@/lib/shift-helpers";
import { getShiftScheduleStatus } from "@/lib/shift-schedule-db";
import { countStaffWithRequestsInMonth, countSubmittedRequestsInMonth } from "@/lib/staff-request-db";

async function getMonthSummary(
  nurseryId: string,
  month: string,
  today: string,
): Promise<MonthSummary> {
  const schedule = await getShiftScheduleStatus(month, nurseryId);
  const publishedAt = schedule?.publishedAt ?? null;

  return {
    month,
    status: schedule?.status ?? null,
    hasBeenPublished: publishedAt !== null,
    pendingRequestCount: await countSubmittedRequestsInMonth(nurseryId, month, today, publishedAt),
  };
}

export async function getNextActions(
  nurseryId: string,
  canPublish: boolean,
  today: string = getTodayJst(),
): Promise<NextAction[]> {
  const thisMonthKey = today.slice(0, 7);
  const nextMonthKey = shiftTargetMonth(thisMonthKey, 1);

  const [
    thisMonth,
    nextMonth,
    requestedStaffCount,
    requestDeadlineDay,
    hasTodayRoster,
    holidaySettings,
  ] = await Promise.all([
    getMonthSummary(nurseryId, thisMonthKey, today),
    getMonthSummary(nurseryId, nextMonthKey, today),
    countStaffWithRequestsInMonth(nurseryId, nextMonthKey),
    getRequestDeadlineDay(nurseryId),
    hasRosterSheet(today, nurseryId),
    getHolidaySettings(nurseryId),
  ]);

  return buildNextActions({
    today,
    thisMonth,
    nextMonth,
    requestedStaffCount,
    requestDeadlineDay,
    hasTodayRoster,
    isTodayClosed: isClosedDate(today, holidaySettings),
    canPublish,
  });
}

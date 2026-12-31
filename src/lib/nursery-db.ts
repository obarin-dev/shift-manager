import type { Nursery } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { NurseryProfile } from "@/lib/nursery-helpers";
import { formatDbTime, parseTimeToDate } from "@/lib/nursery-time";

export const DEFAULT_NURSERY_ID = "nursery-hoshinoko";

export function toNurseryProfile(record: Nursery): NurseryProfile {
  return {
    name: record.name,
    address: record.address ?? "",
    phone_number: record.phone_number ?? "",
    open_time: record.open_time ? formatDbTime(record.open_time) : "",
    close_time: record.close_time ? formatDbTime(record.close_time) : "",
    extended_close_time: record.extended_close_time
      ? formatDbTime(record.extended_close_time)
      : "",
  };
}

export async function getPrimaryNursery() {
  return prisma.nursery.findFirst({
    orderBy: { created_at: "asc" },
  });
}

export async function getActiveNurseryId(): Promise<string> {
  const nursery = await getPrimaryNursery();
  return nursery?.id ?? DEFAULT_NURSERY_ID;
}

export async function resolveNurseryId(nurseryId?: string): Promise<string> {
  return nurseryId ?? getActiveNurseryId();
}

export async function getPrimaryNurseryName(): Promise<string> {
  const nursery = await getPrimaryNursery();
  return nursery?.name ?? "保育園";
}

export async function getPrimaryNurseryProfile() {
  const nursery = await getPrimaryNursery();
  return nursery ? toNurseryProfile(nursery) : null;
}

/** 翌月分の希望の締切日（毎月 ○ 日）。決めていなければ null */
export async function getRequestDeadlineDay(nurseryId?: string): Promise<number | null> {
  const nursery = await prisma.nursery.findUnique({
    where: { id: await resolveNurseryId(nurseryId) },
    select: { request_deadline_day: true },
  });
  return nursery?.request_deadline_day ?? null;
}

export async function updateRequestDeadlineDay(
  day: number | null,
  nurseryId?: string,
): Promise<number | null> {
  const nursery = await prisma.nursery.update({
    where: { id: await resolveNurseryId(nurseryId) },
    data: { request_deadline_day: day },
    select: { request_deadline_day: true },
  });
  return nursery.request_deadline_day;
}

export async function getOnboardingStatus(nurseryId: string) {
  const [nursery, shiftTypeCount, staffCount, classroomCount] = await Promise.all([
    prisma.nursery.findUnique({
      where: { id: nurseryId },
      select: { open_time: true, weekly_closed_weekdays: true, close_on_public_holidays: true, holiday_settings_confirmed: true },
    }),
    prisma.shiftType.count({ where: { nursery_id: nurseryId } }),
    prisma.staff.count({
      where: {
        nursery_id: nurseryId,
        OR: [{ role: { not: "admin" } }, { role: null }],
      },
    }),
    prisma.classroom.count({ where: { nursery_id: nurseryId } }),
  ]);

  return {
    nursingHours: nursery?.open_time != null,
    shiftTypes: shiftTypeCount >= 1,
    holidaySettings:
      nursery?.holiday_settings_confirmed === true ||
      (nursery?.weekly_closed_weekdays ?? []).length >= 1 ||
      nursery?.close_on_public_holidays === true,
    staff: staffCount >= 1,
    classes: classroomCount >= 1,
  };
}

export async function updatePrimaryNurseryProfile(input: NurseryProfile) {
  const nursery = await getPrimaryNursery();

  if (!nursery) {
    return null;
  }

  const row = await prisma.nursery.update({
    where: { id: nursery.id },
    data: {
      name: input.name.trim(),
      address: input.address.trim() || null,
      phone_number: input.phone_number.trim() || null,
      open_time: parseTimeToDate(input.open_time),
      close_time: parseTimeToDate(input.close_time),
      extended_close_time: input.extended_close_time.trim()
        ? parseTimeToDate(input.extended_close_time)
        : null,
    },
  });

  return toNurseryProfile(row);
}

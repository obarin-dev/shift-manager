import type {
  StaffRequest as PrismaStaffRequest,
  StaffRequestStatus,
  StaffRequestType,
} from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { formatDbDate, getTodayJst, parseDateToDb } from "@/lib/nursery-time";

export type StaffRequestTypeLabel = "休み希望" | "出勤希望" | "時間相談";
export type StaffRequestStatusLabel = "提出済み" | "承認" | "要確認";

export type StaffRequestPayload = {
  id: string;
  date: string;
  type: StaffRequestTypeLabel;
  time: string;
  memo: string;
  status: StaffRequestStatusLabel;
};

export type StaffRequestWriteInput = {
  date: string;
  type: StaffRequestTypeLabel;
  time: string;
  memo?: string;
};

export type StaffRequestOwner = {
  nurseryId: string;
  staffId: string;
};

export type AdminStaffRequestItem = StaffRequestPayload & {
  staffName: string;
  staffId: string;
  submittedAt: string;
};

export type AdminStaffRequestGroup = {
  staffId: string;
  staffName: string;
  requests: AdminStaffRequestItem[];
};

const TYPE_TO_DB: Record<StaffRequestTypeLabel, StaffRequestType> = {
  休み希望: "day_off",
  出勤希望: "work",
  時間相談: "time_consultation",
};

const TYPE_FROM_DB: Record<StaffRequestType, StaffRequestTypeLabel> = {
  day_off: "休み希望",
  work: "出勤希望",
  time_consultation: "時間相談",
};

const STATUS_FROM_DB: Record<StaffRequestStatus, StaffRequestStatusLabel> = {
  submitted: "提出済み",
  approved: "承認",
  needs_review: "要確認",
};

function isStaffRequestDuplicateError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    (error.meta.target as string[]).includes("staff_id") &&
    (error.meta.target as string[]).includes("request_date")
  );
}

function normalizeMemo(memo?: string) {
  const trimmed = memo?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function toStaffRequestPayload(row: PrismaStaffRequest): StaffRequestPayload {
  return {
    id: row.id,
    date: formatDbDate(row.request_date),
    type: TYPE_FROM_DB[row.request_type],
    time: row.time_preference,
    memo: row.memo ?? "",
    status: STATUS_FROM_DB[row.status],
  };
}

export async function findRequestForStatusUpdate(
  nurseryId: string,
  requestId: string,
): Promise<{ id: string; staff_id: string; status: string } | null> {
  return prisma.staffRequest.findFirst({
    where: { id: requestId, nursery_id: nurseryId },
    select: { id: true, staff_id: true, status: true },
  });
}

export async function setRequestStatus(
  nurseryId: string,
  requestId: string,
  newStatus: "approved" | "needs_review" | "submitted",
): Promise<{ id: string; status: string } | null> {
  const result = await prisma.staffRequest.updateMany({
    where: { id: requestId, nursery_id: nurseryId },
    data: { status: newStatus },
  });
  if (result.count === 0) return null;
  return { id: requestId, status: newStatus };
}

export async function countSubmittedRequests(nurseryId: string): Promise<number> {
  return prisma.staffRequest.count({
    where: { nursery_id: nurseryId, status: "submitted" },
  });
}

/** "YYYY-MM" の翌月 1 日 0 時（UTC）。月の範囲を絞り込むときの上限に使う */
function getNextMonthStart(targetMonth: string) {
  const date = new Date(`${targetMonth}-01T00:00:00.000Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date;
}

/** その月の希望を 1 件でも出した職員の人数。無効にした職員は一覧に出ないため含めない */
export async function countStaffWithRequestsInMonth(
  nurseryId: string,
  targetMonth: string,
): Promise<number> {
  const rows = await prisma.staffRequest.groupBy({
    by: ["staff_id"],
    where: {
      nursery_id: nurseryId,
      staff: { is_active: true },
      request_date: {
        gte: parseDateToDb(`${targetMonth}-01`),
        lt: getNextMonthStart(targetMonth),
      },
    },
  });
  return rows.length;
}

/**
 * その月の、まだ承認されていない希望を数える。
 *
 * - 過ぎた日の希望はもう反映できず、無効にした職員の希望は一覧に出ないため、含めない
 * - 公開済みの月は `submittedAfter` に公開日時を渡す。管理者が取り下げた希望も
 *   submitted に戻るので、渡さないと「公開後に届いた希望」と区別できない
 */
export async function countSubmittedRequestsInMonth(
  nurseryId: string,
  targetMonth: string,
  today: string,
  submittedAfter: Date | null = null,
): Promise<number> {
  const monthStart = `${targetMonth}-01`;

  return prisma.staffRequest.count({
    where: {
      nursery_id: nurseryId,
      status: "submitted",
      staff: { is_active: true },
      ...(submittedAfter ? { created_at: { gt: submittedAfter } } : {}),
      request_date: {
        gte: parseDateToDb(today > monthStart ? today : monthStart),
        lt: getNextMonthStart(targetMonth),
      },
    },
  });
}

export async function listStaffRequests(owner: StaffRequestOwner) {
  const todayBoundary = parseDateToDb(getTodayJst());

  const rows = await prisma.staffRequest.findMany({
    where: {
      nursery_id: owner.nurseryId,
      staff_id: owner.staffId,
      request_date: { gte: todayBoundary },
    },
    orderBy: [{ request_date: "asc" }, { created_at: "asc" }],
  });

  return rows.map(toStaffRequestPayload);
}

function toAdminStaffRequestItem(
  row: PrismaStaffRequest & {
    staff: { name: string };
  },
): AdminStaffRequestItem {
  return {
    ...toStaffRequestPayload(row),
    staffId: row.staff_id,
    staffName: row.staff.name,
    submittedAt: row.created_at.toISOString(),
  };
}

export async function listAdminStaffRequestGroups(
  nurseryId: string,
): Promise<AdminStaffRequestGroup[]> {
  const todayBoundary = parseDateToDb(getTodayJst());

  const [staffRows, requestRows] = await Promise.all([
    prisma.staff.findMany({
      where: { nursery_id: nurseryId, is_active: true },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.staffRequest.findMany({
      where: { nursery_id: nurseryId, request_date: { gte: todayBoundary } },
      include: {
        staff: { select: { name: true } },
      },
      orderBy: [{ request_date: "asc" }, { created_at: "desc" }],
    }),
  ]);

  const requestsByStaffId = new Map<string, AdminStaffRequestItem[]>();

  for (const row of requestRows) {
    const item = toAdminStaffRequestItem(row);
    const existing = requestsByStaffId.get(row.staff_id);
    if (existing) {
      existing.push(item);
    } else {
      requestsByStaffId.set(row.staff_id, [item]);
    }
  }

  return staffRows.map((staff) => ({
    staffId: staff.id,
    staffName: staff.name,
    requests: requestsByStaffId.get(staff.id) ?? [],
  }));
}

export async function listAdminStaffRequestGroupsForMonth(
  nurseryId: string,
  targetMonth: string,
): Promise<AdminStaffRequestGroup[]> {
  const [staffRows, requestRows] = await Promise.all([
    prisma.staff.findMany({
      where: { nursery_id: nurseryId, is_active: true },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.staffRequest.findMany({
      where: {
        nursery_id: nurseryId,
        request_date: {
          gte: parseDateToDb(`${targetMonth}-01`),
          lt: parseDateToDb((() => {
            const [y, m] = targetMonth.split("-").map(Number);
            return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
          })()),
        },
      },
      include: {
        staff: { select: { name: true } },
      },
      orderBy: [{ request_date: "asc" }, { created_at: "desc" }],
    }),
  ]);

  const requestsByStaffId = new Map<string, AdminStaffRequestItem[]>();

  for (const row of requestRows) {
    const item = toAdminStaffRequestItem(row);
    const existing = requestsByStaffId.get(row.staff_id);
    if (existing) {
      existing.push(item);
    } else {
      requestsByStaffId.set(row.staff_id, [item]);
    }
  }

  return staffRows
    .map((staff) => ({
      staffId: staff.id,
      staffName: staff.name,
      requests: requestsByStaffId.get(staff.id) ?? [],
    }))
    .filter((group) => group.requests.length > 0);
}

export async function createStaffRequest(
  owner: StaffRequestOwner,
  input: StaffRequestWriteInput,
): Promise<StaffRequestPayload | "duplicate"> {
  const requestDate = parseDateToDb(input.date);
  const requestType = TYPE_TO_DB[input.type];

  try {
    const row = await prisma.staffRequest.create({
      data: {
        nursery_id: owner.nurseryId,
        staff_id: owner.staffId,
        request_date: requestDate,
        request_type: requestType,
        time_preference: input.time.trim(),
        memo: normalizeMemo(input.memo),
        status: "submitted",
      },
    });
    return toStaffRequestPayload(row);
  } catch (error) {
    if (isStaffRequestDuplicateError(error)) return "duplicate";
    throw error;
  }
}

export async function updateStaffRequest(
  owner: StaffRequestOwner,
  id: string,
  input: StaffRequestWriteInput,
): Promise<StaffRequestPayload | "duplicate" | "locked" | null> {
  const requestDate = parseDateToDb(input.date);
  const requestType = TYPE_TO_DB[input.type];

  const existing = await prisma.staffRequest.findFirst({
    where: {
      id,
      nursery_id: owner.nurseryId,
      staff_id: owner.staffId,
    },
  });

  if (!existing) {
    return null;
  }

  if (existing.status !== "submitted") {
    return "locked";
  }

  try {
    const row = await prisma.staffRequest.update({
      where: { id, nursery_id: owner.nurseryId, staff_id: owner.staffId, status: "submitted" },
      data: {
        request_date: requestDate,
        request_type: requestType,
        time_preference: input.time.trim(),
        memo: normalizeMemo(input.memo),
        // 書き直しは出し直しとして扱う。古いままだと、勤務表の公開後に書き直した希望を
        // 「公開後に届いた希望」として数えられない（updated_at は取り下げでも変わる）
        created_at: new Date(),
      },
    });
    return toStaffRequestPayload(row);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (isStaffRequestDuplicateError(error)) return "duplicate";
      if (error.code === "P2025") {
        const stillExists = await prisma.staffRequest.findFirst({
          where: { id, nursery_id: owner.nurseryId, staff_id: owner.staffId },
          select: { id: true },
        });
        return stillExists ? "locked" : null;
      }
    }
    throw error;
  }
}

export async function deleteStaffRequest(owner: StaffRequestOwner, id: string) {
  const existing = await prisma.staffRequest.findFirst({
    where: {
      id,
      nursery_id: owner.nurseryId,
      staff_id: owner.staffId,
    },
    select: { id: true, status: true },
  });

  if (!existing) {
    return false;
  }

  if (existing.status !== "submitted") {
    return "locked" as const;
  }

  try {
    await prisma.staffRequest.delete({ where: { id, status: "submitted" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      const stillExists = await prisma.staffRequest.findFirst({
        where: { id, nursery_id: owner.nurseryId, staff_id: owner.staffId },
        select: { id: true },
      });
      return stillExists ? "locked" as const : false;
    }
    throw error;
  }
  return true;
}

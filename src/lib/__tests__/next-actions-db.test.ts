import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    nursery: { findUnique: vi.fn() },
    rosterSheet: { count: vi.fn() },
    shiftSchedule: { findUnique: vi.fn() },
    staffRequest: { count: vi.fn(), groupBy: vi.fn() },
  },
}));

import { getNextActions } from "@/lib/next-actions-db";
import { prisma } from "@/lib/prisma";

const NURSERY_ID = "nursery-1";
const TODAY = "2026-12-21";
const PUBLISHED_AT = new Date("2026-12-18T03:00:00.000Z");

/** 今月（12 月）は公開済み。来月（1 月）の状態だけ差し替える */
function mockNextMonth(schedule: { status: string; published_at: Date | null } | null) {
  vi.mocked(prisma.shiftSchedule.findUnique).mockImplementation(((args: {
    where: { nursery_id_target_month: { target_month: string } };
  }) =>
    Promise.resolve(
      args.where.nursery_id_target_month.target_month === "2027-01"
        ? schedule
        : { status: "published", published_at: PUBLISHED_AT },
    )) as never);
}

/** 来月ぶんの希望を数えたときの条件 */
function nextMonthCountWhere() {
  const call = vi
    .mocked(prisma.staffRequest.count)
    .mock.calls.map(([args]) => args?.where as Record<string, unknown>)
    .find((where) => (where.request_date as { gte: Date }).gte.toISOString().startsWith("2027-01"));
  return call!;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.nursery.findUnique).mockResolvedValue({
    request_deadline_day: 20,
    weekly_closed_weekdays: [],
    close_on_public_holidays: false,
    calendar_entries: [],
  } as never);
  vi.mocked(prisma.rosterSheet.count).mockResolvedValue(1);
  vi.mocked(prisma.staffRequest.count).mockResolvedValue(0);
  vi.mocked(prisma.staffRequest.groupBy).mockResolvedValue([]);
  mockNextMonth(null);
});

describe("getNextActions", () => {
  it("勤務表が無い月は、届いた希望をすべて数える", async () => {
    await getNextActions(NURSERY_ID, true, TODAY);
    expect(nextMonthCountWhere()).not.toHaveProperty("created_at");
  });

  it.each(["published", "draft"])(
    "公開したことがある月（%s）は、公開後に出された希望だけを数える（取り下げた希望を含めない）",
    async (status) => {
      mockNextMonth({ status, published_at: PUBLISHED_AT });
      await getNextActions(NURSERY_ID, true, TODAY);
      expect(nextMonthCountWhere()).toMatchObject({ created_at: { gt: PUBLISHED_AT } });
    },
  );

  it("無効にした職員の希望は、件数にも人数にも含めない", async () => {
    await getNextActions(NURSERY_ID, true, TODAY);
    expect(nextMonthCountWhere()).toMatchObject({ staff: { is_active: true } });
    expect(vi.mocked(prisma.staffRequest.groupBy).mock.calls[0]?.[0]?.where).toMatchObject({
      staff: { is_active: true },
    });
  });

  it("公開後に直して保存した月は、もう一度公開するよう案内する", async () => {
    mockNextMonth({ status: "draft", published_at: PUBLISHED_AT });
    const actions = await getNextActions(NURSERY_ID, true, TODAY);
    expect(actions.map((action) => action.title)).toEqual([
      "直した1月の勤務表を、もう一度公開しましょう",
    ]);
  });
});

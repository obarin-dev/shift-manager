import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    staffRequest: { findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { setRequestStatus, updateStaffRequest } from "@/lib/staff-request-db";

const NOW = new Date("2026-12-25T03:00:00.000Z");
const OWNER = { nurseryId: "nursery-1", staffId: "staff-1" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: NOW });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("希望の提出日時（created_at）", () => {
  it("職員が書き直すと、出し直した日時になる", async () => {
    vi.mocked(prisma.staffRequest.findFirst).mockResolvedValue({ status: "submitted" } as never);
    vi.mocked(prisma.staffRequest.update).mockResolvedValue({
      id: "r-1",
      request_date: new Date("2027-01-15T00:00:00.000Z"),
      request_type: "day_off",
      time_preference: "終日",
      memo: null,
      status: "submitted",
    } as never);

    await updateStaffRequest(OWNER, "r-1", { date: "2027-01-15", type: "休み希望", time: "終日" });

    expect(vi.mocked(prisma.staffRequest.update).mock.calls[0]?.[0].data).toMatchObject({
      created_at: NOW,
    });
  });

  it("管理者が取り下げても変わらない", async () => {
    vi.mocked(prisma.staffRequest.updateMany).mockResolvedValue({ count: 1 });

    await setRequestStatus("nursery-1", "r-1", "submitted");

    expect(vi.mocked(prisma.staffRequest.updateMany).mock.calls[0]?.[0].data).toEqual({
      status: "submitted",
    });
  });
});

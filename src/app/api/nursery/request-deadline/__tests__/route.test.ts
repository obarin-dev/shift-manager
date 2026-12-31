import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SessionData } from "@/lib/auth-session";

vi.mock("@/lib/auth-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth-session")>();
  return { ...actual, getSession: vi.fn() };
});

vi.mock("@/lib/nursery-db", () => ({
  getRequestDeadlineDay: vi.fn(),
  updateRequestDeadlineDay: vi.fn(),
}));

import { getSession } from "@/lib/auth-session";
import { getRequestDeadlineDay, updateRequestDeadlineDay } from "@/lib/nursery-db";
import { GET, PATCH } from "../route";

function session(role: SessionData["role"]): SessionData {
  return { userId: "u-1", nurseryId: "nursery-hoshinoko", role, email: "a@example.com" };
}

function patch(body: string) {
  return PATCH(
    new Request("http://localhost/api/nursery/request-deadline", { method: "PATCH", body }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSession).mockResolvedValue(session("admin"));
  vi.mocked(updateRequestDeadlineDay).mockImplementation(async (day) => day);
});

describe("GET /api/nursery/request-deadline", () => {
  it.each(["admin", "manager"] as const)("%s は取得できる", async (role) => {
    vi.mocked(getSession).mockResolvedValue(session(role));
    vi.mocked(getRequestDeadlineDay).mockResolvedValue(20);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { deadline_day: 20 } });
  });

  it("staff は 403、未認証は 401", async () => {
    vi.mocked(getSession).mockResolvedValue(session("staff"));
    expect((await GET()).status).toBe(403);
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it("DB エラーは 500", async () => {
    vi.mocked(getRequestDeadlineDay).mockRejectedValue(new Error("db"));
    expect((await GET()).status).toBe(500);
  });
});

describe("PATCH /api/nursery/request-deadline", () => {
  it.each([1, 25, null])("%s は保存できる", async (day) => {
    const res = await patch(JSON.stringify({ deadline_day: day }));
    expect(res.status).toBe(200);
    expect(updateRequestDeadlineDay).toHaveBeenCalledWith(day);
  });

  it.each(["0", "26", "1.5", '"20"', "[]"])("%s は 400", async (day) => {
    const res = await patch(`{"deadline_day": ${day}}`);
    expect(res.status).toBe(400);
    expect(updateRequestDeadlineDay).not.toHaveBeenCalled();
  });

  it.each(["{}", "null", "not json"])("本文が %s なら 400（「決めない」と取り違えない）", async (body) => {
    expect((await patch(body)).status).toBe(400);
    expect(updateRequestDeadlineDay).not.toHaveBeenCalled();
  });

  it.each(["manager", "staff"] as const)("%s は 403", async (role) => {
    vi.mocked(getSession).mockResolvedValue(session(role));
    expect((await patch('{"deadline_day": 20}')).status).toBe(403);
    expect(updateRequestDeadlineDay).not.toHaveBeenCalled();
  });

  it("未認証は 401", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await patch('{"deadline_day": 20}')).status).toBe(401);
  });

  it("DB エラーは 500", async () => {
    vi.mocked(updateRequestDeadlineDay).mockRejectedValue(new Error("db"));
    expect((await patch('{"deadline_day": 20}')).status).toBe(500);
  });
});

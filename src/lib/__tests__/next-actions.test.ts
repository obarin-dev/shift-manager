import { describe, it, expect } from "vitest";
import { buildNextActions, type NextActionInput } from "@/lib/next-actions";

/** 今日は 12/21 で、希望の締切（20 日）の翌日。今月は公開済み、来月はまだ無い */
function input(overrides: Partial<NextActionInput> = {}): NextActionInput {
  return {
    today: "2026-12-21",
    thisMonth: { month: "2026-12", status: "published", hasBeenPublished: true, pendingRequestCount: 0 },
    nextMonth: { month: "2027-01", status: null, hasBeenPublished: false, pendingRequestCount: 0 },
    requestedStaffCount: 0,
    requestDeadlineDay: 20,
    hasTodayRoster: true,
    isTodayClosed: false,
    canPublish: true,
    ...overrides,
  };
}

const titles = (overrides: Partial<NextActionInput> = {}) =>
  buildNextActions(input(overrides)).map((action) => action.title);

describe("buildNextActions", () => {
  it("来月の勤務表が無ければ、その月を開くリンクで案内する", () => {
    const [action] = buildNextActions(input());
    expect(action?.title).toBe("1月の勤務表を作りましょう");
    expect(action?.href).toBe("/shifts?month=2027-01");
  });

  it("届いている希望の件数を添える", () => {
    const [action] = buildNextActions(
      input({ nextMonth: { month: "2027-01", status: null, hasBeenPublished: false, pendingRequestCount: 3 } }),
    );
    expect(action?.detail).toBe(
      "希望の締切（12月20日）が過ぎました。職員の希望が 3 件届いています。",
    );
  });

  it("今月の勤務表 → 今日の体制表 → 来月の勤務表の順に並べる", () => {
    expect(
      titles({
        thisMonth: { month: "2026-12", status: "draft", hasBeenPublished: false, pendingRequestCount: 0 },
        hasTodayRoster: false,
      }),
    ).toEqual([
      "12月の勤務表を公開しましょう",
      "今日の体制表を作りましょう",
      "1月の勤務表を作りましょう",
    ]);
  });

  it("締切日までは希望を集めている案内、翌日から作る案内にする", () => {
    expect(titles({ today: "2026-12-01" })).toEqual(["1月の希望を集めています"]);
    expect(titles({ today: "2026-12-20" })).toEqual(["1月の希望を集めています"]);
    expect(titles({ today: "2026-12-21" })).toEqual(["1月の勤務表を作りましょう"]);
  });

  it("集めている間は、締切と出した人数を伝える", () => {
    const detail = (requestedStaffCount: number) =>
      buildNextActions(input({ today: "2026-12-10", requestedStaffCount }))[0]?.detail;
    expect(detail(3)).toBe("締切は 12月20日です。今 3 人が出しています。");
    expect(detail(0)).toBe("締切は 12月20日です。まだ誰も出していません。");
  });

  it("締切前でも、作り始めた勤務表があれば公開を案内する", () => {
    const nextMonth = { month: "2027-01", status: "draft" as const, hasBeenPublished: false, pendingRequestCount: 0 };
    expect(titles({ today: "2026-12-10", nextMonth })).toEqual(["1月の勤務表を公開しましょう"]);
  });

  it("締切日を決めていなければ、15 日から「集まったら」と案内する", () => {
    expect(titles({ today: "2026-12-14", requestDeadlineDay: null })).toEqual([]);
    expect(titles({ today: "2026-12-15", requestDeadlineDay: null })).toEqual([
      "希望が集まったら、1月の勤務表を作りましょう",
    ]);
  });

  it("締切日の決め方は、設定を変えられる管理者にだけ伝える", () => {
    const detail = (canPublish: boolean) =>
      buildNextActions(input({ requestDeadlineDay: null, canPublish }))[0]?.detail;
    expect(detail(true)).toContain("基本設定");
    expect(detail(false)).not.toContain("基本設定");
  });

  it("月末日は、今月の勤務表を案内しない", () => {
    const thisMonth = { month: "2026-12", status: null, hasBeenPublished: false, pendingRequestCount: 0 };
    expect(titles({ today: "2026-12-30", thisMonth })[0]).toBe("12月の勤務表を作りましょう");
    expect(titles({ today: "2026-12-31", thisMonth })).toEqual(["1月の勤務表を作りましょう"]);
  });

  it("2 月の月末日も判定できる", () => {
    const thisMonth = { month: "2028-02", status: null, hasBeenPublished: false, pendingRequestCount: 0 };
    const nextMonth = { month: "2028-03", status: "published" as const, hasBeenPublished: true, pendingRequestCount: 0 };
    expect(titles({ today: "2028-02-28", thisMonth, nextMonth })).toHaveLength(1);
    expect(titles({ today: "2028-02-29", thisMonth, nextMonth })).toEqual([]);
  });

  it("休園日は、体制表が無くても案内しない", () => {
    expect(titles({ hasTodayRoster: false, isTodayClosed: true })).toEqual([
      "1月の勤務表を作りましょう",
    ]);
  });

  it("公開後に届いた希望は、公開できる管理者にだけ案内する", () => {
    const nextMonth = { month: "2027-01", status: "published" as const, hasBeenPublished: true, pendingRequestCount: 2 };
    expect(titles({ nextMonth })).toEqual(["1月の勤務表に、新しい希望を反映しましょう"]);
    expect(titles({ nextMonth, canPublish: false })).toEqual([]);
  });

  it("公開できない人には、管理者に頼むよう案内する", () => {
    const nextMonth = { month: "2027-01", status: "draft" as const, hasBeenPublished: false, pendingRequestCount: 0 };
    expect(titles({ nextMonth, canPublish: false })).toEqual([
      "1月の勤務表の公開を、管理者に頼みましょう",
    ]);
  });

  it("公開後に直した勤務表は、前の版が見えていることを伝える", () => {
    const [action] = buildNextActions(
      input({
        nextMonth: {
          month: "2027-01",
          status: "draft",
          hasBeenPublished: true,
          pendingRequestCount: 0,
        },
      }),
    );
    expect(action?.title).toBe("直した1月の勤務表を、もう一度公開しましょう");
    expect(action?.detail).toBe("職員には、前に公開した版が見えています。");
  });

  it("未公開で希望が届いていれば、公開の前に反映するよう伝える", () => {
    const detail = (pendingRequestCount: number) =>
      buildNextActions(
        input({
          nextMonth: {
            month: "2027-01",
            status: "draft",
            hasBeenPublished: false,
            pendingRequestCount,
          },
        }),
      )[0]?.detail;
    expect(detail(2)).toBe(
      "まだ職員には見えていません。職員の希望が 2 件届いています。入っていない希望があれば、公開の前に「希望を反映」を押してください。",
    );
    expect(detail(0)).toBe("まだ職員には見えていません。");
  });
});

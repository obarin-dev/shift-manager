import type { ShiftScheduleStatus } from "@/lib/shift-helpers";

/** 希望の締切日を決めていない園で、来月の勤務表を案内し始める日 */
export const NEXT_MONTH_GUIDE_START_DAY = 15;

export type MonthSummary = {
  /** "YYYY-MM" */
  month: string;
  /** 勤務表がまだ無ければ null */
  status: ShiftScheduleStatus | null;
  /** 一度でも公開したか。直して保存すると status は draft に戻るが、職員には前の版が見え続ける */
  hasBeenPublished: boolean;
  /** 今日以降の日付で、まだ承認されていない希望の件数。公開したことがあれば、公開後に届いたものだけ */
  pendingRequestCount: number;
};

export type NextActionInput = {
  /** "YYYY-MM-DD" */
  today: string;
  thisMonth: MonthSummary;
  nextMonth: MonthSummary;
  /** 来月の希望を 1 件でも出した職員の人数 */
  requestedStaffCount: number;
  /** 来月分の希望の締切日（今月の ○ 日）。決めていなければ null */
  requestDeadlineDay: number | null;
  hasTodayRoster: boolean;
  isTodayClosed: boolean;
  /** 勤務表を公開できるか（管理者のみ） */
  canPublish: boolean;
};

export type NextAction = {
  key: string;
  title: string;
  detail: string;
  href: string;
  linkLabel: string;
};

function buildMonthAction(summary: MonthSummary, canPublish: boolean): NextAction | null {
  const { month, status, hasBeenPublished, pendingRequestCount } = summary;
  const label = `${Number(month.slice(5))}月`;
  const base = { key: `schedule-${month}`, href: `/shifts?month=${month}` };
  const requests =
    pendingRequestCount > 0 ? `職員の希望が ${pendingRequestCount} 件届いています。` : "";

  if (status === null) {
    return {
      ...base,
      title: `${label}の勤務表を作りましょう`,
      detail: requests || "まだ作られていません。",
      linkLabel: "勤務表を作る",
    };
  }

  if (status !== "published") {
    const publishTitle = hasBeenPublished
      ? `直した${label}の勤務表を、もう一度公開しましょう`
      : `${label}の勤務表を公開しましょう`;
    const visibility = hasBeenPublished
      ? "職員には、前に公開した版が見えています。"
      : "まだ職員には見えていません。";
    // 保存済みの勤務表に希望は自動で入らないが、公開すると未反映の希望も承認になる
    const applyGuide = requests
      ? `${requests}入っていない希望があれば、公開の前に「希望を反映」を押してください。`
      : "";

    return {
      ...base,
      title: canPublish ? publishTitle : `${label}の勤務表の公開を、管理者に頼みましょう`,
      detail: `${visibility}${applyGuide}`,
      linkLabel: "勤務表を開く",
    };
  }

  // 公開済みの勤務表を直せるのは管理者だけ
  if (pendingRequestCount > 0 && canPublish) {
    return {
      ...base,
      title: `${label}の勤務表に、新しい希望を反映しましょう`,
      detail: `公開したあとに、${requests}`,
      linkLabel: "勤務表を開く",
    };
  }

  return null;
}

/**
 * 来月の案内。希望が集まる前に「作りましょう」と出しても作れないため、締切を境に変える。
 * 希望が無い職員は何も出さないので、「全員分そろったか」では判断できない。
 */
function buildNextMonthAction(input: NextActionInput): NextAction | null {
  const { nextMonth, requestDeadlineDay, requestedStaffCount, canPublish, today } = input;
  const action = buildMonthAction(nextMonth, canPublish);
  // 作りかけ・公開済みなら、もう作り始めているので締切は関係ない
  if (nextMonth.status !== null || !action) return action;

  const day = Number(today.slice(8));
  const label = `${Number(nextMonth.month.slice(5))}月`;

  if (requestDeadlineDay === null) {
    if (day < NEXT_MONTH_GUIDE_START_DAY) return null;
    return {
      ...action,
      title: `希望が集まったら、${label}の勤務表を作りましょう`,
      // 基本設定を変えられるのは管理者だけ
      detail: canPublish
        ? `${action.detail}希望の締切日は「基本設定」で決められます。`
        : action.detail,
    };
  }

  const deadlineLabel = `${Number(today.slice(5, 7))}月${requestDeadlineDay}日`;
  if (day <= requestDeadlineDay) {
    return {
      key: `requests-${nextMonth.month}`,
      title: `${label}の希望を集めています`,
      detail:
        requestedStaffCount > 0
          ? `締切は ${deadlineLabel}です。今 ${requestedStaffCount} 人が出しています。`
          : `締切は ${deadlineLabel}です。まだ誰も出していません。`,
      href: "/requests",
      linkLabel: "希望を見る",
    };
  }

  return { ...action, detail: `希望の締切（${deadlineLabel}）が過ぎました。${action.detail}` };
}

function isLastDayOfMonth(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year!, month!, 0)).getUTCDate() === day;
}

/**
 * 管理者・勤務表作成者が次にやることを、急ぐ順に返す。
 *
 * 希望は勤務表を公開したときにまとめて承認されるため、「希望を確認する」を
 * 独立した案内にはしない（公開するまで消えなくなる）。勤務表の案内に件数を添える。
 */
export function buildNextActions(input: NextActionInput): NextAction[] {
  const actions: (NextAction | null)[] = [];

  // 月末日に今月の勤務表を作っても使えないため、来月を優先する
  if (!isLastDayOfMonth(input.today)) {
    actions.push(buildMonthAction(input.thisMonth, input.canPublish));
  }

  if (!input.isTodayClosed && !input.hasTodayRoster) {
    actions.push({
      key: "roster-today",
      title: "今日の体制表を作りましょう",
      detail: "まだ保存されていません。",
      href: "/roster",
      linkLabel: "体制表を作る",
    });
  }

  actions.push(buildNextMonthAction(input));

  return actions.filter((action): action is NextAction => action !== null);
}

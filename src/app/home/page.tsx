import { listCalendarEntries, getTodaySpecialEvents, toDateKey } from "@/lib/calendar-entry-db";
import { isAdminOrManager, type UserRole } from "@/lib/auth-session";
import { requireAuth } from "@/lib/page-auth";
import { NextActionsCard } from "@/components/home/next-actions-card";
import { TodayScheduleHeader } from "@/components/home/today-schedule-header";
import { AdminShell } from "@/components/layout/admin-shell";
import {
  getFirstIncompleteStep,
  SetupIncompleteBanner,
} from "@/components/nursery/setup-incomplete-banner";
import { DailyRosterGrid } from "@/components/roster/daily-roster-grid";
import { getNextActions } from "@/lib/next-actions-db";
import { getPrimaryNurseryName } from "@/lib/nursery-db";

/** 初期設定が残っていればその案内、済んでいれば次にやることを返す。職員には出さない */
async function getHomeGuide(role: UserRole, nurseryId: string) {
  if (!isAdminOrManager(role)) return null;

  try {
    const incompleteStep = await getFirstIncompleteStep();
    if (incompleteStep) return { incompleteStep };
    return { actions: await getNextActions(nurseryId, role === "admin") };
  } catch (error) {
    // 案内が出せなくても、ホームの表示は止めない
    console.error("[HomePage] guide failed:", error);
    return null;
  }
}

export default async function HomePage() {
  const { account } = await requireAuth();
  const role = account.role;
  const [nurseryName, guide] = await Promise.all([
    getPrimaryNurseryName(),
    getHomeGuide(role, account.nurseryId),
  ]);
  const todayLabel = new Date().toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
  const headerActions = account?.roleLabel ? (
    <span className="app-header__chip">{account.roleLabel}</span>
  ) : null;

  const todayKey = toDateKey(new Date());
  let todayScheduleItems: ReturnType<typeof getTodaySpecialEvents> = [];
  try {
    const entries = await listCalendarEntries({ from: todayKey, to: todayKey });
    todayScheduleItems = getTodaySpecialEvents(entries);
  } catch {
    // DB 未接続時は空表示
  }

  return (
    <AdminShell
      activeNav="home"
      account={account}
      role={role}
      scrollPanelLayout
    >
      {guide?.incompleteStep ? <SetupIncompleteBanner step={guide.incompleteStep} /> : null}
      {guide?.actions ? <NextActionsCard actions={guide.actions} /> : null}
      <TodayScheduleHeader
        actions={headerActions}
        dateLabel={todayLabel}
        items={todayScheduleItems}
      />
      <DailyRosterGrid
        className="home-roster-panel"
        nurseryName={nurseryName}
        readOnly
        showEvents={false}
      />
    </AdminShell>
  );
}

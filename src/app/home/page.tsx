import { listCalendarEntries, getTodaySpecialEvents, toDateKey } from "@/lib/calendar-entry-db";
import { isAdminOrManager } from "@/lib/auth-session";
import { requireAuth } from "@/lib/page-auth";
import { TodayScheduleHeader } from "@/components/home/today-schedule-header";
import { AdminShell } from "@/components/layout/admin-shell";
import {
  getFirstIncompleteStep,
  SetupIncompleteBanner,
} from "@/components/nursery/setup-incomplete-banner";
import { DailyRosterGrid } from "@/components/roster/daily-roster-grid";
import { getPrimaryNurseryName } from "@/lib/nursery-db";

export default async function HomePage() {
  const { account } = await requireAuth();
  const role = account.role;
  const [nurseryName, firstIncomplete] = await Promise.all([
    getPrimaryNurseryName(),
    // 案内が出せなくても、ホームの表示は止めない
    isAdminOrManager(role) ? getFirstIncompleteStep().catch(() => null) : null,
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
      {firstIncomplete ? <SetupIncompleteBanner step={firstIncomplete} /> : null}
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

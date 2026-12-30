import Link from "next/link";
import { requireAdminOrManager } from "@/lib/page-auth";
import { buildAdminHref } from "@/lib/admin-navigation";
import { getPrimaryNurseryName, getActiveNurseryId, getOnboardingStatus } from "@/lib/nursery-db";
import { ONBOARDING_STEP_KEYS, type OnboardingStepKey } from "@/lib/onboarding-steps";
import { AdminShell } from "@/components/layout/admin-shell";
import { AppHeader } from "@/components/layout/app-header";
import { NurseryHubCard } from "@/components/nursery/nursery-hub-card";
import { SetupCompleteModal } from "@/components/nursery/setup-complete-modal";

type NurseryHubCardConfig = {
  title: string;
  description: string;
  path: string;
  iconPath: string;
};

const NURSERY_HUB_DESCRIPTION =
  "園情報、クラス管理、職員管理の各設定へ進む一覧ページです。勤務表づくりの土台になるデータを、ここから管理します。";

const NURSERY_HUB_CARDS: NurseryHubCardConfig[] = [
  {
    title: "基本設定",
    description: "園名、保育時間、休日設定、勤務区分を設定します。",
    path: "/nursery/settings",
    iconPath:
      "M12 3v3M12 18v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M3 12h3M18 12h3M4.9 19.1 7 17M17 7l2.1-2.1M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  },
  {
    title: "行事カレンダー",
    description: "行事、休園日、臨時の開園時間をカレンダーに登録します。",
    path: "/nursery/calendar",
    iconPath:
      "M7 2v2M17 2v2M5 7h14M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5Z",
  },
  {
    title: "クラス管理",
    description: "クラス名、年齢区分、園児数、担当職員を管理します。",
    path: "/nursery/classes",
    iconPath: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  },
  {
    title: "職員管理",
    description: "職員の登録・一覧と、QR・招待URL によるアカウント招待を管理します。",
    path: "/nursery/staff",
    iconPath:
      "M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 8v6M17 11h6",
  },
];

const STEP_DETAILS: Record<OnboardingStepKey, { label: string; href: string }> = {
  nursingHours: { label: "保育時間が未設定です。", href: "/nursery/settings" },
  shiftTypes: { label: "勤務区分が未登録です。", href: "/nursery/settings" },
  holidaySettings: { label: "休日設定が未完了です。", href: "/nursery/settings" },
  staff: { label: "職員が未登録です。", href: "/nursery/staff" },
  classes: { label: "クラスが未登録です。", href: "/nursery/classes" },
};

export default async function NurseryPage() {
  const { account } = await requireAdminOrManager();
  const role = account.role;
  const [nurseryName, nurseryId] = await Promise.all([
    getPrimaryNurseryName(),
    getActiveNurseryId(),
  ]);
  const onboardingStatus = await getOnboardingStatus(nurseryId);
  const firstIncompleteKey = ONBOARDING_STEP_KEYS.find((key) => !onboardingStatus[key]);
  const firstIncomplete = firstIncompleteKey
    ? { key: firstIncompleteKey, ...STEP_DETAILS[firstIncompleteKey] }
    : null;

  return (
    <AdminShell activeNav="nursery" account={account} role={role}>
      {!firstIncomplete && <SetupCompleteModal />}
      {firstIncomplete && (
        <div className="onboarding-banner" role="note">
          <div className="onboarding-banner__body">
            <span className="onboarding-banner__badge">初期設定が未完了です</span>
            <span className="onboarding-banner__guide">{firstIncomplete.label}</span>
          </div>
          <a className="onboarding-banner__back" href={firstIncomplete.href}>
            設定する →
          </a>
        </div>
      )}
      <AppHeader
        actions={
          account?.roleLabel ? (
            <span className="app-header__chip">{account.roleLabel}</span>
          ) : null
        }
        description={NURSERY_HUB_DESCRIPTION}
        eyebrow="園管理"
        title={nurseryName}
      />

      <section className="nursery-hub-grid" aria-label="園管理メニュー">
        {NURSERY_HUB_CARDS.map((card) => (
          <Link
            className="home-card nursery-hub-card"
            href={buildAdminHref(card.path, role)}
            key={card.path}
          >
            <NurseryHubCard
              description={card.description}
              iconPath={card.iconPath}
              title={card.title}
            />
          </Link>
        ))}
      </section>
    </AdminShell>
  );
}

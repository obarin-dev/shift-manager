import { getActiveNurseryId, getOnboardingStatus } from "@/lib/nursery-db";
import { ONBOARDING_STEP_KEYS, type OnboardingStepKey } from "@/lib/onboarding-steps";

const STEP_DETAILS: Record<OnboardingStepKey, { label: string; href: string }> = {
  nursingHours: { label: "保育時間が未設定です。", href: "/nursery/settings" },
  shiftTypes: { label: "勤務区分が未登録です。", href: "/nursery/settings" },
  holidaySettings: { label: "休日設定が未完了です。", href: "/nursery/settings" },
  staff: { label: "職員が未登録です。", href: "/nursery/staff" },
  classes: { label: "クラスが未登録です。", href: "/nursery/classes" },
};

/** 初期設定で最初に残っている項目。すべて済んでいれば null */
export async function getFirstIncompleteStep() {
  const status = await getOnboardingStatus(await getActiveNurseryId());
  const key = ONBOARDING_STEP_KEYS.find((stepKey) => !status[stepKey]);
  return key ? STEP_DETAILS[key] : null;
}

export function SetupIncompleteBanner({ step }: { step: { label: string; href: string } }) {
  return (
    <div className="onboarding-banner no-print" role="note">
      <div className="onboarding-banner__body">
        <span className="onboarding-banner__badge">初期設定が未完了です</span>
        <span className="onboarding-banner__guide">{step.label}</span>
      </div>
      <a className="onboarding-banner__back" href={step.href}>
        設定する →
      </a>
    </div>
  );
}

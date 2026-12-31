/** 締切から月末までに勤務表を作る日数を残すため、25 日までにする（2 月でも 3 日残る） */
export const MAX_REQUEST_DEADLINE_DAY = 25;

export function isValidRequestDeadlineDay(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_REQUEST_DEADLINE_DAY
  );
}

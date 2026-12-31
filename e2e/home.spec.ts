import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";

test.describe("ホームの「次にやること」", () => {
  // 何が出るかは日付で変わる。順番や文言の判定は next-actions.test.ts で確かめる
  test("管理者には出て、職員には出ない", async ({ page, browser }) => {
    await login(page, "admin");
    await expect(page).toHaveURL(/\/nursery$/);
    await page.goto("/home");
    await expect(page.getByRole("region", { name: "次にやること" })).toBeVisible();

    const staffContext = await browser.newContext();
    const staffPage = await staffContext.newPage();
    await login(staffPage, "staff");
    await expect(staffPage).toHaveURL(/\/home$/);
    await expect(staffPage.getByRole("region", { name: "体制表" })).toBeVisible();
    await expect(staffPage.getByRole("region", { name: "次にやること" })).toHaveCount(0);
    await staffContext.close();
  });

  test("案内のリンクで、指定した月の勤務表が開く", async ({ page }) => {
    await login(page, "admin");
    await expect(page).toHaveURL(/\/nursery$/);
    await page.goto("/shifts?month=2027-03");
    await expect(page.getByText(/2027年3月 · 職員/)).toBeVisible();

    // 正しくない月は無視して今月を開く
    await page.goto("/shifts?month=2027-13");
    await expect(page.getByText(/\d+年\d+月 · 職員/)).toBeVisible();
    await expect(page.getByText("2027年13月")).toHaveCount(0);
  });

  test("希望の締切日を保存すると、開き直しても残る", async ({ page }) => {
    await login(page, "admin");
    await expect(page).toHaveURL(/\/nursery$/);
    await page.goto("/nursery/settings");

    const section = page.getByRole("region", { name: "希望の締切日" });
    await section.getByRole("combobox", { name: "締切日" }).selectOption({ label: "毎月 20 日" });
    await section.getByRole("button", { name: "締切日を保存" }).click();
    await expect(section.getByText("締切日を保存しました。")).toBeVisible();

    await page.reload();
    await expect(section.getByRole("combobox", { name: "締切日" })).toHaveValue("20");
  });
});

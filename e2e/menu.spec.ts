import { test, expect } from "@playwright/test";
import { login } from "./helpers/auth";

test.describe("メニュー", () => {
  test("編集用と閲覧用の勤務表を、見出しで区別できる", async ({ page }) => {
    await login(page, "admin");
    await expect(page).toHaveURL(/\/nursery$/);

    await page.goto("/shifts");
    await expect(page.getByRole("heading", { level: 1, name: "勤務表", exact: true })).toBeVisible();

    await page.getByRole("link", { name: "公開中の勤務表" }).click();
    await expect(page).toHaveURL(/\/staff\/shifts$/);
    await expect(page.getByRole("heading", { level: 1, name: "公開中の勤務表" })).toBeVisible();
  });

  test.describe("スマホの幅", () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test("最初は閉じていて勤務表が見え、開けば移動できる", async ({ page }) => {
      await login(page, "admin");
      await expect(page).toHaveURL(/\/nursery$/);
      await page.goto("/shifts");

      const rosterLink = page.getByRole("link", { name: "体制表", exact: true });
      await expect(rosterLink).toBeHidden();
      await expect(page.getByRole("heading", { level: 1, name: "勤務表", exact: true })).toBeInViewport();

      // 画面の外にある表まで、指でスクロールしてたどり着けること
      const table = page.locator(".shift-schedule-grid tbody tr").first();
      await expect(table).toBeAttached();
      await page.mouse.move(180, 400);
      await expect(async () => {
        await page.mouse.wheel(0, 400);
        await expect(table).toBeInViewport({ timeout: 300 });
      }).toPass({ timeout: 10_000 });

      // 横に動くのは表の中だけで、ページ全体は広がらないこと
      const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(pageWidth).toBeLessThanOrEqual(375);

      await page.evaluate(() => window.scrollTo(0, 0));
      await page.getByRole("button", { name: "メニューを開く" }).click();
      await rosterLink.click();
      await expect(page).toHaveURL(/\/roster$/);
    });
  });
});

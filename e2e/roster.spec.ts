import { test, expect, type Page } from "@playwright/test";
import { login, type DemoAccountKey } from "./helpers/auth";

// 同じ日の体制表を保存し合うため、このファイル内は順番に実行する
test.describe.configure({ mode: "default" });

const CLASS_NAME = "1歳児クラス";

async function loginAs(page: Page, account: DemoAccountKey) {
  await login(page, account);
  await expect(page).not.toHaveURL(/\/login$/);
}

function staffSelect(page: Page) {
  return page.getByRole("combobox", { name: `${CLASS_NAME} 07:00 の職員1` });
}

function childCount(page: Page) {
  return page.getByRole("spinbutton", { name: `${CLASS_NAME}の今日の園児数` });
}

async function waitForSheet(page: Page) {
  await expect(page.getByRole("region", { name: "体制表" })).toBeVisible();
  await expect(page.getByText("保存データを読込中です...")).toBeHidden();
  await expect(page.getByText("読込に失敗しました")).toBeHidden();
}

async function openRoster(page: Page) {
  await page.goto("/roster");
  await waitForSheet(page);
}

/** 今日の 07:00 に職員を 1 人置き、園児数を入れて保存する */
async function saveTodayRoster(page: Page, staffName: string, count: string) {
  await openRoster(page);
  await page.getByRole("button", { name: `${CLASS_NAME} 07:00 の職員欄を増やす` }).click();
  await staffSelect(page).selectOption({ label: staffName });
  await childCount(page).fill(count);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("保存しました")).toBeVisible();
}

test.describe("体制表", () => {
  test("メニューから体制表を開ける", async ({ page }) => {
    await loginAs(page, "admin");
    await page.goto("/home");
    await page.getByRole("link", { name: "体制表", exact: true }).click();

    await expect(page).toHaveURL(/\/roster$/);
    await waitForSheet(page);
    await expect(page.getByRole("columnheader", { name: CLASS_NAME })).toBeVisible();
  });

  test("保存した配置は、日付を切り替えて戻っても残る", async ({ page }) => {
    await loginAs(page, "admin");
    await saveTodayRoster(page, "山田", "9");

    // 翌日に今日の内容が混ざらないこと
    await page.getByRole("button", { name: "翌日" }).click();
    await expect(childCount(page)).toHaveValue("");
    await waitForSheet(page);
    await expect(staffSelect(page)).toHaveCount(0);

    await page.getByRole("button", { name: "前日" }).click();
    await expect(staffSelect(page).locator("option:checked")).toHaveText("山田");
    await expect(childCount(page)).toHaveValue("9");

    // 画面の状態ではなく、DB に保存されていること
    await page.reload();
    await waitForSheet(page);
    await expect(staffSelect(page).locator("option:checked")).toHaveText("山田");
    await expect(childCount(page)).toHaveValue("9");
  });

  test("職員はホームで今日の体制表を見られるが、作成画面は開けない", async ({ page, browser }) => {
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await loginAs(adminPage, "admin");
    await saveTodayRoster(adminPage, "佐藤", "7");
    await adminContext.close();

    await loginAs(page, "staff");
    await expect(page).toHaveURL(/\/home$/);
    await waitForSheet(page);
    const sheet = page.getByRole("region", { name: "体制表" });
    // 閲覧用の画面では選択欄が隠れ、名前が文字で表示される
    const morningRow = sheet.getByRole("row").filter({ hasText: "07:00" });
    await expect(
      morningRow.locator(".roster-grid__print-value").filter({ hasText: "佐藤" }),
    ).toBeVisible();
    await expect(sheet.getByRole("button", { name: "保存", exact: true })).toHaveCount(0);

    await page.goto("/roster");
    await expect(page).toHaveURL(/\/home$/);
  });
});

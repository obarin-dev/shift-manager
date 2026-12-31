import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";
import { getE2eDatabaseUrl } from "./e2e/helpers/database";

// 開発中の dev サーバ (3000) と衝突しないよう E2E 専用ポートを使う。
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  // vitest と住み分けるため e2e/ 配下のみを対象にする
  testDir: "./e2e",
  // webServer の起動後、テストの前に 1 回だけ走る
  globalSetup: "./e2e/global-setup.ts",
  // dev サーバは API も初回にコンパイルし、並列実行中は応答が遅れる。既定の 5 秒では
  // 画面切り替えが間に合わないことがあるため、余裕を持たせる
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // 落ちたテストが他に影響しないよう各ファイルを並列実行
  fullyParallel: true,
  // CI では test.only の混入をエラーにする
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: BASE_URL,
    // 失敗時のみ証跡を残す（成功時に貯めてもノイズになる）
    screenshot: "only-on-failure",
    trace: "on-first-retry",
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // dev サーバを Playwright 側で起動する。手動起動前提にすると再現できない。
  // テストは保存操作もするため、開発 DB ではなく毎回作り直す専用 DB につなぐ。
  // 起動済みのサーバは別の DB を見ている可能性があるので再利用しない。
  webServer: {
    command: `npx tsx scripts/prepare-e2e-db.ts && npm run dev -- -p ${PORT}`,
    url: BASE_URL,
    env: { DATABASE_URL: getE2eDatabaseUrl() },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

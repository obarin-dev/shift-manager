/**
 * E2E 専用 DB を空から作り直し、migration とデモデータを入れる。
 * Playwright がサーバーを起動する直前に実行する（playwright.config.ts の webServer）。
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { getE2eDatabaseUrl } from "../e2e/helpers/database";

async function recreateDatabase(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const name = url.pathname.slice(1);
  url.pathname = "/postgres";

  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    // DB 名はパラメータにできない。getE2eDatabaseUrl() が英数字と _ だけに限定している
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
}

async function main() {
  const databaseUrl = getE2eDatabaseUrl();
  await recreateDatabase(databaseUrl);

  const env = { ...process.env, DATABASE_URL: databaseUrl };
  execFileSync("npx", ["prisma", "migrate", "deploy"], { env, stdio: "inherit" });
  execFileSync("npx", ["tsx", "prisma/seed.ts"], { env, stdio: "inherit" });
}

main().catch((error) => {
  console.error("E2E 用 DB の準備に失敗しました:", error);
  process.exit(1);
});

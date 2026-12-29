const E2E_SUFFIX = "_e2e";

/**
 * E2E 専用 DB の接続文字列を返す。
 *
 * この DB は実行のたびに削除して作り直すため、開発 DB を指すと中身が消える。
 * 名前が `_e2e` で終わらないものは必ず拒否する。
 */
export function getE2eDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const source = env.E2E_DATABASE_URL || env.DATABASE_URL;
  if (!source) {
    throw new Error("DATABASE_URL（または E2E_DATABASE_URL）が設定されていません。");
  }

  const url = new URL(source);
  if (!env.E2E_DATABASE_URL && !url.pathname.endsWith(E2E_SUFFIX)) {
    url.pathname = `${url.pathname}${E2E_SUFFIX}`;
  }
  if (!/^\/[A-Za-z0-9_]+_e2e$/.test(url.pathname)) {
    throw new Error("E2E 用の DB 名は英数字と _ のみで、_e2e で終わる必要があります。");
  }
  return url.toString();
}

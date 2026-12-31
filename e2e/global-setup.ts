import { request, type FullConfig } from "@playwright/test";
import { DEMO_ACCOUNTS } from "./helpers/auth";

/** 画面テストで開くページ。テストで新しいページを開くようにしたら、ここにも足す */
const PAGES = ["/login", "/nursery", "/home", "/shifts", "/roster", "/staff/shifts", "/nursery/settings"];

/**
 * テストで使うページを、先に一度ずつ開いておく。
 *
 * dev サーバは初めて開くページをその場でコンパイルする。`.next` が空の初回は数秒かかり、
 * 並列のテストが一斉に開くと、画面切り替えの待ち時間（5 秒）を超えて落ちるため。
 */
export default async function globalSetup(config: FullConfig) {
  const context = await request.newContext({
    baseURL: config.projects[0]!.use.baseURL,
    timeout: 60_000,
  });

  try {
    const response = await context.post("/api/auth/login", { data: DEMO_ACCOUNTS.admin });
    if (!response.ok()) {
      throw new Error(`E2E の準備でログインに失敗しました（${response.status()}）。`);
    }
    for (const path of PAGES) {
      await context.get(path);
    }
  } finally {
    await context.dispose();
  }
}

# 保育園向け勤務表管理システム

Next.js (App Router) + Prisma + PostgreSQL 構成の保育園向けシフト管理アプリケーション。

## 開発環境のセットアップ

```bash
# 依存パッケージのインストール
npm install

# 環境変数の設定
cp .env.example .env.local
# DATABASE_URL（必須）、AUTH_SECRET・GEMINI_API_KEY を設定

# DB マイグレーション
npx prisma migrate dev

# 開発用サンプルデータの投入（開発・デモ環境のみ）
npm run db:seed:demo

# 開発サーバー起動
npm run dev
```

## 本番環境のセットアップ

> **⚠️ 本番環境では `npm run db:seed:demo` を実行しないでください。**
> サンプルデータ（テストアカウント・ダミーシフトなど）が投入されます。

本番初期セットアップは **`/setup` ページ** から行います。

1. アプリをデプロイする
2. ブラウザで `/setup` にアクセスする
3. 園名・管理者アカウント情報を入力して登録する
4. ログイン後、ホーム画面のオンボーディングガイドに従って初期設定を完了する

```
/setup → 管理者アカウント作成
/home  → オンボーディング（保育時間・勤務区分・休日設定・職員・クラス登録）
```

## 開発コマンド

```bash
npm run dev          # 開発サーバー起動
npm run build        # ビルド
npm run typecheck    # TypeScript 型チェック
npm test             # テスト実行
npm run test:e2e     # 画面の自動テスト（Playwright。下記参照）
npm run test:e2e:ui  # 画面の自動テストを、操作の様子を見ながら実行
npm run db:seed:demo # 開発・デモ用サンプルデータ投入（本番禁止）
npx prisma migrate dev   # マイグレーション作成・適用
npx prisma studio        # DB GUI
```

## 画面の自動テスト（Playwright）

`npm run test:e2e` は、テスト専用 DB を**毎回空から作り直して**実行します。開発 DB には触れません。

- DB 名は `DATABASE_URL` の DB 名に `_e2e` を付けたもの（例: `shiftmanager_e2e`）。DB を作成できる権限が必要です
- 別の場所を使う場合は `E2E_DATABASE_URL` を指定します（DB 名は `_e2e` で終わること）
- `npm run dev` は止めてから実行します（Next.js は同じフォルダで開発サーバーを 2 つ起動できません）
- 初回だけ `npx playwright install chromium` でブラウザを入れます
- 結果は `npx playwright show-report` で見られます

## 環境変数

| 変数名 | 説明 | 必須 |
|--------|------|------|
| `DATABASE_URL` | PostgreSQL 接続文字列 | 必須 |
| `AUTH_SECRET` | JWT 署名シークレット | 本番のみ必須 |
| `GEMINI_API_KEY` | Google Gemini API キー | 任意 |
| `E2E_DATABASE_URL` | 画面の自動テスト専用 DB（毎回削除される） | 任意 |

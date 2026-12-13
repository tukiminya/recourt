# 再考裁（Recourt）

裁判官の関与判例・個別意見と判決資料をたどり、「**01 理解する → 02 意見を募る → 03 プロットする → 04 再議論する（↺ 01 へ循環）**」の4ステップ循環をベースにした Web プラットフォームです。

## 技術スタック

- **インフラ / ランタイム**: Cloudflare Workers（単一 Worker + Static Assets）+ Cloudflare D1（※ IaC は別リポジトリで管理）
- **バックエンド**: Effect v4 (`HttpApi`, `HttpApiBuilder`, `Context.Service`, `Layer`) + `@effect/sql-d1`
- **AI / 法令連携**: Vercel AI SDK + Vercel AI Gateway (`meta/muse-ember`) + e-Gov 法令 API v2（AI Tools Call ＆ D1 キャッシュ付きホバーカード）
- **フロントエンド**: React 19 + TanStack Router (file-based) + TanStack Query + Tailwind CSS v4
- **品質管理**: Oxlint + Oxfmt + TypeScript + Vitest (`@effect/vitest` + `@effect/sql-sqlite-node`)

## 主な機能

1. **2つの入口（統一データモデル）**
   - **裁判官から探す**: 裁判官ごとの関与判例・個別意見種別フィルタから読解へ進む。
   - **判決トピックから探す**: トピック複数選択（OR 検索）・キーワード検索から判例へ進む。
2. **4ステップ循環ループ**
   - **01 理解する**: 結論と各裁判官の個別意見の対比、AI ガイド読解（4項目 × 3段階）、AI 対話、原文 PDF リンク、端末内メモ（`localStorage`）。
   - **02 意見を募る**: ログイン不要・匿名で重視した論点（最大3つ）＋任意の短い視点メモを投稿。
   - **03 プロットする**: スコア化ではなく、意見の広がりを2次元散布図＋論点分布として可視化。
   - **04 再議論する**: プロット上の点・クラスタを起点に、視点を引き継いで Step 01 の AI 対話へ循環。
3. **e-Gov 法令ツール連携 ＆ ホバーカード**
   - AI 読解・対話時に e-Gov 法令 API v2 をツールコールして正確な条文を参照。
   - 画面上の法令名・条文参照をホバー／フォーカスすると、条文抜粋・e-Gov 原文リンクを表示。

## モック切替ルール

| 条件                                     | 動作モード                                                   |
| :--------------------------------------- | :----------------------------------------------------------- |
| `RECOURT_MOCK=true`                      | `mock`（AI・e-Gov をローカルモックで実行）                   |
| `RECOURT_MOCK=false`                     | `live`（`dev` 環境でも実 API を強制利用）                    |
| 上記未指定 ＆ Vite `dev` / `APP_ENV=dev` | `mock`                                                       |
| 上記未指定 ＆ production                 | `live`（Vercel AI Gateway `meta/muse-ember` + e-Gov API v2） |

## 開発コマンド

```bash
# 依存インストール
pnpm install

# ローカル D1 にマイグレーション＋初期シード適用
pnpm db:migrate:local

# 開発サーバー起動（既定で MOCK MODE）
pnpm dev

# ローカルで実 API（Vercel AI Gateway + e-Gov API）を検証する場合
# (.dev.vars に AI_GATEWAY_API_KEY を設定したうえで実行)
pnpm dev:live

# フォーマット / Lint / 型チェック / テスト / ビルド
pnpm check
pnpm test
pnpm build
```

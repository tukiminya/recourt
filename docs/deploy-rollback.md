# デプロイ・切り戻し・旧 `recourt-api` 停止手順

本ドキュメントは、`feat/effect`（単一 Cloudflare Worker + Static Assets + D1）構成における本番運用・切り戻し・旧 `feat/v1` 構成（`recourt-api` 分離構成）の段階的停止手順をまとめたものです。

## 現在の本番構成（2026-12-31 時点）

- **本番 URL**: `https://recourt-v1.tuki.dev`（`https://recourt.tuki.dev` の切替は 1/31 報告会後の別タスク）
- **Worker 名**: `recourt`（[wrangler.jsonc](../wrangler.jsonc)）
- **D1 データベース**: `recourt-db`（`database_id: 47a9b701-cbe9-40fe-9c69-ad947faeb138`, binding `DB`, `migrations_dir: migrations`）
- **Rate Limiting バインディング**:
  - `OPINION_LIMIT`（`namespace_id: 26122001`, `30 req / 60s`）
  - `METRICS_LIMIT`（`namespace_id: 26122002`, `120 req / 60s`）
- **AI Gateway**: コード・依存は保持したまま、`AI_GATEWAY_API_KEY` は**未設定**（決定論座標で稼働）。

## CI/CD 自動デプロイ（GitHub Actions）

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) の `deploy` ジョブは `main` への push または手動実行（`workflow_dispatch`）時に以下を実行します。

1. `pnpm db:migrate:remote`（`wrangler d1 migrations apply DB --remote`）
2. `pnpm deploy`（`vite build && wrangler deploy`）

### 必要な GitHub Secrets（リポジトリ設定 → Secrets and variables → Actions）

| Secret 名               | 用途                                                       | 必須               |
| :---------------------- | :--------------------------------------------------------- | :----------------- |
| `CLOUDFLARE_API_TOKEN`  | Workers Scripts / D1 の編集権限を持つ Cloudflare API Token | 自動デプロイ時必須 |
| `CLOUDFLARE_ACCOUNT_ID` | デプロイ先 Cloudflare Account ID                           | 自動デプロイ時必須 |

> **注意**: `AI_GATEWAY_API_KEY` は 1/31 までの本番運用では設定しません。また、上記 2 つの Secrets が未設定の間は `deploy` ジョブは安全にスキップされ、`verify` ジョブ（fmt / lint / typecheck / test / build）のみ実行されます。

## 切り戻し手順（ロールバック）

### 1. 単一 Worker（`recourt`）の前バージョンへ即座に戻す場合

Cloudflare Workers のデプロイ履歴から直前の安定バージョンへ切り戻せます。

```bash
# デプロイ履歴を確認
pnpm exec wrangler deployments list

# 指定バージョン（または直前バージョン）へ切り戻し
pnpm exec wrangler rollback
```

> **D1 マイグレーションの扱い**: `0001`〜`0003` は後方互換のテーブル追加のみのため、Worker コードを前バージョンへ戻しても D1 スキーマの巻き戻しは不要です。

### 2. 万一、旧 `feat/v1` 構成へ戻す必要がある場合

旧 `feat/v1` の `recourt-api`（`api.recourt-v1.tuki.dev`）および旧 D1（`recourt-database`）は**安定稼働が確認できるまで削除せずに残しています**。

1. `recourt` Worker から `recourt-v1.tuki.dev` のカスタムドメインルートを外す（または Cloudflare Dashboard の Workers & Pages → `recourt` → Settings → Domains & Routes で解除）。
2. `feat/v1` ブランチ側の `app/web` を `recourt-v1.tuki.dev` に再割り当てし、`api.recourt-v1.tuki.dev` が `HTTP 200` で応答することを確認する。

## 旧 `recourt-api`（`api.recourt-v1.tuki.dev`）の段階的停止手順

単一 Worker 化により、`https://recourt-v1.tuki.dev` は同一オリジンの `/api/*` で完結しており、旧 `api.recourt-v1.tuki.dev` へはリクエストを送りません。
本番稼働の安定を確認したあと、以下の順で**安全に段階停止**します（即削除しない）。

1. **トラフィック確認**: Cloudflare Dashboard で `recourt-api` のリクエスト数が 0（監視・ボット除く）であることを数日間確認する。
2. **ルート解除（停止・切り戻し可能状態）**: `recourt-api` の Custom Domain（`api.recourt-v1.tuki.dev`）および Cron Trigger（`0 * * * *`）のみを解除し、Worker 本体と旧 D1（`recourt-database`）は 1/31 報告会終了まで保持する。
3. **本削除（1/31 報告会後）**: 人間の最終承認を得たうえで、旧 `recourt-api` Worker・関連 Worker（`recourt-internal` 等）・旧 D1 を整理する。

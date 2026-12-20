# AGENTS.md

本ファイルは、`recourt` リポジトリ（`feat/effect`）で作業するすべてのコーディングエージェント向けの行動規範・スコープ境界・開発ルールです。

## 方針正本（Single Source of Truth）

- Miloa: [再考裁｜1/31までのスコープ確定と「やらないこと」（方針正本）](https://miloa.io/w/01kqcj19q83mdb6per8jx8p000/entries/01ma9jp81dxsj5sh9a1m1b4k9f)（ID: `01ma9jp81dxsj5sh9a1m1b4k9f`）

## プロジェクト前提（2026-12-20〜2027-01-31）

- ベースブランチは **`feat/effect`**（単一 Cloudflare Worker + Static Assets + D1）。旧 `feat/v1`（`recourt-api` 分離構成）は置き換え対象のため編集しないこと。
- 本番 URL は当面 **`https://recourt-v1.tuki.dev`** を継続利用する。`https://recourt.tuki.dev` への切り替えは安定後・1/31 報告会後の別タスク。
- 2027-01-31（京都未踏 成果報告会）までは実質 1 名完結のスコープで進める。
- 迷ったときの判断基準：**「それは 1/31 の『動く本番デモ』か『実測データ』に直接必要か？」** No であれば 2 月以降へ逃がす。

## 禁止事項（エージェントが勝手にやらないこと）

- **VRChat 構想の実装・設計**: Web 本番稼働と検証に集中するため、VRChat 連携・空間制作は一切追加しない。
- **教育・高校「公共の授業」向け機能の追加・調整**: 授業導入・教育向け調整は行わない。
- **4 件目以降の判例・裁判官データの追加、および判例要約の生成**: 公開データは現行 3 名・3 件（`migrations/0002_seed_initial_data.sql`）で完全凍結する。法学非専攻や LLM による判例要約・出典の生成は行わない。
- **旧機能（`TopicCaseExplorer` / `CaseGuidePanel` / `CaseChatPanel`）の改修・機能追加**: 本番導線から非表示化するのみとし、リファクタや UI 作り込みを行わない。
- **AI Gateway 基盤・`computeOpinionPlot` のコード削除・依存除去の禁止**: `@ai-sdk/gateway` および `src/server/services/ai.ts` の `liveLayer`・`computeOpinionPlot` は意図的に保持している。12/27 の本番疎通は `AI_GATEWAY_API_KEY` 未設定のまま決定論座標で動かし、有効化は本番安定後の別タスクで実施する。
- **恒久的な非対象（プロダクト原則）**: 裁判官のスコア化・ランキング化、判断の AI 代行、SNS 的なコメント欄を実装しない。
- **匿名性・IP 非記録の原則**: IP アドレス、Cookie、User-Agent 全文、ブラウザフィンガープリント、個人識別子、自由記述のリファラ URL 全文を D1 に保存しない。
- **ディープリンク URL の維持**: 個別判例（`/cases/$caseId`）および裁判官（`/judges/$judgeId`）へのディープリンク URL を壊す変更をしない。
- **版固定資料（`edition`）の不変性**: 版固定された旧版資料（`edition`）を上書きしない。
- **本番操作の承認必須**: 人間の明示的な承認なしに、本番デプロイ（`wrangler deploy`）、リモート D1 マイグレーション（`pnpm db:migrate:remote`）、`main` 昇格・DNS 変更・旧 Worker 削除を行わない。

## 作業規約・開発ルール

- **ランタイム**: Node 26 / pnpm 12（`mise.toml` 管理）。
- **最小差分**: 変更は最小差分にとどめ、タスクで指示された対象ファイル外へ勝手に広げない。
- **検証必須**: 変更後は `package.json` の既存 scripts（`pnpm fmt:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`）を実行し、結果を報告する。
- **マイグレーション番号**: `migrations/` に新規 SQL を追加する際は、既存番号（`0001`, `0002`, ...）と衝突させない。
- **`README.md` の扱い**: `README.md` の大幅書き換えは `[1/18〜1/24]` の OSS 基盤ドキュメント整備タスクまで行わない。

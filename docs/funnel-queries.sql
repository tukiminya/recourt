-- Recourt 簡易離脱ファネル確認・突合用 SQL（管理用）
-- day はすべて JST (UTC+9) の YYYY-MM-DD で記録されています。
-- 使い方例:
--   npx wrangler d1 execute <DB_NAME> --remote --file=docs/funnel-queries.sql
--   （ローカル確認時は --local を指定してください）

-- 1. 日次 × 判例 × edition × 流入元別のイベント件数
SELECT
  day,
  case_id,
  judge_id,
  edition,
  source_tag,
  event_name,
  count
FROM funnel_daily_counts
ORDER BY day DESC, case_id ASC, source_tag ASC, event_name ASC;

-- 2. 判例・edition 別のファネルサマリと簡易転換率
WITH pivoted AS (
  SELECT
    case_id,
    edition,
    SUM(CASE WHEN event_name = 'landing' THEN count ELSE 0 END) AS landing_count,
    SUM(CASE WHEN event_name = 'case_view' THEN count ELSE 0 END) AS case_view_count,
    SUM(CASE WHEN event_name = 'opinion_section_view' THEN count ELSE 0 END) AS section_view_count,
    SUM(CASE WHEN event_name = 'opinion_submit' THEN count ELSE 0 END) AS submit_count
  FROM funnel_daily_counts
  WHERE case_id != ''
  GROUP BY case_id, edition
)
SELECT
  case_id,
  edition,
  landing_count,
  case_view_count,
  section_view_count,
  submit_count,
  ROUND(100.0 * section_view_count / NULLIF(case_view_count, 0), 1) AS view_to_section_pct,
  ROUND(100.0 * submit_count / NULLIF(section_view_count, 0), 1) AS section_to_submit_pct,
  ROUND(100.0 * submit_count / NULLIF(case_view_count, 0), 1) AS view_to_submit_pct
FROM pivoted
ORDER BY case_id ASC, edition DESC;

-- 3. 流入元 (source_tag) 別の着地〜送信件数
SELECT
  source_tag,
  SUM(CASE WHEN event_name = 'landing' THEN count ELSE 0 END) AS landing_count,
  SUM(CASE WHEN event_name = 'case_view' THEN count ELSE 0 END) AS case_view_count,
  SUM(CASE WHEN event_name = 'opinion_section_view' THEN count ELSE 0 END) AS section_view_count,
  SUM(CASE WHEN event_name = 'opinion_submit' THEN count ELSE 0 END) AS submit_count
FROM funnel_daily_counts
GROUP BY source_tag
ORDER BY landing_count DESC, source_tag ASC;

-- 4. funnel_daily_counts の opinion_submit と opinion_submissions の日次突合（JST 基準）
WITH metric_submits AS (
  SELECT
    day,
    case_id,
    edition,
    SUM(count) AS metric_count
  FROM funnel_daily_counts
  WHERE event_name = 'opinion_submit'
  GROUP BY day, case_id, edition
),
db_submits AS (
  SELECT
    date(created_at, '+9 hours') AS day,
    case_id,
    edition,
    COUNT(*) AS submission_count
  FROM opinion_submissions
  GROUP BY day, case_id, edition
)
SELECT
  COALESCE(m.day, d.day) AS day,
  COALESCE(m.case_id, d.case_id) AS case_id,
  COALESCE(m.edition, d.edition) AS edition,
  COALESCE(m.metric_count, 0) AS metric_count,
  COALESCE(d.submission_count, 0) AS submission_count,
  COALESCE(m.metric_count, 0) - COALESCE(d.submission_count, 0) AS diff
FROM metric_submits m
FULL OUTER JOIN db_submits d
  ON m.day = d.day AND m.case_id = d.case_id AND m.edition = d.edition
ORDER BY day DESC, case_id ASC;

-- 5. （参考）E2E テストデータ削除テンプレート（実行時は対象日・request_id を確認のうえ個別実行）
-- DELETE FROM opinion_submissions WHERE request_id = '<TEST_UUID>';
-- DELETE FROM funnel_daily_counts WHERE day = '<YYYY-MM-DD>';

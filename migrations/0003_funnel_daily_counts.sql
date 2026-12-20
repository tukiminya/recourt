-- Anonymous daily funnel counter table (day is JST YYYY-MM-DD).
-- Stores only aggregated counts: never stores IP, User-Agent, cookies, fingerprints, or raw referrers.

CREATE TABLE IF NOT EXISTS funnel_daily_counts (
  day TEXT NOT NULL,
  event_name TEXT NOT NULL CHECK (event_name IN ('landing', 'case_view', 'opinion_section_view', 'opinion_submit')),
  case_id TEXT NOT NULL DEFAULT '',
  judge_id TEXT NOT NULL DEFAULT '',
  edition TEXT NOT NULL DEFAULT '',
  source_tag TEXT NOT NULL DEFAULT 'direct',
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event_name, case_id, judge_id, edition, source_tag)
);

CREATE INDEX IF NOT EXISTS idx_funnel_daily_day_event
  ON funnel_daily_counts (day, event_name, case_id);

-- Recourt unified D1 schema (single Worker + D1 architecture)

CREATE TABLE IF NOT EXISTS judges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  reading TEXT NOT NULL,
  court_name TEXT NOT NULL DEFAULT '最高裁判所',
  bio TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  question TEXT NOT NULL,
  summary TEXT NOT NULL,
  decision_date TEXT NOT NULL,
  case_number TEXT NOT NULL,
  court_name TEXT NOT NULL DEFAULT '最高裁判所大法廷',
  conclusion TEXT NOT NULL,
  conclusion_page_start INTEGER NOT NULL,
  conclusion_page_end INTEGER NOT NULL,
  pdf_url TEXT NOT NULL,
  detail_url TEXT NOT NULL,
  edition TEXT NOT NULL DEFAULT '2026-11-06.1',
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'draft', 'held')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS case_topics (
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  PRIMARY KEY (case_id, topic_id)
);

CREATE TABLE IF NOT EXISTS judge_case_opinions (
  judge_id TEXT NOT NULL REFERENCES judges(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  opinion_kind TEXT NOT NULL CHECK (opinion_kind IN ('majority', 'concurring', 'opinion', 'dissenting')),
  summary TEXT NOT NULL,
  page_start INTEGER NOT NULL,
  page_end INTEGER NOT NULL,
  PRIMARY KEY (judge_id, case_id)
);

CREATE TABLE IF NOT EXISTS case_passages (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  passage_key TEXT NOT NULL,
  page INTEGER NOT NULL,
  content TEXT NOT NULL,
  UNIQUE (case_id, passage_key)
);

CREATE TABLE IF NOT EXISTS opinion_submissions (
  request_id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  judge_id TEXT REFERENCES judges(id) ON DELETE SET NULL,
  edition TEXT NOT NULL,
  reason_ids TEXT NOT NULL,
  memo TEXT,
  plot_x REAL NOT NULL,
  plot_y REAL NOT NULL,
  cluster_label TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS law_cache (
  cache_key TEXT PRIMARY KEY,
  law_id TEXT NOT NULL,
  law_title TEXT NOT NULL,
  law_num TEXT NOT NULL,
  article_number TEXT,
  article_title TEXT,
  excerpt TEXT NOT NULL,
  egov_url TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_case_topics_topic ON case_topics (topic_id);
CREATE INDEX IF NOT EXISTS idx_case_passages_case ON case_passages (case_id, page);
CREATE INDEX IF NOT EXISTS idx_opinions_case_judge ON opinion_submissions (case_id, judge_id, edition);
CREATE INDEX IF NOT EXISTS idx_law_cache_expires ON law_cache (expires_at);

-- Tryout Asesmen ProASN 2026 - Cloudflare D1 Schema
-- All timestamps are Unix milliseconds (INTEGER) unless noted.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  avatar_type TEXT NOT NULL DEFAULT 'preset', -- 'preset' | 'drive' | 'google'
  avatar_value TEXT NOT NULL DEFAULT 'asn-01',
  avatar_drive_id TEXT,
  instansi TEXT NOT NULL DEFAULT 'Umum / Pemerintah Daerah',
  jabatan TEXT NOT NULL DEFAULT 'Calon / Peserta ProASN',
  jenjang_target TEXT NOT NULL DEFAULT 'Ahli Pertama',
  bio TEXT NOT NULL DEFAULT '',
  xp INTEGER NOT NULL DEFAULT 0,
  streak_best INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS exam_sets (
  id TEXT PRIMARY KEY, -- 'set_1' .. 'set_5'
  code TEXT NOT NULL UNIQUE, -- 'A' .. 'E'
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  total_duration_sec INTEGER NOT NULL,
  difficulty_label TEXT NOT NULL,
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subtests (
  id TEXT PRIMARY KEY,
  section_code TEXT NOT NULL, -- 'potensi' | 'mansoskul' | 'literasi_digital' | 'tripatha' | 'talent_dna'
  section_title TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  question_count INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  is_scorable INTEGER NOT NULL DEFAULT 1, -- 1 = scorable (Potensi/Mansoskul/LitDig), 0 = profiling only (Tripatha/Talent DNA)
  sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  set_id TEXT NOT NULL,
  subtest_id TEXT NOT NULL,
  section_code TEXT NOT NULL,
  sub_category TEXT NOT NULL, -- e.g. 'numerik', 'figural_rotasi', 'integritas', 'digital_safety', 'riasec', 'talent_drive'
  competency_tag TEXT NOT NULL, -- e.g. 'integritas', 'kerjasama', 'R', 'drive_ambitious', etc.
  question_type TEXT NOT NULL, -- 'mcq' | 'sjt' | 'figural' | 'riasec_pair' | 'likert_dna'
  stem TEXT NOT NULL,
  svg_spec_json TEXT, -- JSON for deterministic figural SVG rendering
  options_json TEXT NOT NULL, -- JSON array: [{key, text, svgSpec?}]
  correct_option TEXT, -- 'A'..'E' for mcq/figural, null for sjt/riasec/likert
  option_weights_json TEXT, -- JSON map: {"A":5,"B":4,...} for sjt, {"A":"R","B":"I"} for riasec, {"A":0,"B":25,...} for dna
  explanation TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  order_in_subtest INTEGER NOT NULL,
  FOREIGN KEY (set_id) REFERENCES exam_sets(id) ON DELETE CASCADE,
  FOREIGN KEY (subtest_id) REFERENCES subtests(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_questions_set_subtest ON questions(set_id, subtest_id, order_in_subtest);
CREATE INDEX IF NOT EXISTS idx_questions_section ON questions(section_code, set_id);
CREATE INDEX IF NOT EXISTS idx_questions_subcat ON questions(sub_category);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT, -- NULL for guest
  guest_token_hash TEXT, -- non-null for guest attempts
  mode TEXT NOT NULL, -- 'simulasi_penuh' | 'flashcard' | 'subtes_drill' | 'blitz_sprint' | 'review_salah'
  set_id TEXT, -- 'set_1'..'set_5' or NULL for cross-set modes
  subtest_filter TEXT, -- optional filter for flashcard/drill
  status TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'abandoned'
  session_nonce TEXT NOT NULL,
  current_subtest_idx INTEGER NOT NULL DEFAULT 0,
  current_item_idx INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  answered_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  streak_current INTEGER NOT NULL DEFAULT 0,
  streak_best INTEGER NOT NULL DEFAULT 0,
  points_total INTEGER NOT NULL DEFAULT 0,
  score_overall REAL, -- 0..100 scorable weighted score
  score_potensi REAL,
  score_mansoskul REAL,
  score_literasi REAL,
  jpm_percent REAL,
  jpm_category TEXT,
  nine_box_pos INTEGER,
  riasec_json TEXT,
  talent_dna_json TEXT,
  detail_report_json TEXT,
  violation_count INTEGER NOT NULL DEFAULT 0,
  integrity_status TEXT NOT NULL DEFAULT 'clean', -- 'clean' | 'warning' | 'flagged'
  started_at INTEGER NOT NULL,
  expires_at INTEGER,
  finished_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_user_mode ON attempts(user_id, mode, status, finished_at);
CREATE INDEX IF NOT EXISTS idx_attempts_guest ON attempts(guest_token_hash, status);
CREATE INDEX IF NOT EXISTS idx_attempts_leaderboard ON attempts(mode, status, integrity_status, set_id, score_overall);

CREATE TABLE IF NOT EXISTS attempt_subtests (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  subtest_idx INTEGER NOT NULL,
  subtest_id TEXT NOT NULL,
  section_code TEXT NOT NULL,
  title TEXT NOT NULL,
  is_scorable INTEGER NOT NULL,
  question_count INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'locked', -- 'locked' | 'active' | 'completed' | 'expired'
  started_at INTEGER,
  deadline_at INTEGER,
  completed_at INTEGER,
  FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attempt_subtests_lookup ON attempt_subtests(attempt_id, subtest_idx);

CREATE TABLE IF NOT EXISTS attempt_items (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  subtest_idx INTEGER NOT NULL,
  item_order INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  option_map_json TEXT NOT NULL, -- maps displayed key A..E -> canonical key A..E
  selected_display_key TEXT,
  selected_canonical_key TEXT,
  is_correct INTEGER,
  earned_score REAL NOT NULL DEFAULT 0,
  max_score REAL NOT NULL DEFAULT 0,
  earned_points INTEGER NOT NULL DEFAULT 0,
  response_ms INTEGER,
  served_at INTEGER,
  expires_at INTEGER,
  answered_at INTEGER,
  FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attempt_items_lookup ON attempt_items(attempt_id, subtest_idx, item_order);
CREATE INDEX IF NOT EXISTS idx_attempt_items_qid ON attempt_items(question_id);

CREATE TABLE IF NOT EXISTS integrity_events (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  detail TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_integrity_attempt ON integrity_events(attempt_id);

CREATE TABLE IF NOT EXISTS user_question_progress (
  user_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  times_seen INTEGER NOT NULL DEFAULT 0,
  times_correct INTEGER NOT NULL DEFAULT 0,
  times_wrong INTEGER NOT NULL DEFAULT 0,
  last_is_correct INTEGER,
  is_bookmarked INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, question_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_uqp_wrong ON user_question_progress(user_id, times_wrong, is_bookmarked);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

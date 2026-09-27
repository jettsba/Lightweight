-- Lightweight schema v1. One user for now; nothing here assumes that forever.

CREATE TABLE plans (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  start_date   TEXT NOT NULL,            -- ISO date, local calendar day of week 1
  weeks        INTEGER NOT NULL,
  deload_weeks TEXT NOT NULL DEFAULT '[]', -- JSON array of week numbers
  is_active    INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE plan_days (
  id       TEXT PRIMARY KEY,
  plan_id  TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  code     TEXT NOT NULL,
  title    TEXT NOT NULL,
  position INTEGER NOT NULL,
  UNIQUE (plan_id, code)
);

CREATE TABLE plan_exercises (
  id              TEXT PRIMARY KEY,
  day_id          TEXT NOT NULL REFERENCES plan_days(id) ON DELETE CASCADE,
  position        INTEGER NOT NULL,
  slot            TEXT NOT NULL,
  superset_group  TEXT,
  role            TEXT NOT NULL CHECK (role IN ('anchor', 'base', 'second', 'isolation', 'finisher')),
  name_en         TEXT NOT NULL,
  name_ru         TEXT NOT NULL,
  scheme          TEXT NOT NULL CHECK (scheme IN ('rpt', 'double', 'distance')),
  sets            INTEGER NOT NULL,
  rep_ranges      TEXT NOT NULL,          -- JSON [[lo, hi], ...]; one pair means every set
  load_mode       TEXT NOT NULL CHECK (load_mode IN ('total', 'per_side', 'added', 'bodyweight')),
  step            REAL NOT NULL,
  rpt_rule        TEXT CHECK (rpt_rule IN ('pct', 'minus5')),
  has_drop        INTEGER NOT NULL DEFAULT 0,
  initial_weight  REAL,
  target_distance REAL,
  week_from       INTEGER NOT NULL DEFAULT 1,
  week_to         INTEGER NOT NULL DEFAULT 99,
  replaces        TEXT
);
CREATE INDEX plan_exercises_day ON plan_exercises (day_id, position);

CREATE TABLE workouts (
  id          TEXT PRIMARY KEY,
  plan_id     TEXT NOT NULL REFERENCES plans(id),
  day_code    TEXT NOT NULL,
  week        INTEGER NOT NULL,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  status      TEXT NOT NULL CHECK (status IN ('active', 'done'))
);
-- At most one workout in progress at a time.
CREATE UNIQUE INDEX workouts_one_active ON workouts (status) WHERE status = 'active';
CREATE INDEX workouts_finished ON workouts (plan_id, finished_at);

CREATE TABLE exercise_logs (
  id          TEXT PRIMARY KEY,
  workout_id  TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES plan_exercises(id),
  weight      REAL,
  prev_weight REAL,
  feeling     TEXT CHECK (feeling IN ('light', 'heavy')),
  drop_weight REAL,
  drop_reps   INTEGER,
  saved_at    TEXT NOT NULL,
  UNIQUE (workout_id, exercise_id)
);
CREATE INDEX exercise_logs_exercise ON exercise_logs (exercise_id);

CREATE TABLE set_logs (
  exercise_log_id TEXT NOT NULL REFERENCES exercise_logs(id) ON DELETE CASCADE,
  idx             INTEGER NOT NULL,
  weight          REAL,
  reps            INTEGER,
  distance_m      REAL,
  PRIMARY KEY (exercise_log_id, idx)
);

CREATE TABLE body_metrics (
  id          TEXT PRIMARY KEY,
  measured_at TEXT NOT NULL,
  body_weight REAL,
  neck        REAL,
  chest       REAL,
  arm         REAL,
  waist       REAL,
  hips        REAL,
  thigh       REAL,
  calf        REAL
);
CREATE INDEX body_metrics_time ON body_metrics (measured_at);

CREATE TABLE profile (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  name     TEXT,
  settings TEXT NOT NULL DEFAULT '{}'
);
INSERT INTO profile (id, name) VALUES (1, NULL);

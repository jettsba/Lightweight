-- Which days each person used the app: one row per person per day, written on the first signed-in
-- request of the day (api/auth.ts). The admin's active-user and retention figures come from here;
-- nothing else kept a history of visits, only the latest one. Days are UTC dates.
CREATE TABLE user_days (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;
CREATE INDEX user_days_day ON user_days (day);

-- The history there is, so the figures do not start empty: the day each account was made, the
-- days sessions began and were last used, and every day something was trained or measured.
INSERT OR IGNORE INTO user_days (user_id, day) SELECT id, substr(created_at, 1, 10) FROM users;
INSERT OR IGNORE INTO user_days (user_id, day) SELECT user_id, substr(created_at, 1, 10) FROM sessions;
INSERT OR IGNORE INTO user_days (user_id, day) SELECT user_id, substr(last_seen_at, 1, 10) FROM sessions;
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT user_id, substr(started_at, 1, 10) FROM workouts WHERE user_id IS NOT NULL;
INSERT OR IGNORE INTO user_days (user_id, day)
  SELECT user_id, substr(measured_at, 1, 10) FROM body_metrics WHERE user_id IS NOT NULL;

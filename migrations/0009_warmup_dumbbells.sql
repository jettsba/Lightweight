-- A warm-up role and a dumbbell marker. Both columns carry a CHECK that names the old values, and
-- SQLite cannot change a CHECK. Rebuilding plan_exercises is ruled out (0005: logs point at it),
-- so each column is swapped instead: add the new one, copy, drop the old, rename. DROP COLUMN
-- rewrites rows in place — no table is dropped, nothing cascades — and works because nothing
-- else in the schema names these columns. tests/migrate.test.ts checks that logs survive.
ALTER TABLE plan_exercises ADD COLUMN role_v2 TEXT NOT NULL DEFAULT 'base'
  CHECK (role_v2 IN ('warmup', 'anchor', 'base', 'second', 'isolation', 'finisher'));
UPDATE plan_exercises SET role_v2 = role;
ALTER TABLE plan_exercises DROP COLUMN role;
ALTER TABLE plan_exercises RENAME COLUMN role_v2 TO role;

ALTER TABLE plan_exercises ADD COLUMN equipment_v2 TEXT CHECK (equipment_v2 IN ('plates', 'cable', 'dumbbells'));
UPDATE plan_exercises SET equipment_v2 = equipment;
ALTER TABLE plan_exercises DROP COLUMN equipment;
ALTER TABLE plan_exercises RENAME COLUMN equipment_v2 TO equipment;

-- Batumi's dumbbell lifts get the new marker, as 0007 did for plates and cables.
UPDATE plan_exercises SET equipment = 'dumbbells'
  WHERE equipment IS NULL
    AND day_id IN (SELECT id FROM plan_days WHERE plan_id IN ('batumi', 'batumi2'))
    AND (lower(name_en) LIKE '%dumbbell%' OR lower(name_en) LIKE '%farmer%');

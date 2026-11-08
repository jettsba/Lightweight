-- Planned rest between sets, in seconds; null = not set. The workout's rest timer turns red at it.
ALTER TABLE plan_exercises ADD COLUMN rest_seconds INTEGER;

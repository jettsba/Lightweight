-- Age and height belong to the person, not to a measurement session: they change rarely
-- and are not charted, so they sit on the profile rather than in body_metrics.
ALTER TABLE profile ADD COLUMN age INTEGER;
ALTER TABLE profile ADD COLUMN height REAL;

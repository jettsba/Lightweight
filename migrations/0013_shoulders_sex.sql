-- Shoulder girth, for the V-taper (shoulders ÷ waist); cm, like every other girth.
ALTER TABLE body_metrics ADD COLUMN shoulders REAL;
-- 'm' or 'f'; null = not set. The body-fat estimate needs it: the Navy formula differs by sex.
ALTER TABLE users ADD COLUMN sex TEXT;

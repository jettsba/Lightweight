export type Role = 'anchor' | 'base' | 'second' | 'isolation' | 'finisher';
export type Scheme = 'rpt' | 'double' | 'distance';
export type LoadMode = 'total' | 'per_side' | 'added' | 'bodyweight';
/** How the exercise felt. 'normal' is what a log holds when neither Light nor Heavy was marked. */
export type Feeling = 'light' | 'normal' | 'heavy';
/** The two that are marked by hand; no mark means 'normal'. */
export type FeelingMark = Exclude<Feeling, 'normal'>;
export type Range = readonly [lo: number, hi: number];

export interface ExerciseDef {
  id: string;
  dayCode: string;
  position: number;
  slot: string;
  group: string | null;
  role: Role;
  nameEn: string;
  nameRu: string;
  scheme: Scheme;
  sets: number;
  /** One range per set for RPT; a single range applies to every set otherwise. */
  ranges: Range[];
  load: LoadMode;
  step: number;
  rptRule: 'pct' | 'minus5' | null;
  hasDrop: boolean;
  initialWeight: number | null;
  targetDistance: number | null;
  weekFrom: number;
  weekTo: number;
  replaces: string | null;
}

export interface PlanDay {
  code: string;
  title: string;
  position: number;
}

export interface Plan {
  id: string;
  name: string;
  startDate: string;
  weeks: number;
  deloadWeeks: number[];
  days: PlanDay[];
  exercises: ExerciseDef[];
}

export interface SetEntry {
  idx: number;
  weight: number | null;
  reps: number | null;
  distance: number | null;
}

export interface ExerciseLog {
  exerciseId: string;
  weight: number | null;
  prevWeight: number | null;
  feeling: Feeling;
  dropWeight: number | null;
  dropReps: number | null;
  sets: SetEntry[];
  savedAt: string;
}

/** A log from a finished workout, carried with the context progression needs. */
export interface PastLog extends ExerciseLog {
  workoutId: string;
  finishedAt: string;
  week: number;
}

export interface Workout {
  id: string;
  planId: string;
  dayCode: string;
  week: number;
  startedAt: string;
  finishedAt: string | null;
  status: 'active' | 'done';
}

export interface WorkoutDetail {
  workout: Workout;
  deload: boolean;
  exercises: ExerciseDef[];
  logs: Record<string, ExerciseLog>;
  /** The log the progression rules read: the latest finished one, skipping deload weeks when possible. */
  last: Record<string, PastLog | null>;
}

export type AchievementKind = 'pr' | 'new_weight' | 'rep_pr' | 'maxed';

export interface Achievement {
  exerciseId: string;
  nameEn: string;
  kind: AchievementKind;
  /** The line under the badge, in English. Clients in other languages rebuild it from `data`. */
  detail: string;
  data?: { load: string; from?: number; to?: number; reps?: number; at?: number | null };
}

export interface WeightChange {
  exerciseId: string;
  nameEn: string;
  load: LoadMode;
  from: number;
  to: number;
}

export interface WorkoutSummary {
  workout: Workout;
  durationSec: number;
  achievements: Achievement[];
  changes: WeightChange[];
  /** Counts read back from the database after the finish, not echoed from the request. */
  verification: { exercises: number; sets: number };
}

export interface Profile {
  name: string | null;
  age: number | null;
  /** Centimetres. */
  height: number | null;
}

export type BodyField = 'body_weight' | 'neck' | 'chest' | 'arm' | 'waist' | 'hips' | 'thigh' | 'calf';

export interface BodyValue {
  value: number;
  measuredAt: string;
}

export type BodySummary = Partial<Record<BodyField, BodyValue>>;

export interface Bootstrap {
  profile: Profile;
  plans: { id: string; name: string; active: boolean }[];
  plan: Plan;
  active: Workout | null;
  lastDone: { dayCode: string; finishedAt: string } | null;
  doneCount: number;
  body: BodySummary;
}

export interface HistoryWorkout extends Workout {
  logs: ExerciseLog[];
}

export interface History {
  workouts: HistoryWorkout[];
  exercises: ExerciseDef[];
  bodyWeights: BodyValue[];
}

export interface SaveExerciseBody {
  weight: number | null;
  /** null is read as 'normal': app versions still cached on phones send it for "no mark". */
  feeling: Feeling | null;
  dropWeight: number | null;
  dropReps: number | null;
  sets: SetEntry[];
}

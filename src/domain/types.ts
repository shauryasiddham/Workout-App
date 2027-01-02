import type { Gear } from './gear';

export type ThemeName = 'lime' | 'ocean' | 'ember' | 'midnight' | 'mono' | 'violet' | 'rose' | 'forest';
/** how Today is arranged and how dense the app is */
export type Layout = 'dashboard' | 'focus' | 'compact';
export type Corners = 'rounded' | 'soft' | 'square';
/** the app's typeface */
export type FontName = 'figtree' | 'barlow' | 'manrope';
/** when the phone's screen is kept from sleeping */
export type KeepAwake = 'always' | 'training' | 'off';
export type TextSize = 'normal' | 'large';
/** how an exercise felt, from your own rating */
export type Feel = 'easy' | 'right' | 'hard' | 'pain';
export type ModePref = 'system' | 'dark' | 'light';
export type Units = 'kg' | 'lb';
/** how a weight is shown: plain weight, or machine stack level (1 level = settings.levelKg) */
export type Load = 'kg' | 'level';

export type Equipment = 'none' | 'dumbbell' | 'barbell' | 'kettlebell' | 'machine' | 'cable' | 'band' | 'bench-bar';
export type Muscle = 'legs' | 'glutes' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'full' | 'cardio' | 'stretch';
/** reps = count reps; time = count seconds */
export type ExerciseKind = 'reps' | 'time';

export interface ExerciseDef {
  id: string;
  name: string;
  tips: string[];
  equipment: Equipment;
  muscle: Muscle;
  kind: ExerciseKind;
  /** true if the exercise usually has no added weight */
  bodyweight?: boolean;
  /** Options of gear needed; any one option is enough. Defaults from `equipment`. */
  requires?: Gear[][];
}

export interface RoutineExercise {
  id: string; // unique within routine
  exerciseId: string;
  name: string;
  tips: string[];
  sets: number;
  reps: number; // seconds when kind === 'time'
  weight: number; // 0 = bodyweight
  kind?: ExerciseKind;
  /** skill path this exercise trains, when the coach picked it */
  path?: PathId;
  /** short "why this?" line from the coach */
  why?: string;
  /** top of a rep range, e.g. 12 for "8–12" (reps is the bottom) */
  repsMax?: number;
  load?: Load;
  /** rest after each set, seconds; undefined = use settings.restSeconds */
  restSeconds?: number;
}

export type PathId = 'pull' | 'push' | 'legs' | 'core';

/** What a workout is meant to train. */
export type RoutineAim = 'full' | 'upper' | 'legs' | 'push' | 'pull' | 'core';

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  /** made by the coach */
  coach?: boolean;
  /** for rest days: stays out of the workout rotation and never counts as a workout */
  rest?: boolean;
  /** what it's scored as, when workouts for part of the body are on; otherwise full body */
  aim?: RoutineAim;
  /** when it was made (since v1.8) */
  createdAt?: number;
  /** fingerprint of what the coach generated, to notice hand edits */
  coachStamp?: string;
}

export interface Profile {
  gear: Gear[];
  goals: PathId[];
  /** current level index per path */
  paths: Record<PathId, number>;
  sessionMinutes: 15 | 25 | 40;
  /** optional, only for the "pulldown about your bodyweight" target; never shown elsewhere */
  bodyweight?: number;
  coach: boolean;
}

export interface LevelEvent {
  path: PathId;
  from: number;
  to: number;
  at: number;
}

export interface SetLog {
  reps: number;
  weight: number;
  goodForm: boolean;
  at: number;
}

export interface SessionExercise {
  exerciseId: string;
  name: string;
  targetSets: number;
  targetReps: number;
  targetWeight: number;
  kind?: ExerciseKind;
  path?: PathId;
  why?: string;
  targetRepsMax?: number;
  load?: Load;
  restSeconds?: number;
  feel?: Feel;
  /** what to go for today, worked out from last time when the workout starts */
  aim?: Aim;
  /** done during a lighter week, so it doesn't count when judging progress */
  eased?: boolean;
  sets: SetLog[];
}

export type Readiness = 'fresh' | 'normal' | 'tired';

/** Why today's target is what it is. */
export type AimKind = 'first' | 'up' | 'same' | 'sets' | 'top' | 'newweight' | 'back' | 'light' | 'tired' | 'stretch';

export interface Aim {
  reps: number;
  weight: number;
  kind: AimKind;
  /** new weight: the first set is as many clean reps as you can, and sets the target for the rest */
  test?: boolean;
}

export type FoodGroup = 'protein' | 'grains' | 'veg' | 'fruit' | 'dairy' | 'sweets' | 'fried' | 'drink';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
/** 0 barely anything, 1 small bowl, 2 bowl, 3 full plate, 4 huge */
export type Amount = 0 | 1 | 2 | 3 | 4;

export interface Meal {
  id: string;
  /** local day it belongs to (dayKey) */
  day: string;
  at: number;
  slot: MealSlot;
  text: string;
  amount: Amount;
  groups: FoodGroup[];
}

export interface Session {
  id: string;
  routineId: string;
  routineName: string;
  startedAt: number;
  finishedAt?: number;
  exercises: SessionExercise[];
  /** index of the exercise currently on screen (for resume) */
  cursor: number;
  /** weekly goal in force when finished, so raising the goal later never rewrites history */
  goal?: number;
  /** coach sessions start with a short warm-up until it's done or skipped */
  warmup?: boolean;
  /** your own note about the workout */
  note?: string;
  /** how you said you felt before starting */
  readiness?: Readiness;
  /** a rest-day stretch, kept in restLog instead of sessions */
  rest?: boolean;
}

export interface Settings {
  theme: ThemeName;
  mode: ModePref;
  weeklyGoal: number;
  restSeconds: number; // 0 = off
  units: Units;
  /** workout weekdays, 0 = Sunday … 6 = Saturday; empty = any day */
  workoutDays: number[];
  stepGoal: number;
  /** kg per machine level */
  levelKg: number;
  layout: Layout;
  corners: Corners;
  textSize: TextSize;
  /** glasses of water a day; 0 = off */
  waterGoal: number;
  font: FontName;
  keepAwake: KeepAwake;
  /** small suggestions on Today */
  suggest: boolean;
  /** some workouts are only for part of the body, so each can be scored for what it's for */
  partDays?: boolean;
}

export interface Goal {
  id: string;
  exerciseId: string;
  name: string;
  reps: number;
  /** stored in kg (levels × levelKg); 0 = bodyweight */
  weight: number;
  load: Load;
  kind?: ExerciseKind;
  createdAt: number;
  achievedAt?: number;
}

export interface MorningMove {
  id: string;
  name: string;
  seconds: number;
  tips: string[];
}

export interface DayLog {
  steps?: number;
  /** when the phone's own counter gave that number; absent if typed */
  phoneAt?: number;
  /** when the morning routine was finished */
  morningAt?: number;
  /** glasses of water */
  water?: number;
}

/** A quick test set logged from a goal (not a workout). */
export interface Attempt {
  exerciseId: string;
  set: SetLog;
}

export interface WeightEntry {
  at: number;
  kg: number;
}

/** Private body info. Stays on this device; used only for estimates. */
export interface Body {
  birthYear?: number;
  weights: WeightEntry[];
}

export interface AppData {
  schemaVersion: number;
  routines: Routine[];
  sessions: Session[]; // finished sessions
  active: Session | null;
  settings: Settings;
  nextRoutineIndex: number;
  /** exercises the user created, reusable in any routine */
  customExercises: ExerciseDef[];
  /** unsaved form text (e.g. a half-typed custom exercise), so closing a panel never loses it */
  drafts: Record<string, Record<string, string>>;
  /** calisthenics coach setup; null until you set it up */
  profile: Profile | null;
  /** every level change, for XP, badges and the skill paths */
  levelLog: LevelEvent[];
  /** a plan update the coach is holding because you edited its routine */
  coachUpdatePending: boolean;
  coachPromptDismissed: boolean;
  /** one entry per local day (dayKey) */
  daily: Record<string, DayLog>;
  morning: MorningMove[];
  goals: Goal[];
  attempts: Attempt[];
  /** the one-time "start fresh?" prompt for v1.3 */
  freshStartOffered: boolean;
  body: Body;
  /** when a backup file was last exported */
  lastExportAt?: number;
  /** "Later" on the backup reminder */
  backupSnoozedAt?: number;
  meals: Meal[];
  /** what's in the food you've corrected or taught the app, by your own words */
  foodMemory: Record<string, FoodGroup[]>;
  /** lighter weeks: exercise id → when it ends */
  easing: Record<string, number>;
  /** week (weekKey) of the last report you opened */
  reportSeen?: string;
  /** the one thing to focus on, and the week it's for */
  focus?: { week: string; text: string };
  /** finished rest-day stretches; apart from sessions so they never touch goals, streaks, XP or records */
  restLog: Session[];
  /** the workout chosen for one day, ahead of the usual order */
  picked?: { day: string; routineId: string };
  /** last time the helper app handed over the phone's steps */
  phoneStepsAt?: number;
  /** one-off schedule changes: day (dayKey) → a workout day or not, just this once */
  moved: Record<string, 'on' | 'off'>;
  /** your last requests to Ask Steady, newest first */
  asked: string[];
  /** suggestions you said no thanks to */
  quiet: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'lime',
  mode: 'system',
  weeklyGoal: 3,
  restSeconds: 90,
  units: 'kg',
  workoutDays: [],
  stepGoal: 5000,
  levelKg: 5,
  layout: 'dashboard',
  corners: 'rounded',
  textSize: 'normal',
  waterGoal: 8,
  font: 'figtree',
  keepAwake: 'always',
  suggest: true,
};

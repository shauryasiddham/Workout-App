import type { Gear } from './gear';

export type ThemeName = 'lime' | 'ocean' | 'ember';
export type ModePref = 'system' | 'dark' | 'light';
export type Units = 'kg' | 'lb';

export type Equipment = 'none' | 'dumbbell' | 'barbell' | 'kettlebell' | 'machine' | 'cable' | 'band' | 'bench-bar';
export type Muscle = 'legs' | 'glutes' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'full' | 'cardio';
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
}

export type PathId = 'pull' | 'push' | 'legs' | 'core';

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  /** made by the coach */
  coach?: boolean;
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
  sets: SetLog[];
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
}

export interface Settings {
  theme: ThemeName;
  mode: ModePref;
  weeklyGoal: number;
  restSeconds: number; // 0 = off
  units: Units;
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
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'lime',
  mode: 'system',
  weeklyGoal: 3,
  restSeconds: 90,
  units: 'kg',
};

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
}

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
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
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'lime',
  mode: 'system',
  weeklyGoal: 3,
  restSeconds: 90,
  units: 'kg',
};

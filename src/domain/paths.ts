import type { IconName } from './icons';
import type { ExerciseDef, PathId, Session, SessionExercise } from './types';
import { findExercise } from './library';
import { canDo, needsText, type Gear } from './gear';

export interface Level {
  /** Main exercise first, then alternatives if your gear doesn't allow it. */
  exercises: string[];
  sets: number;
  /** reps, or seconds for timed exercises */
  target: number;
  /** pulldown target as a share of bodyweight (only when bodyweight is known) */
  bwRatio?: number;
  title?: string;
}

export interface SkillPath {
  id: PathId;
  name: string;
  goal: string;
  icon: IconName;
  levels: Level[];
  /** Shown when the remaining levels need gear you don't have. */
  readyTitle?: string;
  doneTitle: string;
}

export const PATHS: SkillPath[] = [
  {
    id: 'pull',
    name: 'Pull',
    goal: 'First pull-up',
    icon: 'pull',
    readyTitle: 'Pull-up ready',
    doneTitle: 'First pull-up!',
    levels: [
      { exercises: ['table-row-knees', 'towel-door-row', 'band-row'], sets: 3, target: 8 },
      { exercises: ['table-row', 'inverted-row', 'towel-door-row'], sets: 3, target: 10 },
      { exercises: ['lat-pulldown', 'band-pulldown'], sets: 3, target: 10 },
      { exercises: ['negative-pulldown'], sets: 3, target: 6 },
      { exercises: ['single-arm-pulldown'], sets: 3, target: 8 },
      { exercises: ['lat-pulldown'], sets: 3, target: 6, bwRatio: 0.85, title: 'Heavy Lat Pulldown' },
      { exercises: ['dead-hang'], sets: 3, target: 30 },
      { exercises: ['scap-pull'], sets: 3, target: 8 },
      { exercises: ['negative-pull-up'], sets: 3, target: 5 },
      { exercises: ['band-pull-up'], sets: 3, target: 5 },
      { exercises: ['pull-up'], sets: 3, target: 1 },
    ],
  },
  {
    id: 'push',
    name: 'Push',
    goal: 'Push-up mastery',
    icon: 'push',
    doneTitle: 'Push-up master',
    levels: [
      { exercises: ['wall-push-up', 'incline-push-up'], sets: 3, target: 12 },
      { exercises: ['incline-push-up'], sets: 3, target: 12 },
      { exercises: ['knee-push-up'], sets: 3, target: 12 },
      { exercises: ['push-up'], sets: 3, target: 10 },
      { exercises: ['diamond-push-up'], sets: 3, target: 10 },
      { exercises: ['archer-push-up'], sets: 3, target: 6 },
      { exercises: ['pseudo-planche-push-up'], sets: 3, target: 8 },
    ],
  },
  {
    id: 'legs',
    name: 'Legs',
    goal: 'Pistol squat',
    icon: 'legs',
    doneTitle: 'Pistol unlocked',
    levels: [
      { exercises: ['bw-squat'], sets: 3, target: 15 },
      { exercises: ['split-squat'], sets: 3, target: 10 },
      { exercises: ['bulgarian', 'cossack-squat'], sets: 3, target: 10 },
      { exercises: ['box-pistol', 'shrimp-squat'], sets: 3, target: 6 },
      { exercises: ['assisted-pistol', 'shrimp-squat'], sets: 3, target: 6 },
      { exercises: ['pistol-squat'], sets: 3, target: 3 },
    ],
  },
  {
    id: 'core',
    name: 'Core',
    goal: 'L-sit & hollow',
    icon: 'core',
    doneTitle: 'L-sit unlocked',
    levels: [
      { exercises: ['dead-bug'], sets: 3, target: 10 },
      { exercises: ['hollow-hold'], sets: 3, target: 20 },
      { exercises: ['hollow-hold'], sets: 3, target: 40 },
      { exercises: ['foot-supported-l-sit'], sets: 3, target: 15 },
      { exercises: ['tuck-l-sit'], sets: 3, target: 15 },
      { exercises: ['one-leg-l-sit'], sets: 3, target: 10 },
      { exercises: ['l-sit'], sets: 3, target: 10 },
    ],
  },
];

export const pathById = (id: PathId) => PATHS.find((p) => p.id === id)!;

/** The exercise to use for a level with your gear, or null if none of its options fit. */
export function resolveLevel(level: Level, gear: readonly Gear[]): ExerciseDef | null {
  for (const id of level.exercises) {
    const e = findExercise(id);
    if (e && canDo(e, gear)) return e;
  }
  return null;
}

export const levelName = (level: Level, gear: readonly Gear[]) =>
  level.title ?? (resolveLevel(level, gear) ?? findExercise(level.exercises[0])!).name.replace(/ \(seconds\)$/, '');

export function levelNeeds(level: Level, gear: readonly Gear[]): string {
  const e = findExercise(level.exercises[0])!;
  return needsText(e, gear);
}

export type PathStatus =
  /** working on level `index` */
  | { kind: 'active'; index: number }
  /** every level you can do is done; the rest need more gear */
  | { kind: 'ready'; index: number }
  | { kind: 'done' };

/** Where you are on a path: skips levels your gear can't do. */
export function pathStatus(path: SkillPath, stored: number, gear: readonly Gear[]): PathStatus {
  if (stored >= path.levels.length) return { kind: 'done' };
  for (let i = Math.max(0, stored); i < path.levels.length; i++) {
    if (resolveLevel(path.levels[i], gear)) return { kind: 'active', index: i };
  }
  return { kind: 'ready', index: stored };
}

/** The next level you can do after `index`, or levels.length when the path is finished. */
export function nextLevelIndex(path: SkillPath, index: number, gear: readonly Gear[]): number {
  for (let i = index + 1; i < path.levels.length; i++) {
    if (resolveLevel(path.levels[i], gear)) return i;
  }
  // Nothing more you can do: finished only if the last level is the real goal and you just did it.
  const lastDoable = index;
  return lastDoable === path.levels.length - 1 ? path.levels.length : index + 1;
}

export function previousLevelIndex(path: SkillPath, index: number, gear: readonly Gear[]): number | null {
  for (let i = index - 1; i >= 0; i--) {
    if (resolveLevel(path.levels[i], gear)) return i;
  }
  return null;
}

/** Number of levels you can do with your gear (for "Level 3 of 7"). */
export function doableLevels(path: SkillPath, gear: readonly Gear[]): number[] {
  return path.levels.map((l, i) => (resolveLevel(l, gear) ? i : -1)).filter((i) => i >= 0);
}

export function targetWeight(level: Level, bodyweight?: number): number {
  if (!level.bwRatio || !bodyweight) return 0;
  return Math.round((bodyweight * level.bwRatio) / 2.5) * 2.5;
}

export function passText(level: Level, ex: ExerciseDef, bodyweight?: number, units = 'kg'): string {
  const unit = ex.kind === 'time' ? ' s' : '';
  const w = targetWeight(level, bodyweight);
  return `${level.sets} × ${level.target}${unit}${w ? ` at ${w} ${units}` : ''} with good form`;
}

/** Every target set done with good form in one workout. */
export function passes(se: SessionExercise, level: Level, bodyweight?: number): boolean {
  const need = Math.max(2, Math.min(level.sets, se.targetSets));
  const w = targetWeight(level, bodyweight);
  const good = se.sets.filter((s) => s.goodForm && s.reps >= level.target && s.weight >= w);
  return good.length >= need;
}

/** Under half the target on the best set. */
export function struggled(se: SessionExercise, level: Level): boolean {
  if (se.sets.length === 0) return false;
  const best = Math.max(...se.sets.map((s) => s.reps));
  return best < level.target * 0.5;
}

/** The session exercise that trains this path at this level, if any. */
export function findPathExercise(s: Session, pathId: PathId, exId: string): SessionExercise | undefined {
  return s.exercises.find((e) => e.path === pathId && e.exerciseId === exId) ?? s.exercises.find((e) => e.exerciseId === exId);
}

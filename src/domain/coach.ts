import type { PathId, Profile, Routine, RoutineExercise, Session } from './types';
import { findExercise } from './library';
import { canDo, type Gear } from './gear';
import {
  PATHS,
  doableLevels,
  findPathExercise,
  nextLevelIndex,
  passText,
  passes,
  pathById,
  pathStatus,
  resolveLevel,
  struggled,
  targetWeight,
} from './paths';

export const ALL_PATHS: PathId[] = ['pull', 'push', 'legs', 'core'];

/* ---------------- Level check ---------------- */

export interface PlacementQuestion {
  path: PathId;
  question: string;
  options: { label: string; level: number }[];
}

export const PLACEMENT: PlacementQuestion[] = [
  {
    path: 'pull',
    question: 'How does pulling feel right now?',
    options: [
      { label: 'New to it', level: 0 },
      { label: '10 rows under a table feel OK', level: 1 },
      { label: 'Rows are easy', level: 2 },
      { label: 'Lat pulldowns at a solid weight', level: 4 },
      { label: 'I can do slow negative pull-ups', level: 9 },
    ],
  },
  {
    path: 'push',
    question: 'How many push-ups can you do in a row with good form?',
    options: [
      { label: '0', level: 0 },
      { label: '1–5', level: 2 },
      { label: '6–15', level: 3 },
      { label: '16–30', level: 4 },
      { label: '30+', level: 5 },
    ],
  },
  {
    path: 'legs',
    question: 'How do squats feel?',
    options: [
      { label: '15 squats are hard', level: 0 },
      { label: '15 squats are easy', level: 1 },
      { label: 'Split squats are easy', level: 2 },
      { label: 'Bulgarian split squats are easy', level: 3 },
    ],
  },
  {
    path: 'core',
    question: 'How long can you hold a plank?',
    options: [
      { label: 'Under 20 s', level: 0 },
      { label: '20–60 s', level: 1 },
      { label: 'Over a minute', level: 2 },
      { label: 'I can hold a tuck L-sit', level: 5 },
    ],
  },
];

/** Answers (option index per path) → starting level per path. */
export function placement(answers: Partial<Record<PathId, number>>): Record<PathId, number> {
  const out = { pull: 0, push: 0, legs: 0, core: 0 } as Record<PathId, number>;
  for (const q of PLACEMENT) {
    const i = answers[q.path];
    if (i != null && q.options[i]) out[q.path] = q.options[i].level;
  }
  return out;
}

/* ---------------- Plan ---------------- */

const SETS: Record<Profile['sessionMinutes'], number> = { 15: 2, 25: 3, 40: 3 };
const EXTRAS: Record<Profile['sessionMinutes'], number> = { 15: 0, 25: 1, 40: 2 };

/** Balancing accessories, best first. Picked by what your gear allows and what the session misses. */
const ACCESSORIES = [
  'glute-bridge',
  'band-pull-apart',
  'pike-push-up',
  'reverse-snow-angel',
  'side-plank',
  'face-pull',
  'reverse-lunge',
  'superman',
  'calf-raise-bw',
  'bird-dog',
  'db-row',
  'kb-swing',
  'single-leg-bridge',
  'mountain-climber',
];

export const WARMUP = ['Arm circles · 30 s', 'Hip hinges · 10', 'Easy squats · 10', 'Cat–cow · 5', 'Scap push-ups · 8'];

export interface PlanItem {
  path?: PathId;
  exerciseId: string;
  name: string;
  sets: number;
  reps: number;
  weight: number;
  kind: 'reps' | 'time';
  why: string;
}

/** Same answers, same plan. */
export function planSessions(profile: Profile, weeklyGoal: number, lastWeights: Record<string, number> = {}): PlanItem[][] {
  const count = weeklyGoal >= 4 ? 3 : 2;
  const sets = SETS[profile.sessionMinutes];
  const nExtras = EXTRAS[profile.sessionMinutes];
  const gear = profile.gear;

  const core: PlanItem[] = [];
  for (const pid of ALL_PATHS) {
    if (!profile.goals.includes(pid)) continue;
    const path = pathById(pid);
    const st = pathStatus(path, profile.paths[pid] ?? 0, gear);
    // Finished or waiting for gear: keep practising the highest level you can do.
    const doable = doableLevels(path, gear);
    const index = st.kind === 'active' ? st.index : doable[doable.length - 1];
    if (index == null) continue;
    const level = path.levels[index];
    const ex = resolveLevel(level, gear)!;
    const pos = doable.indexOf(index) + 1;
    const w = targetWeight(level, profile.bodyweight) || lastWeights[ex.id] || 0;
    const why =
      st.kind === 'active'
        ? `${path.goal} · Level ${pos} of ${doable.length} · Pass: ${passText(level, ex, profile.bodyweight)}`
        : st.kind === 'ready'
          ? `${path.readyTitle ?? 'Ready'} · keeping your strength up until you add more gear`
          : `${path.doneTitle} · keeping it sharp`;
    core.push({
      path: pid,
      exerciseId: ex.id,
      name: level.title ?? ex.name,
      sets: Math.min(sets, level.sets),
      reps: level.target,
      weight: ex.bodyweight ? 0 : w,
      kind: ex.kind,
      why,
    });
  }

  const extrasPool = ACCESSORIES.map((id) => findExercise(id)!).filter((e) => e && canDo(e, gear));
  const sessions: PlanItem[][] = [];
  for (let s = 0; s < count; s++) {
    const items = [...core];
    const used = new Set(items.map((i) => i.exerciseId));
    const muscles = new Set(items.map((i) => findExercise(i.exerciseId)?.muscle));
    // Rotate so each session gets different accessories.
    const rotated = [...extrasPool.slice((s * nExtras) % Math.max(1, extrasPool.length)), ...extrasPool];
    const fresh = rotated.filter((e) => !used.has(e.id));
    const picks = [...fresh.filter((e) => !muscles.has(e.muscle)), ...fresh].filter((e, i, a) => a.indexOf(e) === i).slice(0, nExtras);
    for (const e of picks) {
      items.push({
        exerciseId: e.id,
        name: e.name,
        sets: Math.min(sets, 3),
        reps: e.kind === 'time' ? 30 : 12,
        weight: lastWeights[e.id] ?? 0,
        kind: e.kind,
        why: 'Balances your session',
      });
    }
    // Vary order between sessions so nothing is always last.
    const ordered = s % 2 === 1 ? [...items.slice(1, core.length), items[0], ...items.slice(core.length)] : items;
    sessions.push(core.length > 1 ? ordered : items);
  }
  return sessions;
}

export const SESSION_NAMES = ['Session A', 'Session B', 'Session C'];

export const stampOf = (exs: Pick<RoutineExercise, 'exerciseId' | 'sets' | 'reps' | 'weight'>[]) =>
  exs.map((e) => `${e.exerciseId}:${e.sets}x${e.reps}@${e.weight}`).join('|');

/** Coach routines for a plan, reusing existing coach routine ids where possible. */
export function planRoutines(plan: PlanItem[][], existing: Routine[], makeId: () => string): Routine[] {
  const old = existing.filter((r) => r.coach);
  return plan.map((items, i) => {
    const prev = old[i];
    const exercises: RoutineExercise[] = items.map((it, k) => {
      const same = prev?.exercises[k]?.exerciseId === it.exerciseId ? prev.exercises[k] : undefined;
      return {
        id: same?.id ?? makeId(),
        exerciseId: it.exerciseId,
        name: it.name,
        tips: findExercise(it.exerciseId)?.tips ?? [],
        sets: it.sets,
        reps: it.reps,
        weight: it.weight,
        kind: it.kind,
        path: it.path,
        why: it.why,
        // keep a rest time you chose for this exercise
        restSeconds: same?.restSeconds,
      };
    });
    return { id: prev?.id ?? makeId(), name: SESSION_NAMES[i], exercises, coach: true, coachStamp: stampOf(exercises), ...(prev?.aim ? { aim: prev.aim } : {}) };
  });
}

/** True if you changed a coach routine by hand since the coach last wrote it. */
export const editedByHand = (r: Routine) => !!r.coach && !!r.coachStamp && stampOf(r.exercises) !== r.coachStamp;

/** Rough minutes for a plan session (sets × ~1.5 min incl. rest + warm-up). */
export const planMinutes = (items: { sets: number }[]) => 2 + Math.round(items.reduce((n, i) => n + i.sets, 0) * 1.4);

/* ---------------- Level-ups ---------------- */

export interface LevelChange {
  path: PathId;
  from: number;
  to: number;
}

export interface CoachReview {
  ups: LevelChange[];
  /** paths where the last two sessions on this level were well under target */
  tooHard: PathId[];
}

export function checkLevelUps(session: Session, profile: Profile, history: Session[]): CoachReview {
  const ups: LevelChange[] = [];
  const tooHard: PathId[] = [];
  for (const pid of profile.goals) {
    const path = pathById(pid);
    const st = pathStatus(path, profile.paths[pid] ?? 0, profile.gear);
    if (st.kind !== 'active') continue;
    const level = path.levels[st.index];
    const ex = resolveLevel(level, profile.gear)!;
    const se = findPathExercise(session, pid, ex.id);
    if (!se || se.sets.length === 0) continue;
    if (passes(se, level, profile.bodyweight)) {
      ups.push({ path: pid, from: st.index, to: nextLevelIndex(path, st.index, profile.gear) });
    } else if (session.readiness !== 'tired' && struggled(se, level)) {
      const prev = [...history]
        .filter((s) => s.finishedAt && s.id !== session.id && s.readiness !== 'tired')
        .reverse()
        .map((s) => findPathExercise(s, pid, ex.id))
        .find((x) => x && x.sets.length > 0);
      if (prev && struggled(prev, level) && st.index > 0) tooHard.push(pid);
    }
  }
  return { ups, tooHard };
}

export { PATHS };
export type { Gear };

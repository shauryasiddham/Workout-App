import type { AppData, ExerciseDef, Routine, RoutineAim, RoutineExercise } from './types';
import { canDo } from './gear';
import { findExercise, LIBRARY } from './library';
import { STARTERS, usableGear } from './ladders';
import { isStretch, MUSCLE_IDS, MUSCLE_NAMES, workOf, type MuscleId } from './muscles';
import { painful, plain } from './review';
import { SKILLS } from './helper/build';

/**
 * How well a workout covers what it's for, out of 100. A rule of thumb: every area has points, earned in full
 * at a few good sets. More sets than that earn nothing, and far too many cost points.
 */

interface Area {
  name: string;
  points: number;
  /** each group counts equally; within a group the best-trained muscle counts */
  parts: MuscleId[][];
}

const BACK: MuscleId[][] = [['upback'], ['lats']];
const SIDES: MuscleId[][] = [['sdelt'], ['rdelt']];
const area = (name: string, points: number, ...parts: MuscleId[][]): Area => ({ name, points, parts });

const AIMS: Record<RoutineAim, { label: string; title: string; areas: Area[] }> = {
  full: {
    label: 'Full body',
    title: 'Full-body score',
    areas: [
      area('back', 16, ...BACK),
      area('chest', 14, ['chest']),
      area('front thighs', 14, ['quads']),
      area('core', 12, ['abs', 'obliques', 'lowabs']),
      area('side and rear shoulders', 10, ...SIDES),
      area('hamstrings', 10, ['hams']),
      area('glutes', 8, ['glutes']),
      area('biceps', 6, ['biceps']),
      area('triceps', 6, ['triceps']),
      area('calves', 4, ['calves']),
    ],
  },
  upper: {
    label: 'Upper',
    title: 'Upper-body score',
    areas: [area('back', 28, ...BACK), area('chest', 24, ['chest']), area('side and rear shoulders', 20, ...SIDES), area('biceps', 14, ['biceps']), area('triceps', 14, ['triceps'])],
  },
  legs: {
    label: 'Legs',
    title: 'Leg-day score',
    areas: [area('front thighs', 30, ['quads']), area('hamstrings', 26, ['hams']), area('glutes', 24, ['glutes']), area('calves', 12, ['calves']), area('hips', 8, ['adductors', 'abductors'])],
  },
  push: {
    label: 'Push',
    title: 'Push-day score',
    areas: [area('chest', 40, ['chest']), area('triceps', 25, ['triceps']), area('side shoulders', 20, ['sdelt']), area('front shoulders', 15, ['fdelt'])],
  },
  pull: {
    label: 'Pull',
    title: 'Pull-day score',
    areas: [area('back', 50, ...BACK), area('biceps', 25, ['biceps']), area('rear shoulders', 25, ['rdelt'])],
  },
  core: {
    label: 'Core',
    title: 'Core score',
    areas: [area('abs', 40, ['abs', 'lowabs']), area('side abs', 35, ['obliques']), area('lower back', 25, ['lowback'])],
  },
};
export const AIM_LIST = (Object.keys(AIMS) as RoutineAim[]).map((id) => ({ id, label: AIMS[id].label }));
export const aimTitle = (a: RoutineAim) => AIMS[a].title;

/** Sets of an area that earn all its points. */
const ENOUGH = 3;
/** Sets for one muscle, and in total, that one workout can use well. A day for one area can take a little more per muscle. */
const MOST = { full: 9, part: 11 };
const MOST_TOTAL = 25;
/** Points lost per set over those. */
const COST = { muscle: 2, total: 2 };
/** Never a reason to tone down: they're only ever along for the ride. */
const SMALL = new Set<MuscleId>(['shins', 'forearms', 'adductors', 'abductors', 'traps', 'fdelt']);
/** What "add it" means in the editor: a new exercise starts with this many sets. */
const NEW_SETS = 3;
/** On the lists of friendly picks, but hard at first: only once you already do them, or when nothing easier fits. */
const LATER = new Set(['chin-up', 'hanging-knee-raise', 'landmine-press', 'diamond-push-up']);

type Item = Pick<RoutineExercise, 'exerciseId' | 'sets'>;
type Custom = AppData['customExercises'];

const isCardio = (id: string, custom: Custom) => (custom.find((c) => c.id === id) ?? findExercise(id))?.muscle === 'cardio';
const counts = (id: string, custom: Custom) => !isStretch(id) && !isCardio(id, custom);

export function setsPerMuscle(list: readonly Item[], custom: Custom): Record<MuscleId, number> {
  const out = Object.fromEntries(MUSCLE_IDS.map((m) => [m, 0])) as Record<MuscleId, number>;
  for (const e of list) {
    const w = workOf(e.exerciseId, custom);
    for (const m of w.main) out[m] += e.sets;
    for (const m of w.helper) out[m] += e.sets / 2;
  }
  return out;
}

const filled = (a: Area, sets: Record<MuscleId, number>) => a.parts.reduce((n, p) => n + Math.min(1, Math.max(...p.map((m) => sets[m])) / ENOUGH), 0) / a.parts.length;

/** The exact number before rounding, and what too much costs. */
function measure(list: readonly Item[], aim: RoutineAim, custom: Custom) {
  const sets = setsPerMuscle(list, custom);
  const earned = AIMS[aim].areas.reduce((n, a) => n + a.points * filled(a, sets), 0);
  const most = aim === 'full' ? MOST.full : MOST.part;
  const over = MUSCLE_IDS.filter((m) => !SMALL.has(m) && sets[m] > most).map((m) => ({ m, by: sets[m] - most }));
  const total = list.filter((e) => counts(e.exerciseId, custom)).reduce((n, e) => n + e.sets, 0);
  const extra = Math.max(0, total - MOST_TOTAL);
  const cost = over.reduce((n, o) => n + o.by * COST.muscle, 0) + extra * COST.total;
  return { sets, over, total, extra, cost, exact: Math.max(0, earned - cost) };
}
export const scoreOf = (list: readonly Item[], aim: RoutineAim, custom: Custom = []) => Math.round(measure(list, aim, custom).exact);

export type Verdict = 'missing' | 'nearly' | 'right' | 'less';
export const VERDICTS: Record<Verdict, string> = {
  missing: 'Something’s missing',
  nearly: 'Nearly there',
  right: 'Just right. No need to add more.',
  less: 'Tone it down',
};

export interface Tip {
  /** what's wrong */
  why: string;
  /** what to do about it */
  todo: string;
  /** the score after doing it */
  score: number;
  /** the workout after doing it */
  after: Item[];
}

export type Part = 'key' | 'helps' | 'covered' | 'extra';
export const PARTS: Record<Part, string> = { key: 'Key', helps: 'Helps', covered: 'Already covered by others', extra: 'Extra' };

export interface RoutineScore {
  aim: RoutineAim;
  score: number;
  verdict: Verdict;
  tips: Tip[];
  parts: { id: string; name: string; part: Part }[];
  /** the area with the most left to earn */
  gap: string | null;
  /** an area nothing you have the equipment for would train */
  needsGear: string | null;
}

/** What this workout is scored as. Everything is full body unless you turned on workouts for part of the body. */
export const aimOf = (d: Pick<AppData, 'settings'>, r: Routine): RoutineAim => (d.settings.partDays && r.aim && r.aim in AIMS ? r.aim : 'full');

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const setsText = (n: number) => `${n} set${n === 1 ? '' : 's'}`;
const nice = (n: number) => String(+n.toFixed(1));

/** Exercises that could fill an area: friendly ones first, all doable with your equipment. */
function picks(d: AppData, a: Area, skip: ReadonlySet<string>, done: ReadonlySet<string>): ExerciseDef[] {
  const gear = usableGear(d);
  const ok = (e: ExerciseDef | undefined): e is ExerciseDef => !!e && !skip.has(e.id) && canDo(e, gear) && (done.has(e.id) || !SKILLS.has(e.id));
  const easy = (e: ExerciseDef) => done.has(e.id) || !LATER.has(e.id);
  const muscles = a.parts.flat();
  const friendly = [...new Set(muscles.flatMap((m) => STARTERS[m].map(findExercise)).filter(ok))];
  if (friendly.length) return friendly.some(easy) ? friendly.filter(easy) : friendly;
  return LIBRARY.filter((e) => !isStretch(e.id) && e.muscle !== 'cardio' && muscles.includes(workOf(e.id).main[0]) && ok(e)).slice(0, 6);
}

/** Score a workout and say what would make it better. Null when there's nothing to score, like stretches for a rest day. */
export function scoreRoutine(d: AppData, r: Routine): RoutineScore | null {
  const custom = d.customExercises;
  const list = r.exercises;
  if (r.rest || !list.some((e) => !isStretch(e.exerciseId))) return null;
  const aim = aimOf(d, r);
  const areas = AIMS[aim].areas;
  const at = (l: readonly Item[]) => measure(l, aim, custom);
  const now = at(list);
  const score = Math.round(now.exact);
  const label = (e: RoutineExercise) => plain(e.name);

  // What each one adds. Once something turns out to be covered it's left out, so of two alike one stays key.
  const part = new Map<string, Part>();
  let kept: RoutineExercise[] = list.filter((e) => counts(e.exerciseId, custom));
  const scored = new Set(areas.flatMap((a) => a.parts.flat()));
  for (const e of [...kept]) {
    const w = workOf(e.exerciseId, custom);
    if (![...w.main, ...w.helper].some((m) => scored.has(m))) {
      part.set(e.id, 'extra');
      kept = kept.filter((x) => x !== e);
    }
  }
  const adds = (e: RoutineExercise) => at(kept).exact - at(kept.filter((x) => x !== e)).exact;
  for (;;) {
    const least = kept.map((e, i) => ({ e, i, n: adds(e) })).sort((a, b) => a.n - b.n || b.i - a.i)[0];
    if (!least || least.n >= 1.5) break;
    part.set(least.e.id, 'covered');
    kept = kept.filter((x) => x !== least.e);
  }
  for (const e of kept) part.set(e.id, adds(e) >= 8 ? 'key' : 'helps');
  const spare = list.filter((e) => part.get(e.id) === 'covered');

  const done = new Set(d.sessions.slice(-40).flatMap((s) => s.exercises.filter((e) => e.sets.length).map((e) => e.exerciseId)));
  const skip = new Set([...list.map((e) => e.exerciseId), ...painful(d.sessions)]);
  const weak = areas.map((a) => ({ a, full: filled(a, now.sets), left: a.points * (1 - filled(a, now.sets)) })).filter((x) => x.left >= 1).sort((x, y) => y.left - x.left);
  const long = now.total + NEW_SETS > MOST_TOTAL || list.length >= 8;
  const tips: (Tip & { uses: string; exact: number; less: boolean; over?: boolean })[] = [];
  const tip = (t: Omit<Tip, 'score'> & { uses: string }) => {
    const { exact, cost } = at(t.after);
    return { ...t, exact, less: cost < now.cost, score: Math.round(exact) };
  };
  const setTo = (e: RoutineExercise, sets: number): Item[] => list.map((x) => (x === e ? { ...x, sets } : x));
  const fresh = (e: ExerciseDef): Item => ({ exerciseId: e.id, sets: NEW_SETS });

  // Too much: take it from whatever you'd miss least.
  const tooMuch = (why: string, from: RoutineExercise[], need: (e: RoutineExercise) => number) => {
    const options = from.flatMap((e) => {
      const off = Math.ceil(need(e));
      const out = e.sets - off < 2;
      if (out && list.length < 2) return [];
      return [tip({ why, todo: out ? `Leave out ${label(e)}` : `Take ${setsText(off)} off ${label(e)}`, after: out ? list.filter((x) => x !== e) : setTo(e, e.sets - off), uses: e.exerciseId })];
    });
    const best = options.sort((a, b) => b.exact - a.exact)[0];
    if (best) tips.push({ ...best, over: true });
  };
  for (const { m, by } of [...now.over].sort((a, b) => b.by - a.by)) {
    const share = (e: RoutineExercise) => (workOf(e.exerciseId, custom).main.includes(m) ? 1 : workOf(e.exerciseId, custom).helper.includes(m) ? 0.5 : 0);
    tooMuch(`${cap(MUSCLE_NAMES[m])}: ${nice(now.sets[m])} sets, more than one workout needs.`, list.filter((e) => share(e)), (e) => by / share(e));
  }
  if (now.extra) tooMuch(`${now.total} sets is a lot for one workout.`, list.filter((e) => counts(e.exerciseId, custom)), () => now.extra);

  // Too little: one answer for each area, the one that helps most.
  let needsGear: string | null = null;
  for (const { a, full } of weak) {
    const why = full === 0 ? `Nothing for your ${a.name} yet.` : `Your ${a.name} could use more.`;
    const all = picks(d, a, skip, done).map((e, i) => ({ e, i }));
    // the most useful one; a familiar or friendlier exercise wins when it's close
    const best = (make: (e: ExerciseDef) => Item[]) =>
      all.map(({ e, i }) => ({ e, n: at(make(e)).exact - i * 0.6 + (done.has(e.id) ? 2 : 0) })).sort((x, y) => y.n - x.n)[0]?.e;
    const options: (typeof tips)[number][] = [];
    for (const e of list) {
      if (e.sets >= ENOUGH || !workOf(e.exerciseId, custom).main.some((m) => a.parts.flat().includes(m))) continue;
      options.push(tip({ why, todo: `Do ${setsText(ENOUGH)} of ${label(e)} instead of ${e.sets}`, after: setTo(e, ENOUGH), uses: e.exerciseId }));
    }
    const plus = best((e) => [...list, fresh(e)]);
    if (plus && !long) options.push(tip({ why, todo: `Add ${plain(plus.name)}, ${setsText(NEW_SETS)}`, after: [...list, fresh(plus)], uses: plus.id }));
    for (const x of spare) {
      const swap = (e: ExerciseDef) => list.map((y) => (y === x ? fresh(e) : y));
      const to = best(swap);
      if (to) options.push(tip({ why: `${why.slice(0, -1)}, and ${label(x)} is already covered by others.`, todo: `Swap ${label(x)} for ${plain(to.name)}, ${setsText(NEW_SETS)}`, after: swap(to), uses: to.id }));
    }
    // one more set is the easiest change and a swap keeps the workout short, so they only have to come close
    const pick = options.map((o) => ({ o, n: o.exact + (skip.has(o.uses) ? 5 : o.after.length > list.length ? 0 : 1.5) })).sort((x, y) => y.n - x.n)[0]?.o;
    if (pick && pick.score > score) tips.push(pick);
    else if (!all.length) needsGear ??= a.name;
  }

  // when it's too much, say so first: what is over, then swaps that also ease it
  const over = tips.filter((t) => t.over && t.score > score).sort((a, b) => b.exact - a.exact)[0];
  const rank = (t: (typeof tips)[number]) => (t === over ? 0 : t.less ? 1 : 2);
  const used = new Set<string>();
  const best = tips
    .filter((t) => t.score > score)
    .sort((a, b) => (now.cost >= 3 ? rank(a) - rank(b) : 0) || b.exact - a.exact)
    .filter((t) => !used.has(t.uses) && used.add(t.uses))
    .slice(0, 3);
  // with nothing left to suggest, this is as good as your equipment allows
  const verdict: Verdict = now.cost >= 3 ? 'less' : score >= 90 || (score >= 75 && !best.length) ? 'right' : score >= 70 ? 'nearly' : 'missing';
  return {
    aim,
    score,
    verdict,
    tips: best.map(({ why, todo, score: s, after }) => ({ why, todo, score: s, after })),
    parts: list.filter((e) => part.has(e.id)).map((e) => ({ id: e.id, name: label(e), part: part.get(e.id)! })),
    gap: weak[0]?.a.name ?? null,
    needsGear,
  };
}

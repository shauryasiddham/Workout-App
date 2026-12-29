import { remember } from './remember';
import type { AppData, ExerciseDef, Session } from './types';
import { canDo } from './gear';
import { STARTERS, usableGear } from './ladders';
import { LIBRARY } from './library';
import { MUSCLE_IDS, muscleLoads, shadeOf, stretchOf, workOf, type MuscleId, type Shade } from './muscles';
import { bestsByExercise, type Best } from './records';
import { recovery, type Recovery } from './recovery';
import { weekStart, weeksBefore } from './week';

export interface BodyWeek {
  start: number;
  workouts: number;
  sets: Record<MuscleId, number>;
  shades: Record<MuscleId, Shade>;
}

/** Sets per muscle for each of the last n weeks, oldest first. */
export const bodyWeeks = remember(function bodyWeeks(sessions: readonly Session[], custom: AppData['customExercises'], n: number = 12, now: number = Date.now()): BodyWeek[] {
  const by = new Map<number, Session[]>();
  for (const s of sessions) {
    if (!s.finishedAt) continue;
    const w = weekStart(s.finishedAt);
    by.set(w, [...(by.get(w) ?? []), s]);
  }
  return Array.from({ length: n }, (_, i) => {
    const start = weeksBefore(now, n - 1 - i);
    const mine = by.get(start) ?? [];
    const loads = muscleLoads(mine, custom);
    const sets = {} as BodyWeek['sets'];
    const shades = {} as BodyWeek['shades'];
    for (const m of MUSCLE_IDS) {
      sets[m] = loads.get(m)!.sets;
      shades[m] = shadeOf(sets[m], 7);
    }
    return { start, workouts: mine.length, sets, shades };
  });
});

export interface MuscleInfo {
  rest: Recovery;
  weeks: { start: number; sets: number }[];
  /** exercises you've done for it, most sets first */
  done: { id: string; name: string; sets: number; main: boolean; best?: Best }[];
  /** exercises you haven't done that train it with your equipment, easiest first */
  more: ExerciseDef[];
  stretches: ExerciseDef[];
}

/** Everything about one muscle, worked out from your history. */
export function muscleInfo(d: AppData, m: MuscleId, now = Date.now()): MuscleInfo {
  const gear = usableGear(d);
  const bests = new Map(bestsByExercise(d.sessions).map((b) => [b.exerciseId, b]));
  const done = new Map<string, MuscleInfo['done'][number]>();
  for (const s of d.sessions)
    for (const e of s.exercises) {
      const w = workOf(e.exerciseId, d.customExercises);
      const main = w.main.includes(m);
      if (!e.sets.length || (!main && !w.helper.includes(m))) continue;
      const row = done.get(e.exerciseId) ?? { id: e.exerciseId, name: e.name, sets: 0, main, best: bests.get(e.exerciseId) };
      row.sets += e.sets.length;
      done.set(e.exerciseId, row);
    }
  const start = STARTERS[m];
  const rank = (id: string) => (start.includes(id) ? start.indexOf(id) : 99);
  return {
    rest: recovery(d.sessions, d.customExercises, now).get(m)!,
    weeks: bodyWeeks(d.sessions, d.customExercises, 12, now).map((w) => ({ start: w.start, sets: w.sets[m] })),
    done: [...done.values()].sort((a, b) => Number(b.main) - Number(a.main) || b.sets - a.sets),
    more: LIBRARY.filter((e) => !done.has(e.id) && workOf(e.id).main.includes(m) && canDo(e, gear)).sort((a, b) => rank(a.id) - rank(b.id) || Number(workOf(b.id).main[0] === m) - Number(workOf(a.id).main[0] === m)),
    stretches: LIBRARY.filter((e) => stretchOf(e.id).includes(m) && canDo(e, gear)).sort((a, b) => stretchOf(a.id).indexOf(m) - stretchOf(b.id).indexOf(m)),
  };
}


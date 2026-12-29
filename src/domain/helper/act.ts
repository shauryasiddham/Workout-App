import type { AppData, ExerciseDef, Routine, RoutineExercise } from '../types';
import { LIBRARY, findExercise } from '../library';
import { canDo } from '../gear';
import { alternatives, differentFrom, easierThan, harderThan, starterFor, usableGear } from '../ladders';
import { isStretch, stretchOf, workOf } from '../muscles';
import { painful } from '../review';
import { pickStretches, routineMinutes, stretchEntry } from '../restDay';
import { changeRoutine, newEntry, uid } from '../../store/store';

export const editRoutine = (d: AppData, id: string, fn: (r: Routine) => Routine): AppData => ({ ...d, routines: d.routines.map((r) => (r.id === id ? fn(r) : r)) });
export const editList = (d: AppData, id: string, fn: (e: RoutineExercise[]) => RoutineExercise[]) => editRoutine(d, id, (r) => ({ ...r, exercises: fn(r.exercises) }));

/** The library's version of an exercise in a routine, or one made from what the routine knows. */
export const defOf = (d: AppData, e: Pick<RoutineExercise, 'exerciseId' | 'name' | 'tips' | 'kind'>): ExerciseDef =>
  findExercise(e.exerciseId) ?? d.customExercises.find((c) => c.id === e.exerciseId) ?? { id: e.exerciseId, name: e.name, tips: e.tips, equipment: 'none', muscle: 'full', kind: e.kind ?? 'reps' };

export const routinesWith = (d: AppData, exerciseId: string) => d.routines.filter((r) => r.exercises.some((e) => e.exerciseId === exerciseId));

export type SwapWish = 'easier' | 'harder' | 'other' | ExerciseDef;

/** What to swap an exercise for. Leaves out what's already in the list and anything that hurt last time. */
export function swapTarget(d: AppData, id: string, wish: SwapWish, inList: readonly string[]): ExerciseDef | null {
  if (typeof wish === 'object') return wish;
  const gear = usableGear(d);
  const skip = new Set([...inList, ...painful(d.sessions)]);
  if (wish === 'easier') return easierThan(id, gear, skip);
  if (wish === 'harder') return harderThan(id, gear, skip);
  return differentFrom(id, gear, skip, d.customExercises) ?? alternatives(id, gear, d.customExercises).find((e) => !skip.has(e.id)) ?? null;
}

export const swapIn = (d: AppData, routineId: string, from: string, to: ExerciseDef) => changeRoutine(d, routineId, from, { kind: 'swap', to });

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Make a routine about this long: sets first, whole exercises only when that isn't enough. */
export function resize(d: AppData, r: Routine, minutes: number): RoutineExercise[] {
  const goal = Math.max(5, Math.min(120, minutes));
  let list = r.exercises.map((e) => ({ ...e }));
  if (!list.length) return list;
  const stretches = list.every((e) => isStretch(e.exerciseId));
  if (stretches) {
    while (list.length > 1 && routineMinutes(list) > goal) list.pop();
    const have = new Set(list.map((e) => e.exerciseId));
    const want = [...new Set(list.flatMap((e) => stretchOf(e.exerciseId)))];
    for (const e of pickStretches(d, want, goal, have)) if (routineMinutes(list) < goal - 1) list.push(stretchEntry(e, uid()));
    return list;
  }
  const target = Math.max(1, Math.round(goal / 2.5));
  const work = () => list.filter((e) => !isStretch(e.exerciseId));
  const total = () => sum(work().map((e) => e.sets));
  // the last exercises give way first
  while (total() > target) {
    const most = Math.max(...work().map((e) => e.sets));
    if (most > 2) work().filter((e) => e.sets === most).pop()!.sets--;
    else if (work().length > 1) list = list.filter((e) => e !== work().pop());
    else if (most > 1) work()[0].sets--;
    else break;
  }
  while (total() < target) {
    const least = Math.min(...work().map((e) => e.sets));
    if (least < 4) work().find((e) => e.sets === least)!.sets++;
    else {
      const have = new Set(list.map((e) => e.exerciseId));
      const muscles = [...new Set(work().flatMap((e) => workOf(e.exerciseId, d.customExercises).main))];
      const extra = muscles.map((m) => starterFor(m, usableGear(d), new Set([...have, ...painful(d.sessions)]))).find(Boolean);
      if (!extra || list.length >= 12) break;
      list.push({ ...newEntry(extra, d.sessions), sets: 1 });
    }
  }
  return list;
}

/** Something for a muscle that isn't in the routine yet. */
export function extraFor(d: AppData, r: Routine, muscles: readonly Parameters<typeof starterFor>[0][]): ExerciseDef | null {
  const skip = new Set([...r.exercises.map((e) => e.exerciseId), ...painful(d.sessions)]);
  const gear = usableGear(d);
  for (const m of muscles) {
    const e = starterFor(m, gear, skip) ?? LIBRARY.find((x) => !skip.has(x.id) && canDo(x, gear) && workOf(x.id).main[0] === m && !isStretch(x.id));
    if (e) return e;
  }
  return null;
}

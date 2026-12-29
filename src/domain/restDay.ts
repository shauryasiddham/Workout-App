import { LIBRARY } from './library';
import { canDo } from './gear';
import { usableGear } from './ladders';
import { isStretch, muscleLoads, MUSCLE_IDS, stretchOf, type MuscleId } from './muscles';
import { painful } from './review';
import { plannedOn, workedOutOn } from './daily';
import { addDays, dayKey } from './week';
import type { AppData, ExerciseDef, Routine, RoutineExercise } from './types';

const HOUR = 3_600_000;
/** seconds to get into the next stretch */
const SETTLE = 10;
const HOLD = 30;
const ROUNDS = 2;
const PER_STRETCH = (ROUNDS * (HOLD + SETTLE)) / 60;

/** About how long a routine takes. A stretch is its own time; everything else is roughly 2½ minutes a set, with rest. */
export function routineMinutes(list: Pick<RoutineExercise, 'exerciseId' | 'sets' | 'reps'>[]): number {
  let easy = 0;
  let sets = 0;
  for (const e of list) {
    if (isStretch(e.exerciseId)) easy += (e.sets * (e.reps + SETTLE)) / 60;
    else sets += e.sets;
  }
  if (!sets) return Math.max(1, Math.round(easy));
  return Math.max(10, Math.round((sets * 2.5 + easy) / 5) * 5);
}

/** Stretches that loosen these muscles in about this long: every muscle once before any gets a second. */
export function pickStretches(d: AppData, want: readonly MuscleId[], minutes: number, skip: ReadonlySet<string> = new Set()): ExerciseDef[] {
  const gear = usableGear(d);
  const hurts = painful(d.sessions);
  const pool = LIBRARY.filter((e) => isStretch(e.id) && canDo(e, gear) && !hurts.has(e.id) && !skip.has(e.id));
  const room = Math.max(1, Math.round(minutes / PER_STRETCH));
  const wanted = new Set(want);
  const times = new Map<MuscleId, number>();
  const out: ExerciseDef[] = [];
  while (out.length < room) {
    let best: ExerciseDef | null = null;
    let most = 0;
    for (const e of pool) {
      if (out.includes(e)) continue;
      // a muscle that hasn't had a turn is worth far more than one that has
      const worth = stretchOf(e.id).reduce((n, m) => n + (wanted.has(m) ? 1 / (1 + 4 * (times.get(m) ?? 0)) : 0), 0);
      if (worth > most + 1e-9) {
        most = worth;
        best = e;
      }
    }
    if (!best) break;
    out.push(best);
    for (const m of stretchOf(best.id)) times.set(m, (times.get(m) ?? 0) + 1);
  }
  return out.sort((a, b) => LIBRARY.indexOf(a) - LIBRARY.indexOf(b));
}

export const stretchEntry = (e: ExerciseDef, id: string): RoutineExercise => ({ id, exerciseId: e.id, name: e.name, tips: e.tips, sets: ROUNDS, reps: HOLD, weight: 0, kind: 'time', load: 'kg', restSeconds: 0 });

/** Muscles that did real work in the last two days, hardest-worked first. */
export function trainedLately(d: AppData, now = Date.now()): MuscleId[] {
  const lately = d.sessions.filter((s) => s.finishedAt && s.finishedAt <= now && now - s.finishedAt <= 48 * HOUR);
  return [...muscleLoads(lately, d.customExercises)]
    .filter(([, l]) => l.sets >= 1)
    .sort((a, b) => b[1].sets - a[1].sets)
    .map(([m]) => m);
}

export interface RestOffer {
  routine: Routine;
  /** your own rest-day routine, or one put together for today */
  own: boolean;
  /** what it's for, when it follows a workout */
  after: MuscleId[];
}

/** Today's stretch: your own rest-day routine if you have one (the one you did longest ago), or a fresh one for what you trained. */
export function restRoutine(d: AppData, now = Date.now()): RestOffer {
  const after = trainedLately(d, now);
  const own = d.routines.filter((r) => r.rest && r.exercises.length);
  if (own.length) {
    const last = (r: Routine) => Math.max(0, ...d.restLog.filter((s) => s.routineId === r.id).map((s) => s.finishedAt ?? 0));
    return { routine: [...own].sort((a, b) => last(a) - last(b))[0], own: true, after };
  }
  const picks = pickStretches(d, after.length ? after : MUSCLE_IDS, 10);
  return { routine: { id: 'rest-auto', name: 'Easy stretch', rest: true, exercises: picks.map((e) => stretchEntry(e, e.id)) }, own: false, after };
}

/** "Not today" is remembered for the day. */
export const restKey = (now: number) => `rest-day:${dayKey(now)}`;

/** Offered on rest days; without fixed days, the day after you train. Never when it's done or you've trained today. */
export function restOffer(d: AppData, now = Date.now()): RestOffer | null {
  const today = dayKey(now);
  if (d.active || d.quiet.includes(restKey(now)) || workedOutOn(d.restLog, today) || workedOutOn(d.sessions, today)) return null;
  const free = d.settings.workoutDays.length || d.moved[today] ? !plannedOn(d, now) : workedOutOn(d.sessions, dayKey(addDays(now, -1))) > 0;
  if (!free) return null;
  const offer = restRoutine(d, now);
  return offer.routine.exercises.length ? offer : null;
}

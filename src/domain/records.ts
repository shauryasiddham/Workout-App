import { remember } from './remember';
import type { Session, SetLog } from './types';
import { isStretch } from './muscles';

export interface Best {
  exerciseId: string;
  name: string;
  reps: number;
  weight: number;
  at: number;
}

function goodSets(sessions: Session[], exerciseId: string): SetLog[] {
  const out: SetLog[] = [];
  for (const s of sessions)
    for (const e of s.exercises) if (e.exerciseId === exerciseId) for (const set of e.sets) if (set.goodForm) out.push(set);
  return out;
}

/**
 * A set is a new rep best when it's done with good form and beats the most reps
 * ever done with good form at the same or heavier weight. Needs some history,
 * so the very first time you do an exercise isn't counted as "beating" anything.
 */
export function isRepPB(history: SetLog[], set: SetLog): boolean {
  if (!set.goodForm) return false;
  const comparable = history.filter((h) => h.goodForm && h.weight >= set.weight);
  if (history.filter((h) => h.goodForm).length === 0) return false;
  const prev = comparable.reduce((m, h) => Math.max(m, h.reps), 0);
  return set.reps > prev;
}

/** All good-form sets for an exercise across sessions (plus extra in-progress sets). */
export function historyFor(sessions: Session[], exerciseId: string, extra: SetLog[] = []): SetLog[] {
  return [...goodSets(sessions, exerciseId), ...extra.filter((s) => s.goodForm)];
}

/** Best (most reps, then heaviest) good-form set for every exercise. */
export const bestsByExercise = remember(function bestsByExercise(sessions: Session[]): Best[] {
  const m = new Map<string, Best>();
  for (const s of sessions)
    for (const e of s.exercises)
      for (const set of e.sets) {
        if (!set.goodForm) continue;
        const cur = m.get(e.exerciseId);
        if (!cur || set.weight > cur.weight || (set.weight === cur.weight && set.reps > cur.reps))
          m.set(e.exerciseId, { exerciseId: e.exerciseId, name: e.name, reps: set.reps, weight: set.weight, at: set.at });
      }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
});

/** Count of PB moments across all history, in order (for badges). */
export function countPBs(sessions: Session[]): number {
  const ordered = [...sessions].filter((s) => s.finishedAt).sort((a, b) => a.startedAt - b.startedAt);
  const hist = new Map<string, SetLog[]>();
  let n = 0;
  for (const s of ordered)
    for (const e of s.exercises)
      for (const set of isStretch(e.exerciseId) ? [] : e.sets) {
        const h = hist.get(e.exerciseId) ?? [];
        if (isRepPB(h, set)) n++;
        h.push(set);
        hist.set(e.exerciseId, h);
      }
  return n;
}

/** The last finished session that included this exercise. */
export function lastResult(sessions: Session[], exerciseId: string): SetLog[] | null {
  const ordered = [...sessions].filter((s) => s.finishedAt).sort((a, b) => b.finishedAt! - a.finishedAt!);
  for (const s of ordered) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId && x.sets.length > 0);
    if (e) return e.sets;
  }
  return null;
}

/** Epley estimated one-rep max. Only meaningful with added weight and up to ~12 reps. */
export function estimatedMax(reps: number, weight: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

export interface SeriesPoint {
  at: number;
  heaviest: number;
  bestReps: number;
  estMax: number;
}

/** One point per finished session that included the exercise, using good-form sets only. */
export function exerciseSeries(sessions: Session[], exerciseId: string): SeriesPoint[] {
  return sessions
    .filter((s) => s.finishedAt)
    .sort((a, b) => a.finishedAt! - b.finishedAt!)
    .flatMap((s) => {
      const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((x) => x.goodForm));
      if (!sets.length) return [];
      return [
        {
          at: s.finishedAt!,
          heaviest: Math.max(...sets.map((x) => x.weight)),
          bestReps: Math.max(...sets.map((x) => x.reps)),
          estMax: Math.max(...sets.map((x) => estimatedMax(x.reps, x.weight))),
        },
      ];
    });
}

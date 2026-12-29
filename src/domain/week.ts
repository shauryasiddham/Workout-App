import { remember } from './remember';
import type { Session } from './types';

const DAY = 86_400_000;

/** Local-time Monday 00:00 of the week containing `t`. */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

export function weekKey(t: number): string {
  const d = new Date(weekStart(t));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Start of the week `n` weeks before the week containing `t` (DST-safe). */
export function weeksBefore(t: number, n: number): number {
  const d = new Date(weekStart(t));
  d.setDate(d.getDate() - 7 * n);
  return d.getTime();
}

export interface WeekSummary {
  key: string;
  start: number;
  count: number;
  goal: number;
  met: boolean;
}

/** Group finished sessions by week. */
export function sessionsByWeek(sessions: Session[]): Map<string, Session[]> {
  const m = new Map<string, Session[]>();
  for (const s of sessions) {
    if (!s.finishedAt) continue;
    const k = weekKey(s.finishedAt);
    const arr = m.get(k);
    if (arr) arr.push(s);
    else m.set(k, [s]);
  }
  return m;
}

/** The goal for a week: the lowest goal that was in force during it, else the current goal. */
export function goalForWeek(list: Session[] | undefined, currentGoal: number): number {
  if (!list || list.length === 0) return currentGoal;
  let g = Infinity;
  for (const s of list) g = Math.min(g, s.goal ?? currentGoal);
  return g;
}

/** Summaries for the last `n` weeks, oldest first, ending with the current week. */
export const recentWeeks = remember(function recentWeeks(sessions: Session[], currentGoal: number, n: number, now: number = Date.now()): WeekSummary[] {
  const by = sessionsByWeek(sessions);
  const out: WeekSummary[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = weeksBefore(now, i);
    const key = weekKey(start);
    const list = by.get(key);
    const goal = i === 0 ? currentGoal : goalForWeek(list, currentGoal);
    const count = list?.length ?? 0;
    out.push({ key, start, count, goal, met: count >= goal });
  }
  return out;
});

export function thisWeekCount(sessions: Session[], now = Date.now()): number {
  const k = weekKey(now);
  return sessions.filter((s) => s.finishedAt && weekKey(s.finishedAt) === k).length;
}

export { DAY };

/** Total weight moved (reps × weight) per week for the last `n` weeks, oldest first. */
export const weeklyVolume = remember(function weeklyVolume(sessions: Session[], n: number, now: number = Date.now()): { key: string; start: number; volume: number; sets: number }[] {
  const by = sessionsByWeek(sessions);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = weeksBefore(now, i);
    const key = weekKey(start);
    let volume = 0;
    let sets = 0;
    for (const s of by.get(key) ?? [])
      for (const e of s.exercises)
        for (const set of e.sets) {
          if (e.kind !== 'time') volume += set.reps * set.weight;
          sets++;
        }
    out.push({ key, start, volume, sets });
  }
  return out;
});

export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Number of finished workouts per local day. */
export function trainingDays(sessions: Session[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of sessions) if (s.finishedAt) m.set(dayKey(s.finishedAt), (m.get(dayKey(s.finishedAt)) ?? 0) + 1);
  return m;
}

export const addDays = (t: number, n: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
/** Day keys Monday to Sunday of the week starting at `start`. */
export const daysOfWeek = (start: number) => Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i)));

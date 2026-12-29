import { remember } from './remember';
import type { AppData, Session } from './types';
import { daysOfWeek, weekKey, weekStart, weeksBefore } from './week';

export const nextWeek = (start: number) => weeksBefore(start, -1);
export const inWeek = (sessions: readonly Session[], start: number) => sessions.filter((s) => s.finishedAt && weekStart(s.finishedAt) === start);

export function hasWeek(d: AppData, start: number): boolean {
  const keys = daysOfWeek(start);
  return inWeek(d.sessions, start).length > 0 || d.meals.some((m) => keys.includes(m.day)) || keys.some((k) => d.daily[k]?.steps || d.daily[k]?.morningAt || d.daily[k]?.water);
}

/** The report to offer on Today: this week's on a Sunday, otherwise last week's until you've opened it. */
export function reportDue(d: AppData, now = Date.now()): { key: string; start: number } | null {
  const start = new Date(now).getDay() === 0 ? weekStart(now) : weeksBefore(now, 1);
  const key = weekKey(start);
  if (d.reportSeen && d.reportSeen >= key) return null;
  return hasWeek(d, start) ? { key, start } : null;
}

/** The week a report's focus is for. */
export const focusWeek = (start: number) => weekKey(nextWeek(start));

/** Weeks with something in them, newest first. */
export const reportWeeks = remember(function reportWeeks(d: AppData, now: number = Date.now(), max: number = 26): number[] {
  const out: number[] = [];
  for (let i = 0; i < max; i++) {
    const s = weeksBefore(now, i);
    if (hasWeek(d, s)) out.push(s);
  }
  return out;
});

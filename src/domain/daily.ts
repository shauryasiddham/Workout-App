import { dateText } from './dates';
import type { AppData, DayLog, Session } from './types';
import { dayKey, weekStart } from './week';

const DAY = 86_400_000;
const addDays = (t: number, n: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d.getTime();
};

export const isWorkoutDay = (workoutDays: number[], t: number) => workoutDays.length === 0 || workoutDays.includes(new Date(t).getDay());

/** Your usual workout days, with any one-off change for that date. */
export function plannedOn(d: Pick<AppData, 'settings' | 'moved'>, t: number): boolean {
  const once = d.moved?.[dayKey(t)];
  return once ? once === 'on' : isWorkoutDay(d.settings.workoutDays, t);
}

export function workedOutOn(sessions: Session[], key: string): number {
  return sessions.filter((s) => s.finishedAt && dayKey(s.finishedAt) === key).length;
}

export interface Rings {
  morning: { done: boolean; moves: number };
  steps: { value: number; goal: number; done: boolean };
  workout: { scheduled: boolean; done: boolean; anyDay: boolean };
}

export function todayRings(d: AppData, now = Date.now()): Rings {
  const key = dayKey(now);
  const log: DayLog = d.daily[key] ?? {};
  const steps = log.steps ?? 0;
  return {
    morning: { done: !!log.morningAt, moves: d.morning.length },
    steps: { value: steps, goal: d.settings.stepGoal, done: steps >= d.settings.stepGoal },
    workout: {
      scheduled: plannedOn(d, now),
      done: workedOutOn(d.sessions, key) > 0,
      anyDay: d.settings.workoutDays.length === 0 && !d.moved?.[key],
    },
  };
}

export interface StripDay {
  key: string;
  t: number;
  label: string;
  date: number;
  scheduled: boolean;
  workedOut: boolean;
  /** a rest-day stretch was done */
  stretched: boolean;
  morning: boolean;
  steps: boolean;
  today: boolean;
  future: boolean;
}

/** Monday–Sunday of this week. */
export function weekStrip(d: AppData, now = Date.now()): StripDay[] {
  const start = weekStart(now);
  const todayKey = dayKey(now);
  return Array.from({ length: 7 }, (_, i) => {
    const t = addDays(start, i);
    const key = dayKey(t);
    const log = d.daily[key] ?? {};
    return {
      key,
      t,
      label: dateText(t, { weekday: 'narrow' }),
      date: new Date(t).getDate(),
      scheduled: d.moved?.[key] ? d.moved[key] === 'on' : d.settings.workoutDays.includes(new Date(t).getDay()),
      workedOut: workedOutOn(d.sessions, key) > 0,
      stretched: workedOutOn(d.restLog ?? [], key) > 0,
      morning: !!log.morningAt,
      steps: (log.steps ?? 0) >= d.settings.stepGoal,
      today: key === todayKey,
      future: t > now && key !== todayKey,
    };
  });
}

/** Last n days of steps, oldest first. */
export function stepHistory(daily: Record<string, DayLog>, n: number, now = Date.now()) {
  return Array.from({ length: n }, (_, i) => {
    const t = addDays(now, i - n + 1);
    const key = dayKey(t);
    return { key, t, steps: daily[key]?.steps ?? 0 };
  });
}

export function morningsThisWeek(daily: Record<string, DayLog>, now = Date.now()): number {
  const start = weekStart(now);
  let n = 0;
  for (let i = 0; i < 7; i++) if (daily[dayKey(addDays(start, i))]?.morningAt) n++;
  return n;
}

export const greeting = (now = Date.now()) => {
  const h = new Date(now).getHours();
  return h < 5 ? 'Up late?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export { DAY };

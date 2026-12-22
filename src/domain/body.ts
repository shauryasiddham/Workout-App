import type { AppData, Body, Session } from './types';
import { weekStart, weeksBefore } from './week';
import { morningMinutes } from './morning';

/**
 * Private body estimates. Everything here is a rough, friendly estimate —
 * no targets, no comparisons, no BMI.
 */

export const LB_PER_KG = 2.20462;
export const toDisplayWeight = (kg: number, units: string) => Math.round((units === 'lb' ? kg * LB_PER_KG : kg) * 10) / 10;
export const fromDisplayWeight = (v: number, units: string) => Math.round((units === 'lb' ? v / LB_PER_KG : v) * 100) / 100;

export function ageFrom(birthYear: number | undefined, now = Date.now()): number | undefined {
  if (!birthYear) return undefined;
  const a = new Date(now).getFullYear() - birthYear;
  return a > 0 && a < 120 ? a : undefined;
}

export function currentWeight(body: Body): number | undefined {
  return body.weights.length ? body.weights[body.weights.length - 1].kg : undefined;
}

export function weightSeries(body: Body): { x: number; y: number }[] {
  return [...body.weights].sort((a, b) => a.at - b.at).map((w) => ({ x: w.at, y: w.kg }));
}

/** Neutral one-liner about the weight trend; never praises or scolds a direction. */
export function weightTrend(body: Body, units: string): string {
  const s = weightSeries(body);
  if (s.length < 2) return s.length ? 'Log again any time to see a trend.' : '';
  const diff = toDisplayWeight(s[s.length - 1].y, units) - toDisplayWeight(s[0].y, units);
  const since = new Date(s[0].x).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const d = Math.round(Math.abs(diff) * 10) / 10;
  if (d < 0.5) return `About the same since ${since}.`;
  return `${diff < 0 ? 'Down' : 'Up'} ${d} ${units} since ${since}.`;
}

/* ---------------- Heart rate ---------------- */

/** Tanaka formula: 208 − 0.7 × age. */
export const maxHr = (age: number) => Math.round(208 - 0.7 * age);

export interface HrZone {
  zone: number;
  name: string;
  feel: string;
  lo: number;
  hi: number;
}

const ZONES: [string, string, number, number][] = [
  ['Easy', 'Warm-up, walking, mobility', 0.5, 0.6],
  ['Steady', 'Can chat in full sentences', 0.6, 0.7],
  ['Tempo', 'Short sentences only', 0.7, 0.8],
  ['Hard', 'A few words at a time', 0.8, 0.9],
  ['Max', 'All-out, very short bursts', 0.9, 1],
];

export function hrZones(age: number): HrZone[] {
  const m = maxHr(age);
  return ZONES.map(([name, feel, lo, hi], i) => ({ zone: i + 1, name, feel, lo: Math.round(m * lo), hi: Math.round(m * hi) }));
}

/* ---------------- Calories ---------------- */

const MET_STRENGTH = 5;
const MET_HOLDS = 3.8;
const MET_MOBILITY = 2.5;

/** Minutes a session took (from start to finish), with a sane fallback and cap. */
export function sessionMinutes(s: Session): number {
  const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
  const fallback = Math.max(5, sets * 2);
  if (!s.finishedAt) return fallback;
  const m = (s.finishedAt - s.startedAt) / 60000;
  if (!(m > 1)) return fallback;
  return Math.min(m, 150);
}

const kcal = (met: number, kg: number, minutes: number) => met * kg * (minutes / 60);

export function workoutCalories(s: Session, kg: number): number {
  let reps = 0;
  let holds = 0;
  for (const e of s.exercises) {
    if (e.kind === 'time') holds += e.sets.length;
    else reps += e.sets.length;
  }
  const total = reps + holds;
  const met = total ? (reps * MET_STRENGTH + holds * MET_HOLDS) / total : MET_STRENGTH;
  return Math.round(kcal(met, kg, sessionMinutes(s)));
}

export const morningCalories = (minutes: number, kg: number) => Math.round(kcal(MET_MOBILITY, kg, minutes));
/** ~0.5 kcal per kg per 1,000 steps (a gentle walking pace). */
export const stepCalories = (steps: number, kg: number) => Math.round(steps * kg * 0.0005);

export interface CalorieWeek {
  start: number;
  workouts: number;
  morning: number;
  steps: number;
  total: number;
}

/** Estimated calories per week, oldest first, for the last n weeks (incl. this one). */
export function weeklyCalories(d: Pick<AppData, 'sessions' | 'daily' | 'morning'>, kg: number, n: number, now = Date.now()): CalorieWeek[] {
  const morningMin = d.morning.length ? morningMinutes(d.morning) : 5;
  const weeks: CalorieWeek[] = Array.from({ length: n }, (_, i) => ({ start: weeksBefore(now, n - 1 - i), workouts: 0, morning: 0, steps: 0, total: 0 }));
  const index = new Map(weeks.map((w, i) => [w.start, i]));
  for (const s of d.sessions) {
    const i = index.get(weekStart(s.finishedAt ?? s.startedAt));
    if (i !== undefined) weeks[i].workouts += workoutCalories(s, kg);
  }
  for (const [key, log] of Object.entries(d.daily)) {
    const [y, m, day] = key.split('-').map(Number);
    const t = new Date(y, m - 1, day, 12).getTime();
    const i = index.get(weekStart(t));
    if (i === undefined) continue;
    if (log.morningAt) weeks[i].morning += morningCalories(morningMin, kg);
    if (log.steps) weeks[i].steps += stepCalories(log.steps, kg);
  }
  for (const w of weeks) w.total = w.workouts + w.morning + w.steps;
  return weeks;
}


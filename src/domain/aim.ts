import type { Aim, ExerciseKind, Load, Readiness, Session, SessionExercise } from './types';
import { findExercise } from './library';
import { harderThan } from './ladders';
import type { Gear } from './gear';
import { isStretch } from './muscles';
import { fmtLoad } from './load';

/** The parts of a routine entry (or a workout entry) that a target depends on. */
export interface Plan {
  exerciseId: string;
  reps: number;
  repsMax?: number;
  weight: number;
  sets: number;
  kind?: ExerciseKind;
  load?: Load;
  path?: string;
}

export interface AimContext {
  sessions: readonly Session[];
  levelKg: number;
  units: string;
  gear: readonly Gear[];
  readiness?: Readiness;
  /** lighter weeks: exercise id → end time */
  easing?: Record<string, number>;
  now?: number;
}

const DAY = 86_400_000;
const LONG_BREAK = 21 * DAY;

export const isHold = (e: { exerciseId: string; kind?: ExerciseKind }) => e.kind === 'time' || findExercise(e.exerciseId)?.kind === 'time';
export const weightStep = (load: Load | undefined, levelKg: number, units: string) => (load === 'level' ? levelKg : units === 'lb' ? 5 : 2.5);
export const planOf = (e: SessionExercise): Plan => ({ exerciseId: e.exerciseId, reps: e.targetReps, repsMax: e.targetRepsMax, weight: e.targetWeight, sets: e.targetSets, kind: e.kind, load: e.load, path: e.path });

/** Last time you did it on a normal day. Tired days and lighter weeks only count if there's nothing else. */
export function lastEntry(sessions: readonly Session[], exerciseId: string): { e: SessionExercise; at: number } | null {
  let fallback: { e: SessionExercise; at: number } | null = null;
  const ordered = [...sessions].filter((s) => s.finishedAt).sort((a, b) => b.finishedAt! - a.finishedAt!);
  for (const s of ordered) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId && x.sets.length > 0);
    if (!e) continue;
    const hit = { e, at: s.finishedAt! };
    if (s.readiness !== 'tired' && !e.eased) return hit;
    fallback ??= hit;
  }
  return fallback;
}

/** Your usual reps at your working weight. */
export function usual(e: SessionExercise): { reps: number; weight: number } {
  const weight = Math.max(0, ...e.sets.map((s) => s.weight));
  const at = e.sets.filter((s) => s.weight === weight);
  return { weight, reps: Math.round(at.reduce((n, s) => n + s.reps, 0) / Math.max(1, at.length)) };
}

/** Bodyweight with one fixed number (no range): reps can simply keep climbing. */
function canClimb(p: Plan, weight: number, reps: number, gear: readonly Gear[]): boolean {
  if (p.repsMax || p.path || weight > 0) return false;
  const def = findExercise(p.exerciseId);
  if (def && !def.bodyweight) return false;
  const plenty = reps >= (isHold(p) ? 45 : 12);
  return !(plenty && harderThan(p.exerciseId, gear));
}

/** A fair first guess at a heavier weight: what last time's strength is worth there. */
export function startReps(u: { reps: number; weight: number }, p: Plan): number {
  if (u.weight <= 0 || p.weight <= u.weight) return p.reps;
  const least = Math.min(isHold(p) ? 10 : 5, p.reps);
  const guess = isHold(p) ? Math.round((u.reps * u.weight) / p.weight / 5) * 5 : Math.round(30 * ((u.weight * (1 + u.reps / 30)) / p.weight - 1));
  return Math.max(least, Math.min(p.reps, guess));
}

function normalAim(p: Plan, c: AimContext): Aim {
  const last = lastEntry(c.sessions, p.exerciseId);
  if (!last) return { reps: p.reps, weight: p.weight, kind: 'first' };
  const { e } = last;
  const u = usual(e);
  const top = Math.max(p.reps, p.repsMax ?? 0);
  const inc = isHold(p) ? 5 : 1;
  const changed = p.weight !== e.targetWeight;

  if (p.weight > u.weight && (changed || u.weight === 0 || u.reps >= top)) return { reps: startReps(u, p), weight: p.weight, kind: 'newweight', ...(isHold(p) ? {} : { test: true }) };
  if (changed && p.weight < u.weight) return { reps: Math.max(p.reps, Math.min(top, u.reps)), weight: p.weight, kind: 'same' };

  const weight = u.weight;
  if ((c.now ?? Date.now()) - last.at > LONG_BREAK) return { reps: Math.max(1, u.reps), weight, kind: 'back' };
  const rough = e.feel === 'hard' || e.feel === 'pain' || e.sets.some((s) => !s.goodForm);
  if (rough) return { reps: Math.max(1, Math.min(top, u.reps)), weight, kind: 'same' };
  if (e.sets.length < Math.min(p.sets, e.targetSets)) return { reps: Math.max(1, Math.min(Math.max(top, u.reps), u.reps)), weight, kind: 'sets' };
  const all = e.sets.every((s) => s.reps >= top && s.weight >= weight);
  if (canClimb(p, weight, u.reps, c.gear)) return { reps: u.reps + inc, weight, kind: 'up' };
  if (all) return { reps: Math.max(top, u.reps), weight, kind: 'top' };
  return { reps: Math.max(1, Math.min(Math.max(top, u.reps), u.reps + inc)), weight, kind: 'up' };
}

const lessReps = (reps: number) => Math.max(1, Math.min(reps > 2 ? reps - 1 : reps, Math.round(reps * 0.85)));

/** Today's target for one exercise. The review and the workout page both use this, so they always agree. */
export function aimFor(p: Plan, c: AimContext): Aim {
  // a stretch is just its time: nothing to beat
  if (isStretch(p.exerciseId)) return { reps: p.reps, weight: 0, kind: 'stretch' };
  let a = normalAim(p, c);
  // no all-out sets on a lighter week or a tired day
  if (a.test && (c.readiness === 'tired' || isEased(p.exerciseId, c))) a = { reps: a.reps, weight: a.weight, kind: a.kind };
  if (isEased(p.exerciseId, c)) {
    const inc = weightStep(p.load, c.levelKg, c.units);
    const w = Math.min(a.weight - inc, Math.round((a.weight * 0.9) / inc) * inc);
    a = w > 0 ? { ...a, weight: +w.toFixed(2), kind: 'light' } : { ...a, reps: lessReps(a.reps), kind: 'light' };
  }
  if (c.readiness === 'tired') a = { ...a, reps: lessReps(a.reps), kind: 'tired' };
  return a;
}

export const isEased = (exerciseId: string, c: Pick<AimContext, 'easing' | 'now'>) => (c.easing?.[exerciseId] ?? 0) > (c.now ?? Date.now());

/** Later sets come out a bit lower than an all-out first one. */
const AFTER_TEST = 0.82;

/** The target for one set (0-based). Only differs from the day's target after a test set; `from` is what that set gave. */
export function setAim(e: Pick<SessionExercise, 'sets' | 'targetReps' | 'targetRepsMax'>, aim: Aim, setNo: number): Aim & { from?: number } {
  const first = e.sets[0];
  if (!aim.test || setNo < 1 || !first) return aim;
  const top = Math.max(e.targetReps, e.targetRepsMax ?? 0);
  // a rep that wasn't clean doesn't count
  const clean = first.goodForm ? first.reps : first.reps - 1;
  return { reps: Math.max(1, Math.min(top, Math.round(clean * AFTER_TEST))), weight: aim.weight, kind: aim.kind, from: first.reps };
}

/** Did you reach today's target on every planned set? Null when there was no target to compare with. */
export function aimHit(e: SessionExercise): boolean | null {
  if (!e.aim || e.aim.kind === 'first' || e.aim.kind === 'stretch' || !e.sets.length) return null;
  const { reps, weight } = e.aim;
  const need = (k: number) => (!e.aim!.test ? reps : k === 0 ? 1 : setAim(e, e.aim!, k).reps);
  return e.sets.filter((s, k) => s.goodForm && s.reps >= need(k) && s.weight >= weight).length >= Math.max(1, e.targetSets);
}

/** "9 reps", "35 s", "9 reps @ Level 2" */
export function aimText(a: Aim, p: Pick<Plan, 'exerciseId' | 'kind' | 'load'>, levelKg: number, units: string): string {
  const load = fmtLoad(a.weight, p.load, levelKg, units);
  return `${a.reps} ${isHold(p) ? 's' : a.reps === 1 ? 'rep' : 'reps'}${load ? ` @ ${load}` : ''}`;
}

/** One short line on why this is today's target. */
export function aimWhy(a: Aim & { from?: number }, hold: boolean): string {
  switch (a.kind) {
    case 'stretch':
      return 'Ease in and breathe. No need to push it.';
    case 'first':
      return 'First time. Find a pace that feels right.';
    case 'up':
      return `A little more than last time${hold ? '' : ', on every set'}.`;
    case 'same':
      return 'Same as last time. Make every set feel solid.';
    case 'sets':
      return 'Same as last time. Aim to finish every set.';
    case 'top':
      return 'You’ve got this one covered.';
    case 'newweight':
      if (a.test) return `Probably around ${a.reps}. Stop when you could do just one more with good form.`;
      if (a.from !== undefined) return `Based on your first set of ${a.from}.`;
      return 'Heavier now, so ease in and build back up.';
    case 'back':
      return 'Been a while. Ease back in where you left off.';
    case 'light':
      return 'Lighter week. It’s meant to feel easy.';
    case 'tired':
      return 'Eased down for today. Showing up is what counts.';
  }
}

import { fmtLoad } from './load';
import type { Attempt, Goal, Session, SetLog } from './types';

/** Every good-form set for an exercise: workouts plus quick goal attempts. */
export function cleanSets(sessions: Session[], attempts: Attempt[], exerciseId: string): SetLog[] {
  const out: SetLog[] = [];
  for (const s of sessions) for (const e of s.exercises) if (e.exerciseId === exerciseId) for (const set of e.sets) if (set.goodForm) out.push(set);
  for (const a of attempts) if (a.exerciseId === exerciseId && a.set.goodForm) out.push(a.set);
  return out;
}

export interface GoalProgress {
  /** most clean reps at the goal weight or heavier */
  best: number;
  pct: number;
  reached: boolean;
  /** when it was first reached, if it was */
  reachedAt?: number;
}

export function goalProgress(goal: Goal, sessions: Session[], attempts: Attempt[]): GoalProgress {
  const sets = cleanSets(sessions, attempts, goal.exerciseId).filter((s) => s.weight >= goal.weight - 1e-9);
  const best = sets.reduce((m, s) => Math.max(m, s.reps), 0);
  const first = sets.filter((s) => s.reps >= goal.reps).sort((a, b) => a.at - b.at)[0];
  return { best, pct: Math.min(1, goal.reps ? best / goal.reps : 0), reached: !!first, reachedAt: first?.at };
}

/** Goals not yet marked achieved that your history now reaches. */
export function newlyReached(goals: Goal[], sessions: Session[], attempts: Attempt[]): Goal[] {
  return goals.filter((g) => !g.achievedAt && goalProgress(g, sessions, attempts).reached);
}

/** A sensible next step after reaching a goal. */
export function nextGoal(g: Goal, levelKg: number): Pick<Goal, 'reps' | 'weight'> {
  if (g.load === 'level') return { reps: g.reps, weight: g.weight + levelKg };
  if (g.weight > 0) return { reps: g.reps, weight: g.weight + 2.5 };
  if (g.kind === 'time') return { reps: g.reps + 15, weight: 0 };
  return { reps: g.reps < 5 ? g.reps + 2 : g.reps + 5, weight: 0 };
}

/** Rep range done: every target set hit the top of the range with good form. */
export function rangeTopped(sets: SetLog[], targetSets: number, repsMax?: number): boolean {
  if (!repsMax) return false;
  const good = sets.filter((s) => s.goodForm && s.reps >= repsMax);
  return good.length >= targetSets && targetSets > 0;
}

/** "15 clean reps @ Level 3" */
export const goalLine = (g: Pick<Goal, 'reps' | 'weight' | 'load' | 'kind'>, levelKg: number, units: string) =>
  [`${g.reps} clean ${g.kind === 'time' ? 'seconds' : g.reps === 1 ? 'rep' : 'reps'}`, fmtLoad(g.weight, g.load, levelKg, units)].filter(Boolean).join(' @ ');

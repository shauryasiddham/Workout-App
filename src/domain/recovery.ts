import type { AppData, Routine, Session } from './types';
import { MUSCLE_IDS, muscleLoads, shadeOf, workOf, type MuscleId } from './muscles';

const HOUR = 3_600_000;
export type RecoveryState = 'ready' | 'recovering' | 'trained';
export interface Recovery {
  state: RecoveryState;
  /** when it's rested again; 0 when ready */
  readyAt: number;
}

/** Good or lots of work wants about 2 days; a little wants 1. */
const restHours = (sets: number) => [0, 24, 48, 48][shadeOf(sets)];

export function recovery(sessions: readonly Session[], custom: AppData['customExercises'] = [], now = Date.now()): Map<MuscleId, Recovery> {
  const out = new Map<MuscleId, Recovery>(MUSCLE_IDS.map((m) => [m, { state: 'ready', readyAt: 0 }]));
  for (const s of sessions) {
    if (!s.finishedAt || s.finishedAt > now || now - s.finishedAt > 48 * HOUR) continue;
    for (const [m, l] of muscleLoads([s], custom)) {
      const readyAt = s.finishedAt + restHours(l.sets) * HOUR;
      if (l.sets <= 0 || readyAt <= now || readyAt <= out.get(m)!.readyAt) continue;
      out.set(m, { readyAt, state: readyAt - now > 24 * HOUR ? 'trained' : 'recovering' });
    }
  }
  return out;
}

export const RECOVERY_WORDS: Record<RecoveryState, string> = { ready: 'Ready', recovering: 'Recovering', trained: 'Just trained' };

export function readyWhen(r: Recovery, now = Date.now()): string {
  if (r.state === 'ready') return 'rested and ready';
  const h = Math.ceil((r.readyAt - now) / HOUR);
  return h <= 6 ? 'ready in a few hours' : h <= 24 ? 'ready in about a day' : 'ready in about 2 days';
}

/** Share of a routine's sets whose main muscles are rested (0–1). */
export function restedShare(r: Routine, rec: Map<MuscleId, Recovery>, custom: AppData['customExercises'] = []): number {
  let total = 0;
  let ready = 0;
  for (const e of r.exercises) {
    const main = workOf(e.exerciseId, custom).main;
    if (!main.length) continue;
    total += e.sets;
    ready += (e.sets * main.filter((m) => rec.get(m)!.state === 'ready').length) / main.length;
  }
  return total ? ready / total : 1;
}

/** Another routine whose muscles are clearly more rested than the one that's next. */
export function betterToday(next: Routine | null, routines: readonly Routine[], sessions: readonly Session[], custom: AppData['customExercises'] = [], now = Date.now()): Routine | null {
  if (!next || routines.length < 2) return null;
  const rec = recovery(sessions, custom, now);
  const base = restedShare(next, rec, custom);
  const best = routines
    .filter((r) => r.id !== next.id)
    .map((r) => ({ r, share: restedShare(r, rec, custom) }))
    .sort((a, b) => b.share - a.share)[0];
  return best && base < 0.7 && best.share - base >= 0.25 ? best.r : null;
}

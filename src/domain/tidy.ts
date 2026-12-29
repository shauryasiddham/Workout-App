import type { AppData, Routine } from './types';
import { plannedOn, workedOutOn } from './daily';
import { dateText } from './dates';
import { type Quiet, changedTargets, otherDays, realRest } from './habits';
import { remember } from './remember';
import { addDays, dayKey, thisWeekCount, weekStart } from './week';

/** One small offer on Today. Nothing happens unless you tap yes. */
export interface Suggestion {
  /** saying no hides this one for good */
  key: string;
  title: string;
  text: string;
  yes: string;
  no?: string;
  does:
    | { kind: 'move'; from: string; to: string }
    | { kind: 'days'; days: number[] }
    | { kind: 'rest'; routineId: string; exerciseId: string; seconds: number }
    | { kind: 'target'; routineId: string; exerciseId: string; patch: { sets?: number; weight?: number } }
    | { kind: 'remove'; routineId: string };
  done: string;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A workout left open: when you last did something in it, if that's 3 hours ago or more. */
export function forgotten(d: AppData, now = Date.now()): { last: number; sets: number } | null {
  if (!d.active) return null;
  const at = d.active.exercises.flatMap((e) => e.sets.map((s) => s.at));
  const last = Math.max(d.active.startedAt, ...at);
  return now - last >= 3 * HOUR ? { last, sets: at.length } : null;
}

/** A planned workout from earlier this week that didn't happen, and a free day that's left. */
export function missed(d: AppData, now = Date.now()): Suggestion | null {
  if (!d.settings.workoutDays.length || !d.sessions.length) return null;
  const start = weekStart(now);
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const past = days.filter((t) => dayKey(t) < today);
  const first = dayKey(d.sessions[0].finishedAt ?? now);
  const open = past.filter((t) => plannedOn(d, t) && dayKey(t) > first && !workedOutOn(d.sessions, dayKey(t)));
  // a workout on a free day already made up for one
  const extra = days.filter((t) => dayKey(t) <= today && !plannedOn(d, t) && workedOutOn(d.sessions, dayKey(t))).length;
  if (open.length <= extra || thisWeekCount(d.sessions, now) >= d.settings.weeklyGoal) return null;
  const from = open[open.length - 1];
  const to = days.find((t) => dayKey(t) >= today && !plannedOn(d, t) && !workedOutOn(d.sessions, dayKey(t)));
  if (!to) return null;
  const when = dayKey(to) === today ? 'today' : dayKey(to) === dayKey(addDays(now, 1)) ? 'tomorrow' : dateText(to, { weekday: 'long' });
  return {
    key: `missed:${dayKey(from)}`,
    title: 'Fit it in this week?',
    text: `${dateText(from, { weekday: 'long' })}’s workout could go to ${when}, just this week. Or leave it, that’s fine too.`,
    yes: `Move to ${when}`,
    no: 'Leave it',
    does: { kind: 'move', from: dayKey(from), to: dayKey(to) },
    done: `Moved to ${when}`,
  };
}

const settled = (r: Routine, now: number) => !r.createdAt || now - r.createdAt > 3 * DAY;

/** Two routines that are nearly the same, or one that never got any exercises. */
export function leftovers(d: AppData, now = Date.now(), quiet: Quiet = new Set()): Suggestion | null {
  const empty = d.routines.find((r) => !r.exercises.length && !r.coach && settled(r, now) && !quiet.has(`empty:${r.id}`));
  if (empty)
    return { key: `empty:${empty.id}`, title: 'Clear this out?', text: `${empty.name || 'A routine'} has no exercises in it.`, yes: `Remove ${empty.name || 'it'}`, does: { kind: 'remove', routineId: empty.id }, done: 'Routine removed' };
  const used = (r: Routine) => Math.max(0, ...[...d.sessions, ...d.restLog].filter((s) => s.routineId === r.id).map((s) => s.finishedAt ?? 0));
  const mine = d.routines.filter((r) => !r.coach && r.exercises.length >= 3 && settled(r, now));
  for (let i = 0; i < mine.length; i++)
    for (let j = i + 1; j < mine.length; j++) {
      const [a, b] = [mine[i], mine[j]];
      if (!!a.rest !== !!b.rest) continue;
      const A = new Set(a.exercises.map((e) => e.exerciseId));
      const B = new Set(b.exercises.map((e) => e.exerciseId));
      const both = [...A].filter((x) => B.has(x)).length;
      if (both / (A.size + B.size - both) < 0.8 || quiet.has(`twin:${[a.id, b.id].sort().join(':')}`)) continue;
      const [keep, drop] = used(b) > used(a) ? [b, a] : [a, b];
      return {
        key: `twin:${[a.id, b.id].sort().join(':')}`,
        title: 'Two of the same?',
        text: `${keep.name} and ${drop.name} are almost identical${used(keep) > used(drop) ? `, and you use ${keep.name} more recently` : ''}. Remove ${drop.name}? Past workouts stay.`,
        yes: `Remove ${drop.name}`,
        no: 'Keep both',
        does: { kind: 'remove', routineId: drop.id },
        done: `${drop.name} removed`,
      };
    }
  return null;
}

/** At most one suggestion, never during a workout, and never one you turned down. After an answer, the rest wait until tomorrow. */
export const suggestion = remember(function suggestion(d: AppData, now: number): Suggestion | null {
  if (!d.settings.suggest || d.active) return null;
  const quiet = new Set(d.quiet);
  const m = missed(d, now);
  if (m && !quiet.has(m.key)) return m;
  if (quiet.has(`answered:${dayKey(now)}`)) return null;
  const days = otherDays(d, now);
  if (days && !quiet.has(days.key)) return days;
  return changedTargets(d, quiet) ?? realRest(d, quiet) ?? leftovers(d, now, quiet);
});

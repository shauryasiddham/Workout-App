import { remember } from './remember';
import { isStretch } from './muscles';
import type { Session } from './types';
import { isHold } from './aim';
import { fmtLoad } from './load';
import { estimatedMax } from './records';
import { plain } from './review';

const DAY = 86_400_000;
const WINDOW = 30;

export interface Change {
  exerciseId: string;
  name: string;
  then: string;
  now: string;
  better: boolean;
}

export type Comparison =
  | { ready: false; readyAt: number | null }
  | { ready: true; empty: boolean; perWeek: { then: number; now: number }; exercises: Change[]; improved: number };

/** The last 30 days next to the 30 days that ended `months` ago. */
export const thenVsNow = remember(function thenVsNow(sessions: readonly Session[], months: 1 | 3, levelKg: number, units: string, now: number = Date.now()): Comparison {
  const done = sessions.filter((s) => s.finishedAt && s.finishedAt <= now);
  if (!done.length) return { ready: false, readyAt: null };
  const first = Math.min(...done.map((s) => s.finishedAt!));
  const edge = now - months * 30 * DAY;
  // needs at least a week of history on the far side
  const readyAt = first + (months * 30 + 7) * DAY;
  if (readyAt > now) return { ready: false, readyAt };
  const then = done.filter((s) => s.finishedAt! <= edge && s.finishedAt! > edge - WINDOW * DAY);
  const recent = done.filter((s) => s.finishedAt! > now - WINDOW * DAY);
  const weeks = (from: number, to: number) => Math.max(1, (to - Math.max(from, first)) / (7 * DAY));
  const per = (n: number, w: number) => Math.round((n / w) * 10) / 10;

  const best = (list: Session[]) => {
    const m = new Map<string, { score: number; text: string; name: string }>();
    for (const s of list)
      for (const e of s.exercises)
        for (const x of isStretch(e.exerciseId) ? [] : e.sets) {
          if (!x.goodForm) continue;
          const score = x.weight ? 10_000 + estimatedMax(x.reps, x.weight) : x.reps;
          if (score <= (m.get(e.exerciseId)?.score ?? 0)) continue;
          const load = fmtLoad(x.weight, e.load, levelKg, units);
          m.set(e.exerciseId, { score, name: plain(e.name), text: `${x.reps} ${isHold(e) ? 's' : 'reps'}${load ? ` @ ${load}` : ''}` });
        }
    return m;
  };
  const a = best(then);
  const b = best(recent);
  const exercises = [...b]
    .filter(([id]) => a.has(id))
    .map(([id, n]) => ({ id, n, t: a.get(id)!, gain: n.score / a.get(id)!.score }))
    .sort((x, y) => y.gain - x.gain)
    .map(({ id, n, t }) => ({ exerciseId: id, name: n.name, then: t.text, now: n.text, better: n.score > t.score }));
  return {
    ready: true,
    empty: !then.length || !recent.length,
    perWeek: { then: per(then.length, weeks(edge - WINDOW * DAY, edge)), now: per(recent.length, WINDOW / 7) },
    exercises,
    improved: exercises.filter((x) => x.better).length,
  };
});

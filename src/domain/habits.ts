import type { AppData, Meal, Session, SessionExercise } from './types';
import { slotFor } from './foods';
import { isStretch } from './muscles';
import { fmtLoad } from './load';
import { addDays, dayKey, weekStart, weeksBefore } from './week';
import type { Suggestion } from './tidy';

/** suggestions already turned down */
export type Quiet = ReadonlySet<string>;
const NONE: Quiet = new Set();
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const listOf = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
export const dayList = (days: number[]) => listOf([...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAY_NAMES[x]));
const plain = (n: string) => n.replace(/ \(seconds\)$/, '');
const median = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const minutesIn = (t: number) => new Date(t).getHours() * 60 + new Date(t).getMinutes();

/** What you usually have around now: the same meal at least 3 times in the last month, and nothing logged for it yet today. */
export function usualMeal(d: Pick<AppData, 'meals'>, now = Date.now()): Meal | null {
  const slot = slotFor(now);
  const today = dayKey(now);
  if (d.meals.some((m) => m.day === today && m.slot === slot)) return null;
  const from = addDays(now, -30);
  const by = new Map<string, Meal[]>();
  for (const m of d.meals)
    if (m.slot === slot && m.at >= from && m.at <= now) {
      const k = m.text.trim().toLowerCase();
      by.set(k, [...(by.get(k) ?? []), m]);
    }
  let best: Meal[] = [];
  for (const l of by.values()) if (l.length >= 3 && (l.length > best.length || (l.length === best.length && l[l.length - 1].at > best[best.length - 1].at))) best = l;
  if (!best.length) return null;
  // only near the time you usually have it
  if (Math.abs(minutesIn(now) - median(best.map((m) => minutesIn(m.at)))) > 120) return null;
  return best.reduce((a, b) => (b.at > a.at ? b : a));
}

/** You've trained on other days than planned for 4 weeks. */
export function otherDays(d: AppData, now = Date.now()): Suggestion | null {
  const planned = d.settings.workoutDays;
  if (!planned.length) return null;
  const from = weeksBefore(now, 4);
  const to = weekStart(now);
  const seen = Array.from({ length: 7 }, () => new Set<number>());
  const done = d.sessions.filter((s) => s.finishedAt && s.finishedAt >= from && s.finishedAt < to);
  const weeks = new Set<number>();
  for (const s of done) {
    const w = weekStart(s.finishedAt!);
    weeks.add(w);
    seen[new Date(s.finishedAt!).getDay()].add(w);
  }
  if (weeks.size < 4) return null;
  const usual = [0, 1, 2, 3, 4, 5, 6].filter((x) => seen[x].size >= 3);
  if (usual.length < 2 || usual.join() === [...planned].sort().join()) return null;
  // one extra day is just an extra day: something planned has to be unused, and most workouts explained
  const unused = planned.some((x) => seen[x].size <= 1);
  const fit = done.filter((s) => usual.includes(new Date(s.finishedAt!).getDay())).length / done.length;
  if (!unused || fit < 0.7) return null;
  return {
    key: `days:${usual.join('')}`,
    title: 'Your days have shifted',
    text: `You’ve mostly trained on ${dayList(usual)} for the last 4 weeks. Make those your workout days?${usual.length !== planned.length ? ` Your weekly goal would be ${usual.length}.` : ''}`,
    yes: 'Update my days',
    does: { kind: 'days', days: usual },
    done: 'Workout days updated',
  };
}

const said = (s: number) => (s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);

/** You regularly rest much longer or shorter than the timer. */
export function realRest(d: AppData, quiet: Quiet = NONE): Suggestion | null {
  const recent = d.sessions.slice(-12);
  for (const r of d.routines)
    for (const e of r.exercises) {
      const timer = e.restSeconds ?? d.settings.restSeconds;
      if (!timer || isStretch(e.exerciseId)) continue;
      const rests: number[] = [];
      let times = 0;
      for (const s of recent) {
        if (s.routineId !== r.id) continue;
        const x = s.exercises.find((y) => y.exerciseId === e.exerciseId);
        const own = (x?.sets ?? []).slice(1).flatMap((set, i) => {
          const gap = (set.at - x!.sets[i].at) / 1000;
          // the set itself takes time too: a hold is its seconds, a rep about 3
          const rest = gap - (x!.kind === 'time' ? set.reps : set.reps * 3);
          return rest >= 5 && gap <= 600 ? [rest] : [];
        });
        if (own.length) times++;
        rests.push(...own);
      }
      if (times < 3 || rests.length < 6) continue;
      const real = Math.max(15, Math.round(median(rests) / 15) * 15);
      if (Math.abs(real - timer) < Math.max(30, timer * 0.35)) continue;
      const side = rests.filter((x) => (real > timer ? x > timer + 15 : x < timer - 15)).length;
      if (side / rests.length < 0.75) continue;
      if (quiet.has(`rest:${e.exerciseId}:${real}`)) continue;
      return {
        key: `rest:${e.exerciseId}:${real}`,
        title: 'A rest time that fits',
        text: `You usually rest about ${said(real)} after ${plain(e.name)} in ${r.name}, and the timer is set to ${said(timer)}. Use ${said(real)}?`,
        yes: `Use ${said(real)}`,
        does: { kind: 'rest', routineId: r.id, exerciseId: e.exerciseId, seconds: real },
        done: 'Rest time saved',
      };
    }
  return null;
}

/** You've changed the same thing the same way 3 times running. The coach looks after its own exercises. */
export function changedTargets(d: AppData, quiet: Quiet = NONE): Suggestion | null {
  for (const r of d.routines) {
    if (r.coach) continue;
    const last = d.sessions.filter((s) => s.routineId === r.id).slice(-3);
    if (last.length < 3) continue;
    for (const e of r.exercises) {
      if (e.path || isStretch(e.exerciseId)) continue;
      const l = last.map((s: Session) => s.exercises.find((x) => x.exerciseId === e.exerciseId)).filter((x): x is SessionExercise => !!x && x.sets.length > 0 && !x.eased);
      if (l.length < 3 || last.some((s) => s.readiness === 'tired')) continue;
      const sets = l[0].sets.length;
      if (sets !== e.sets && !quiet.has(`sets:${r.id}:${e.exerciseId}:${sets}`) && l.every((x) => x.sets.length === sets))
        return {
          key: `sets:${r.id}:${e.exerciseId}:${sets}`,
          title: 'Save what you really do?',
          text: `You’ve done ${sets} set${sets === 1 ? '' : 's'} of ${plain(e.name)} the last 3 times. ${r.name} says ${e.sets}.`,
          yes: `Make it ${sets}`,
          does: { kind: 'target', routineId: r.id, exerciseId: e.exerciseId, patch: { sets } },
          done: `${r.name} updated`,
        };
      const top = (x: SessionExercise) => x.sets[x.sets.length - 1].weight;
      const w = top(l[0]);
      if (w > 0 && w !== e.weight && !quiet.has(`weight:${r.id}:${e.exerciseId}:${w}`) && l.every((x) => top(x) === w))
        return {
          key: `weight:${r.id}:${e.exerciseId}:${w}`,
          title: 'Save what you really do?',
          text: `You’ve used ${fmtLoad(w, e.load, d.settings.levelKg, d.settings.units)} for ${plain(e.name)} the last 3 times. ${r.name} says ${fmtLoad(e.weight, e.load, d.settings.levelKg, d.settings.units) || 'no weight'}.`,
          yes: 'Save it',
          does: { kind: 'target', routineId: r.id, exerciseId: e.exerciseId, patch: { weight: w } },
          done: `${r.name} updated`,
        };
    }
  }
  return null;
}

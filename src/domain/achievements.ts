import { remember } from './remember';
import type { IconName } from './icons';
import type { AppData } from './types';
import { isRepPB } from './records';
import { fmtLoad } from './load';
import { pathById } from './paths';
import { weekKey } from './week';

export interface Achievement {
  id: string;
  at: number;
  icon: IconName;
  title: string;
  detail?: string;
}

const keyTime = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
};

/** Everything you've achieved, newest first. Worked out from your history, so undo keeps it right. */
export const achievements = remember(function achievements(d: AppData): Achievement[] {
  const { settings } = d;
  const out: Achievement[] = [];

  for (const g of d.goals)
    if (g.achievedAt)
      out.push({
        id: `goal:${g.id}`,
        at: g.achievedAt,
        icon: 'target',
        title: `Goal reached: ${g.name}`,
        detail: [`${g.reps} clean ${g.kind === 'time' ? 'seconds' : g.reps === 1 ? 'rep' : 'reps'}`, fmtLoad(g.weight, g.load, settings.levelKg, settings.units)].filter(Boolean).join(' @ '),
      });

  const finished = d.sessions.filter((s) => s.finishedAt).sort((a, b) => a.finishedAt! - b.finishedAt!);
  if (finished[0]) out.push({ id: 'first-workout', at: finished[0].finishedAt!, icon: 'shoe', title: 'First workout done' });
  for (const n of [10, 25, 50, 100]) if (finished[n - 1]) out.push({ id: `w${n}`, at: finished[n - 1].finishedAt!, icon: 'medal', title: `${n} workouts` });

  // Rep bests, in the order they happened.
  const hist = new Map<string, { reps: number; weight: number; goodForm: boolean; at: number }[]>();
  for (const s of finished)
    for (const e of s.exercises)
      for (const set of e.sets) {
        const h = hist.get(e.exerciseId) ?? [];
        if (isRepPB(h, set))
          out.push({
            id: `pb:${s.id}:${e.exerciseId}:${set.at}`,
            at: set.at,
            icon: 'bolt',
            title: `New best: ${e.name.replace(/ \(seconds\)$/, '')}`,
            detail: [`${set.reps} ${e.kind === 'time' ? 's' : 'reps'}`, fmtLoad(set.weight, e.load, settings.levelKg, settings.units)].filter(Boolean).join(' @ '),
          });
        h.push(set);
        hist.set(e.exerciseId, h);
      }

  for (const l of d.levelLog)
    if (l.to > l.from) out.push({ id: `lvl:${l.path}:${l.at}`, at: l.at, icon: 'levelup', title: `Level up: ${pathById(l.path).goal}` });

  // Steps
  const stepDays = Object.keys(d.daily)
    .filter((k) => (d.daily[k].steps ?? 0) > 0)
    .sort();
  const hit = stepDays.filter((k) => (d.daily[k].steps ?? 0) >= settings.stepGoal);
  if (hit[0]) out.push({ id: 'steps-first', at: keyTime(hit[0]), icon: 'shoe', title: `First ${settings.stepGoal.toLocaleString()}-step day` });
  const tenK = stepDays.find((k) => (d.daily[k].steps ?? 0) >= 10_000);
  if (tenK) out.push({ id: 'steps-10k', at: keyTime(tenK), icon: 'shoe', title: 'A 10,000-step day' });
  let run = 0;
  let prev = 0;
  for (const k of hit) {
    const t = keyTime(k);
    run = prev && Math.round((t - prev) / 86_400_000) === 1 ? run + 1 : 1;
    prev = t;
    if (run === 7) {
      out.push({ id: 'steps-7', at: t, icon: 'flame', title: `7 days in a row at ${settings.stepGoal.toLocaleString()} steps` });
      break;
    }
  }

  // Mornings
  const mornings = Object.keys(d.daily)
    .filter((k) => d.daily[k].morningAt)
    .sort();
  if (mornings[0]) out.push({ id: 'morning-first', at: d.daily[mornings[0]].morningAt!, icon: 'sunrise', title: 'First morning routine' });
  for (const n of [10, 25, 50, 100]) if (mornings[n - 1]) out.push({ id: `morning-${n}`, at: d.daily[mornings[n - 1]].morningAt!, icon: 'sun', title: `${n} morning routines` });
  const perWeek = new Map<string, string[]>();
  for (const k of mornings) perWeek.set(weekKey(keyTime(k)), [...(perWeek.get(weekKey(keyTime(k))) ?? []), k]);
  for (const [, ks] of [...perWeek].sort())
    if (ks.length >= 5) {
      out.push({ id: 'morning-week', at: d.daily[ks[4]].morningAt!, icon: 'sun', title: '5 mornings in one week' });
      break;
    }

  return out.sort((a, b) => b.at - a.at);
});

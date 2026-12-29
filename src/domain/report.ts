import type { AppData, Session } from './types';
import { aimHit, isHold } from './aim';
import { trainingTime } from './body';
import { eatingWeek, IDEAS, type Eating } from './eating';
import { isStretch } from './muscles';
import { fmtLoad } from './load';
import { isRepPB } from './records';
import { findGaps, plain } from './review';
import { stuckOnes } from './stuck';
import { daysOfWeek, goalForWeek, weekKey, weekStart } from './week';
import { inWeek, nextWeek } from './weekly';

export interface Report {
  key: string;
  start: number;
  workouts: number;
  goal: number;
  sets: number;
  minutes: number;
  targets: { hit: number; of: number };
  bests: string[];
  sessions: Session[];
  steps: { days: number; goalDays: number; average: number } | null;
  mornings: number | null;
  eating: Eating | null;
  win: string;
  focus: string;
}

export function weekReport(d: AppData, at: number, now = Date.now()): Report {
  const start = weekStart(at);
  const end = Math.min(now, nextWeek(start) - 1);
  const keys = daysOfWeek(start);
  const { units, levelKg, stepGoal } = d.settings;
  const sessions = inWeek(d.sessions, start);
  const before = d.sessions.filter((s) => (s.finishedAt ?? 0) < start);
  const goal = weekStart(now) === start ? d.settings.weeklyGoal : goalForWeek(sessions, d.settings.weeklyGoal);

  // each exercise's best set this week that beat everything before the week
  const bests: string[] = [];
  for (const id of new Set(sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)))) {
    if (isStretch(id)) continue;
    const past = before.flatMap((s) => s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets));
    const mine = sessions.flatMap((s) => s.exercises.filter((e) => e.exerciseId === id));
    const top = mine
      .flatMap((e) => e.sets.map((s) => ({ s, e })))
      .filter((x) => isRepPB(past, x.s))
      .sort((a, b) => b.s.weight - a.s.weight || b.s.reps - a.s.reps)[0];
    if (top) bests.push(`${plain(top.e.name)}: ${top.s.reps} ${isHold(top.e) ? 's' : 'reps'}${top.s.weight ? ` @ ${fmtLoad(top.s.weight, top.e.load, levelKg, units)}` : ''}`);
  }
  const hits = sessions.flatMap((s) => s.exercises.map(aimHit)).filter((x): x is boolean => x !== null);
  const targets = { hit: hits.filter(Boolean).length, of: hits.length };

  const stepDays = keys.map((k) => d.daily[k]?.steps ?? 0).filter((n) => n > 0);
  const steps = stepDays.length ? { days: stepDays.length, goalDays: stepDays.filter((n) => n >= stepGoal).length, average: Math.round(stepDays.reduce((a, b) => a + b, 0) / stepDays.length) } : null;
  const mornings = d.morning.length ? keys.filter((k) => d.daily[k]?.morningAt).length : null;
  const food = eatingWeek(d, start, now);
  const eating = food.meals || food.water ? food : null;

  const win = bests.length
    ? `New best on ${bests[0]}`
    : sessions.length && sessions.length >= goal
      ? `Weekly goal reached: ${sessions.length} workout${sessions.length === 1 ? '' : 's'}`
      : targets.hit
        ? `${targets.hit} target${targets.hit === 1 ? '' : 's'} hit`
        : steps && steps.goalDays >= 3
          ? `Step goal reached on ${steps.goalDays} days`
          : mornings && mornings >= 3
            ? `${mornings} morning routines done`
            : eating && eating.good.length
              ? eating.good[0]
              : sessions.length
                ? 'You made time to train'
                : 'You kept track, and that’s a start';

  const stuck = sessions.length ? stuckOnes(d, now)[0] : undefined;
  const gap = sessions.length ? findGaps(d, d.sessions, end, 1)[0] : undefined;
  const focus =
    sessions.length < goal
      ? `Fit in ${goal} workout${goal === 1 ? '' : 's'}. A short one counts too.`
      : stuck
        ? `Get ${stuck.name} moving again: try one of the ideas on your Progress page.`
        : gap?.suggestion
          ? `Give your ${gap.name.toLowerCase()} some work: try ${plain(gap.suggestion.name)}.`
          : eating?.tryThis && eating.tryThis !== IDEAS.steady
            ? eating.tryThis
            : 'Keep going just like this.';

  return {
    key: weekKey(start),
    start,
    workouts: sessions.length,
    goal,
    sets: sessions.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets.length, 0), 0),
    minutes: Math.round(sessions.reduce((n, s) => n + trainingTime(s).minutes, 0)),
    targets,
    bests,
    sessions,
    steps,
    mornings,
    eating,
    win,
    focus,
  };
}


import type { CoachAction } from '../src/domain/claude/actions';

/**
 * How Claude describes a change. Claude's pages refuse a tool whose inputs nest deeper than 8, so this stays flat:
 * lists are written as text, and a routine's exercises and the morning's moves are changes of their own.
 */
export const text = (description: string) => ({ type: 'string', description });
const number = (description: string) => ({ type: 'number', description });
const CHANGE = {
  type: 'object',
  properties: {
    do: text(
      'One of these. new_routine: name, restDay; then one add_exercise for each of its exercises, with routine = the new name. rename_routine: routine, name. remove_routine: routine. add_exercise / set_exercise: routine, exercise + what to set. remove_exercise: routine, exercise. swap_exercise: routine, exercise, to. order_exercises: routine, order. workout_days: days. one_day: day, workout. today: routine (today’s workout). goal: exercise, reps, weight. remove_goal: exercise. settings: steps, water, weekly, rest. morning: name, seconds; one for each move, together they replace the whole morning routine.',
    ),
    routine: text('Routine id from [brackets], or its exact name'),
    exercise: text('Exercise id from [brackets]'),
    to: text('Exercise id to swap in'),
    name: text('New name, or the name of a morning move'),
    restDay: { type: 'boolean', description: 'For rest days: gentle stretches only' },
    order: text('Exercise ids in their new order, separated by commas'),
    sets: number('Sets'),
    reps: number('Reps, or seconds for a hold; bottom of a range'),
    repsMax: number('Top of a rep range'),
    weight: number('In their units; the level on machines and cables; 0 = bodyweight'),
    rest: number('Seconds of rest'),
    days: text('Weekdays separated by commas, 0 = Sunday to 6 = Saturday, such as 1,3,5'),
    day: text('YYYY-MM-DD, within 4 weeks'),
    workout: { type: 'boolean', description: 'true = workout day, false = rest day' },
    steps: number('Daily steps'),
    water: number('Glasses a day, 0 = off'),
    weekly: number('Workouts a week'),
    seconds: number('Seconds of a morning move'),
  },
  required: ['do'],
};

export const CHANGES = { type: 'object', properties: { changes: { type: 'array', items: CHANGE } }, required: ['changes'] };

const listed = (v: unknown): unknown => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : v);
const same = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/** What Claude sent, as Steady's own changes. Each one is checked properly when it's applied. */
export function asActions(changes: unknown): CoachAction[] {
  const out: Record<string, unknown>[] = [];
  for (const a of Array.isArray(changes) ? changes : []) {
    if (!a || typeof a !== 'object' || typeof a.do !== 'string') continue;
    const { order, ...rest } = a as Record<string, unknown>;
    if (a.do === 'add_exercise') {
      const made = out.find((x) => x.do === 'new_routine' && same(x.name, a.routine));
      if (made) {
        const { do: _, routine: __, ...item } = rest;
        made.exercises = [...(made.exercises as unknown[]), item];
        continue;
      }
    }
    if (a.do === 'morning' && !Array.isArray(a.moves)) {
      const move = { name: a.name, seconds: a.seconds };
      const before = out.find((x) => x.do === 'morning');
      if (before) before.moves = [...(before.moves as unknown[]), move];
      else out.push({ do: 'morning', moves: [move] });
      continue;
    }
    if (a.do === 'new_routine') out.push({ ...rest, exercises: Array.isArray(a.exercises) ? a.exercises : [] });
    else if (a.do === 'order_exercises') out.push({ ...rest, exercises: listed(order ?? a.exercises) });
    else if (a.do === 'workout_days') out.push({ ...rest, days: Array.isArray(a.days) ? a.days : (listed(String(a.days ?? '')) as string[]).map(Number) });
    else out.push(rest);
  }
  return out as unknown as CoachAction[];
}

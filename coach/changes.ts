import type { CoachAction } from '../src/domain/claude/actions';

/** How Claude describes a change. Every field has a plain type, so no Claude model has to guess. */
export const text = (description: string) => ({ type: 'string', description });
const number = (description: string) => ({ type: 'number', description });
const CHANGE = {
  type: 'object',
  properties: {
    do: {
      type: 'string',
      enum: ['new_routine', 'rename_routine', 'remove_routine', 'add_exercise', 'remove_exercise', 'swap_exercise', 'set_exercise', 'order_exercises', 'workout_days', 'one_day', 'today', 'goal', 'remove_goal', 'settings', 'morning'],
      description:
        'new_routine: name, exercises (objects), restDay. rename_routine: routine, name. remove_routine: routine. add_exercise / set_exercise: routine, exercise + what to set. remove_exercise: routine, exercise. swap_exercise: routine, exercise, to. order_exercises: routine, order. workout_days: days. one_day: day, workout. today: routine (today’s workout). goal: exercise, reps, weight. remove_goal: exercise. settings: steps, water, weekly, rest. morning: moves (replaces the morning routine).',
    },
    routine: text('Routine id from [brackets], or its exact name'),
    exercise: text('Exercise id from [brackets]'),
    to: text('Exercise id to swap in'),
    name: text('New name'),
    restDay: { type: 'boolean', description: 'For rest days: gentle stretches only' },
    exercises: {
      type: 'array',
      description: 'The exercises of a new routine, in order',
      items: {
        type: 'object',
        properties: { exercise: text('Exercise id'), sets: number('Sets'), reps: number('Reps or seconds'), repsMax: number('Top of a range'), weight: number('Weight or level'), rest: number('Seconds') },
        required: ['exercise'],
      },
    },
    order: { type: 'array', items: { type: 'string' }, description: 'Exercise ids in their new order' },
    sets: number('Sets'),
    reps: number('Reps, or seconds for a hold; bottom of a range'),
    repsMax: number('Top of a rep range'),
    weight: number('In their units; the level on machines and cables; 0 = bodyweight'),
    rest: number('Seconds of rest'),
    days: { type: 'array', items: { type: 'number' }, description: 'Weekdays, 0 = Sunday to 6 = Saturday' },
    day: text('YYYY-MM-DD, within 4 weeks'),
    workout: { type: 'boolean', description: 'true = workout day, false = rest day' },
    steps: number('Daily steps'),
    water: number('Glasses a day, 0 = off'),
    weekly: number('Workouts a week'),
    moves: { type: 'array', items: { type: 'object', properties: { name: text('Move'), seconds: number('Seconds') } } },
  },
  required: ['do'],
};

export const CHANGES = { type: 'object', properties: { changes: { type: 'array', items: CHANGE } }, required: ['changes'] };

/** What Claude sent, as Steady's own changes. Each one is checked properly when it's applied. */
export function asActions(changes: unknown): CoachAction[] {
  return (Array.isArray(changes) ? changes : [])
    .filter((a) => !!a && typeof a === 'object' && typeof a.do === 'string')
    .map(({ order, ...a }) => (a.do === 'order_exercises' ? { ...a, exercises: order ?? a.exercises } : a) as CoachAction);
}

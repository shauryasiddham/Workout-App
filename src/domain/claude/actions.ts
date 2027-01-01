import type { AppData, ExerciseDef, Goal, Routine, RoutineExercise } from '../types';
import { LIBRARY } from '../library';
import { dayList, listOf } from '../habits';
import { dateText } from '../dates';
import { fmtLoad, fmtReps, fromLevel } from '../load';
import { MORNING_SUGGESTIONS, morningMinutes } from '../morning';
import { addDays, dayKey } from '../week';
import { markGoals, newEntry, uid, withDays, withSettings } from '../../store/store';

/**
 * Everything the Claude coach may change. Steady checks each one again against your data as it
 * is when you tap Apply. There is no way from here to your workout history or your backups.
 */
export interface Item {
  exercise: string;
  sets?: number;
  /** seconds for a hold */
  reps?: number;
  repsMax?: number;
  /** in your units, or the level on a machine; 0 = bodyweight */
  weight?: number;
  /** seconds after each set */
  rest?: number;
}
export type CoachAction =
  | { do: 'new_routine'; name: string; restDay?: boolean; exercises: Item[] }
  | { do: 'rename_routine'; routine: string; name: string }
  | { do: 'remove_routine'; routine: string }
  | ({ do: 'add_exercise'; routine: string } & Item)
  | { do: 'remove_exercise'; routine: string; exercise: string }
  | { do: 'swap_exercise'; routine: string; exercise: string; to: string }
  | ({ do: 'set_exercise'; routine: string } & Item)
  | { do: 'order_exercises'; routine: string; exercises: string[] }
  | { do: 'workout_days'; days: number[] }
  | { do: 'one_day'; day: string; workout: boolean }
  | { do: 'today'; routine: string }
  | { do: 'goal'; exercise: string; reps: number; weight?: number }
  | { do: 'remove_goal'; exercise: string }
  | { do: 'settings'; steps?: number; water?: number; weekly?: number; rest?: number }
  | { do: 'morning'; moves: { name: string; seconds: number }[] };

export const MAX_ACTIONS = 40;

export interface Line {
  text: string;
  /** why it can't be done; absent when it can */
  no?: string;
}
export interface Outcome {
  data: AppData;
  lines: Line[];
  /** something is removed or replaced: keep a restore point first */
  guard: boolean;
  ok: number;
}

class No extends Error {}
const no = (m: string): never => {
  throw new No(m);
};
const str = (v: unknown, what: string, max = 60) => {
  const s = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  return s && s.length <= max ? s : no(`The ${what} is missing or too long.`);
};
const num = (v: unknown, lo: number, hi: number, what: string, whole = true): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) return no(`${what} has to be between ${lo} and ${hi}.`);
  return whole ? Math.round(v) : Math.round(v * 100) / 100;
};
const list = (v: unknown, hi: number, what: string): unknown[] => (Array.isArray(v) && v.length && v.length <= hi ? v : no(`The list of ${what} is empty or too long.`));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const routineOf = (d: AppData, v: unknown): Routine => {
  const s = str(v, 'routine');
  return d.routines.find((r) => r.id === s) ?? d.routines.find((r) => same(r.name, s)) ?? no(`There’s no routine called “${s}”.`);
};
export const exerciseOf = (d: AppData, v: unknown): ExerciseDef => {
  const s = str(v, 'exercise', 80);
  const all = [...d.customExercises, ...LIBRARY];
  return all.find((e) => e.id === s) ?? all.find((e) => same(e.name, s)) ?? no(`Steady doesn’t have an exercise called “${s}”.`);
};
/** An exercise that's in a routine, also when it's no longer in the library. */
const entryOf = (r: Routine, v: unknown): RoutineExercise => {
  const s = str(v, 'exercise', 80);
  return r.exercises.find((e) => e.exerciseId === s) ?? r.exercises.find((e) => same(e.name, s)) ?? no(`${r.name} doesn’t have “${s}” in it.`);
};
const plain = (n: string) => n.replace(/ \(seconds\)$/, '');
const edit = (d: AppData, id: string, fn: (e: RoutineExercise[]) => RoutineExercise[]): AppData => ({ ...d, routines: d.routines.map((r) => (r.id === id ? { ...r, exercises: fn(r.exercises) } : r)) });

function withItem(e: RoutineExercise, i: Partial<Item>, d: AppData): RoutineExercise {
  const out = { ...e };
  const hold = e.kind === 'time';
  if (i.sets != null) out.sets = num(i.sets, 1, 20, 'Sets');
  if (i.reps != null) {
    out.reps = num(i.reps, 1, hold ? 3600 : 200, hold ? 'Seconds' : 'Reps');
    out.repsMax = undefined;
  }
  if (i.repsMax != null) out.repsMax = num(i.repsMax, 1, hold ? 3600 : 200, 'Reps');
  if (out.repsMax != null && out.repsMax <= out.reps) out.repsMax = undefined;
  if (i.weight != null) {
    const w = num(i.weight, 0, 1000, 'Weight', false);
    out.weight = e.load === 'level' ? fromLevel(w, d.settings.levelKg) : w;
  }
  if (i.rest != null) out.restSeconds = num(i.rest, 0, 600, 'Rest (seconds)');
  return out;
}
const planText = (e: RoutineExercise, d: AppData) => {
  const load = fmtLoad(e.weight, e.load, d.settings.levelKg, d.settings.units);
  return `${e.sets} × ${fmtReps(e.reps, e.repsMax)}${e.kind === 'time' ? ' s' : ''}${load ? ` at ${load}` : ''}`;
};
const restText = (s: number) => (s ? `${s} s rest` : 'no rest timer');
const made = (d: AppData, v: unknown): RoutineExercise => {
  const i = (v && typeof v === 'object' ? v : {}) as Item;
  return withItem({ ...newEntry(exerciseOf(d, i.exercise), d.sessions), id: uid() }, i, d);
};

interface Step {
  d: AppData;
  text: string;
  guard?: boolean;
}

function step(d: AppData, a: CoachAction, now: number): Step {
  switch (a.do) {
    case 'new_routine': {
      const name = str(a.name, 'name', 40);
      if (d.routines.some((x) => same(x.name, name))) no(`You already have a routine called “${name}”.`);
      const exercises = list(a.exercises, 20, 'exercises').map((x) => made(d, x));
      const r: Routine = { id: uid(), name, exercises, createdAt: now, ...(a.restDay === true ? { rest: true } : {}) };
      return { d: { ...d, routines: [...d.routines, r] }, text: `New ${r.rest ? 'rest-day routine' : 'routine'} “${name}”: ${exercises.map((e) => `${plain(e.name)} ${planText(e, d)}`).join(', ')}` };
    }
    case 'rename_routine': {
      const r = routineOf(d, a.routine);
      const name = str(a.name, 'name', 40);
      if (d.routines.some((x) => x.id !== r.id && same(x.name, name))) no(`You already have a routine called “${name}”.`);
      return { d: { ...d, routines: d.routines.map((x) => (x.id === r.id ? { ...x, name } : x)) }, text: `Rename “${r.name}” to “${name}”` };
    }
    case 'remove_routine': {
      const r = routineOf(d, a.routine);
      return { d: { ...d, routines: d.routines.filter((x) => x.id !== r.id) }, text: `Remove the routine “${r.name}”. Its past workouts stay`, guard: true };
    }
    case 'add_exercise': {
      const r = routineOf(d, a.routine);
      const e = made(d, a);
      if (r.exercises.some((x) => x.exerciseId === e.exerciseId)) no(`${plain(e.name)} is already in ${r.name}.`);
      if (r.exercises.length >= 30) no(`${r.name} is full.`);
      return { d: edit(d, r.id, (l) => [...l, e]), text: `${r.name}: add ${plain(e.name)}, ${planText(e, d)}` };
    }
    case 'remove_exercise': {
      const r = routineOf(d, a.routine);
      const e = entryOf(r, a.exercise);
      if (r.exercises.length < 2) no(`${plain(e.name)} is the only exercise in ${r.name}.`);
      return { d: edit(d, r.id, (l) => l.filter((x) => x.id !== e.id)), text: `${r.name}: take out ${plain(e.name)}` };
    }
    case 'swap_exercise': {
      const r = routineOf(d, a.routine);
      const e = entryOf(r, a.exercise);
      const to = exerciseOf(d, a.to);
      if (r.exercises.some((x) => x.exerciseId === to.id)) no(`${plain(to.name)} is already in ${r.name}.`);
      const fresh = newEntry(to, d.sessions, e);
      return { d: edit(d, r.id, (l) => l.map((x) => (x.id === e.id ? fresh : x))), text: `${r.name}: ${plain(e.name)} becomes ${plain(to.name)}, ${planText(fresh, d)}` };
    }
    case 'set_exercise': {
      const r = routineOf(d, a.routine);
      const e = entryOf(r, a.exercise);
      const next = withItem(e, a, d);
      const was = planText(e, d);
      const is = planText(next, d);
      const rest = next.restSeconds !== e.restSeconds && next.restSeconds != null ? restText(next.restSeconds) : '';
      if (was === is && !rest) no(`${plain(e.name)} is already like that.`);
      return { d: edit(d, r.id, (l) => l.map((x) => (x.id === e.id ? next : x))), text: `${r.name}: ${plain(e.name)} ${[was === is ? '' : `from ${was} to ${is}`, rest].filter(Boolean).join(', ')}` };
    }
    case 'order_exercises': {
      const r = routineOf(d, a.routine);
      const first = [...new Set(list(a.exercises, 30, 'exercises').map((x) => entryOf(r, x)))];
      // anything not named keeps its place after the rest
      const next = [...first, ...r.exercises.filter((e) => !first.includes(e))];
      if (next.every((e, i) => e === r.exercises[i])) no(`${r.name} is already in that order.`);
      return { d: edit(d, r.id, () => next), text: `${r.name}: new order, ${next.map((e) => plain(e.name)).join(', ')}` };
    }
    case 'workout_days': {
      const days = [...new Set(list(a.days, 7, 'days').map((x) => num(x, 0, 6, 'A weekday')))];
      const next = withDays(d, days);
      return { d: next, text: `Workout days: ${dayList(days)}. Weekly goal: ${next.settings.weeklyGoal}` };
    }
    case 'one_day': {
      const key = str(a.day, 'day', 10);
      const t = Array.from({ length: 29 }, (_, i) => addDays(now, i)).find((x) => dayKey(x) === key) ?? no('That day isn’t within the next four weeks.');
      if (typeof a.workout !== 'boolean') no('It isn’t clear whether that’s a workout day.');
      return { d: { ...d, moved: { ...d.moved, [key]: a.workout ? 'on' : 'off' } }, text: `${dateText(t, { weekday: 'long', day: 'numeric', month: 'long' })}: ${a.workout ? 'workout day' : 'rest day'}, just this once` };
    }
    case 'today': {
      const r = routineOf(d, a.routine);
      if (r.rest || !r.exercises.length) no(`${r.name} can’t be today’s workout.`);
      return { d: { ...d, picked: { day: dayKey(now), routineId: r.id } }, text: `Today’s workout: ${r.name}` };
    }
    case 'goal': {
      const e = exerciseOf(d, a.exercise);
      const load = e.equipment === 'machine' || e.equipment === 'cable' ? ('level' as const) : ('kg' as const);
      const reps = num(a.reps, 1, e.kind === 'time' ? 3600 : 500, e.kind === 'time' ? 'Seconds' : 'Reps');
      const w = num(a.weight ?? 0, 0, 1000, 'Weight', false);
      const old = d.goals.find((g) => g.exerciseId === e.id && !g.achievedAt);
      const weight = (old?.load ?? load) === 'level' ? fromLevel(w, d.settings.levelKg) : w;
      if (old && old.reps === reps && old.weight === weight) no(`That’s already your goal for ${plain(e.name)}.`);
      const g: Goal = old ? { ...old, reps, weight } : { id: uid(), exerciseId: e.id, name: e.name, reps, weight, load, kind: e.kind, createdAt: now };
      const goals = old ? d.goals.map((x) => (x.id === old.id ? g : x)) : [...d.goals, g];
      const at = fmtLoad(weight, g.load, d.settings.levelKg, d.settings.units);
      return { d: markGoals({ ...d, goals }, now).data, text: `${old ? 'Change your' : 'New'} goal: ${plain(e.name)}, ${reps}${e.kind === 'time' ? ' seconds' : reps === 1 ? ' rep' : ' reps'}${at ? ` at ${at}` : ''}` };
    }
    case 'remove_goal': {
      const s = str(a.exercise, 'exercise', 80);
      const g = d.goals.find((x) => !x.achievedAt && (x.exerciseId === s || same(x.name, s))) ?? no(`You don’t have an open goal for “${s}”.`);
      return { d: { ...d, goals: d.goals.filter((x) => x.id !== g.id) }, text: `Remove your ${plain(g.name)} goal`, guard: true };
    }
    case 'settings': {
      const p: Partial<AppData['settings']> = {};
      const said: string[] = [];
      if (a.steps != null) said.push(`step goal ${(p.stepGoal = num(a.steps, 500, 60000, 'The step goal')).toLocaleString('en')}`);
      if (a.water != null) said.push((p.waterGoal = num(a.water, 0, 20, 'Glasses of water')) ? `${p.waterGoal} glasses of water a day` : 'water counting off');
      if (a.weekly != null) {
        p.weeklyGoal = num(a.weekly, 1, 7, 'Workouts a week');
        const days = d.settings.workoutDays;
        if (days.length && days.length !== p.weeklyGoal) no(`Your weekly goal follows your workout days (${dayList(days)}). Change the days instead.`);
        said.push(`${p.weeklyGoal} workout${p.weeklyGoal === 1 ? '' : 's'} a week`);
      }
      if (a.rest != null) said.push(`${restText((p.restSeconds = num(a.rest, 0, 600, 'Rest (seconds)')))} between sets`);
      if (!said.length) no('There’s nothing to change in it.');
      return { d: withSettings(d, p), text: `Set ${listOf(said)}` };
    }
    case 'morning': {
      const moves = list(a.moves, 20, 'moves').map((x) => {
        const m = (x ?? {}) as { name?: unknown; seconds?: unknown };
        const name = str(m.name, 'move', 40);
        return { id: uid(), name, seconds: num(m.seconds, 5, 600, 'Seconds'), tips: MORNING_SUGGESTIONS.find((s) => same(s.name, name))?.tips ?? [] };
      });
      const mins = morningMinutes(moves);
      return { d: { ...d, morning: moves }, text: `${d.morning.length ? 'Replace your' : 'New'} morning routine, about ${mins} minute${mins === 1 ? '' : 's'}: ${moves.map((m) => m.name).join(', ')}`, guard: d.morning.length > 0 };
    }
    default:
      return no('Steady doesn’t know this kind of change. Updating Steady may help.');
  }
}

/** Try the changes in order. What can't be done is skipped and says why. */
export function applyActions(d: AppData, actions: readonly CoachAction[], now = Date.now()): Outcome {
  let data = d;
  let guard = false;
  let ok = 0;
  const lines = actions.slice(0, MAX_ACTIONS).map((a): Line => {
    try {
      const s = step(data, a, now);
      data = s.d;
      guard ||= !!s.guard;
      ok++;
      return { text: s.text };
    } catch (e) {
      if (!(e instanceof No)) console.warn('Change skipped', e);
      return { text: NAMES[a?.do] ?? 'A change', no: e instanceof No ? e.message : 'It couldn’t be read.' };
    }
  });
  return { data, lines, guard, ok };
}

const NAMES: Record<string, string> = {
  new_routine: 'New routine', rename_routine: 'Rename a routine', remove_routine: 'Remove a routine', add_exercise: 'Add an exercise', remove_exercise: 'Take out an exercise',
  swap_exercise: 'Swap an exercise', set_exercise: 'Change an exercise', order_exercises: 'New order', workout_days: 'Workout days', one_day: 'Change one day', today: 'Today’s workout',
  goal: 'Goal', remove_goal: 'Remove a goal', settings: 'Daily goals', morning: 'Morning routine',
};

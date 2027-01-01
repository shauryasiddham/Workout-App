import type { Copy } from '../src/domain/claude/pack';
import { applyActions, type CoachAction } from '../src/domain/claude/actions';
import { brief, daysBetween, exerciseHistory, findExercises, RULES } from '../src/domain/claude/brief';

export type ModelName = 'sonnet' | 'haiku';
const MODELS: Record<ModelName, string> = { sonnet: __SONNET__, haiku: __HAIKU__ };

export interface Proposal {
  id: string;
  actions: CoachAction[];
  lines: string[];
  link: string | null;
  sentAt?: number;
}
export interface Msg {
  who: 'me' | 'coach';
  text: string;
  note?: string;
  proposal?: Proposal;
}

const text = (description: string) => ({ type: 'string', description });
const number = (description: string) => ({ type: 'number', description });
const CHANGE = {
  type: 'object',
  properties: {
    do: {
      type: 'string',
      enum: ['new_routine', 'rename_routine', 'remove_routine', 'add_exercise', 'remove_exercise', 'swap_exercise', 'set_exercise', 'order_exercises', 'workout_days', 'one_day', 'today', 'goal', 'remove_goal', 'settings', 'morning'],
      description:
        'new_routine: name, exercises (objects), restDay. rename_routine: routine, name. remove_routine: routine. add_exercise / set_exercise: routine, exercise + what to set. remove_exercise: routine, exercise. swap_exercise: routine, exercise, to. order_exercises: routine, exercises (ids in order). workout_days: days. one_day: day, workout. today: routine (today’s workout). goal: exercise, reps, weight. remove_goal: exercise. settings: steps, water, weekly, rest. morning: moves (replaces the morning routine).',
    },
    routine: text('Routine id from [brackets], or its exact name'),
    exercise: text('Exercise id from [brackets]'),
    to: text('Exercise id to swap in'),
    name: text('New name'),
    restDay: { type: 'boolean', description: 'For rest days: gentle stretches only' },
    exercises: { type: 'array', items: {}, description: 'new_routine: [{exercise, sets, reps, repsMax, weight, rest}]. order_exercises: [id, id]' },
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

/** Your data with the changes you've already sent, so Claude doesn't suggest them twice. */
const withSent = (c: Copy, chat: Msg[]) => {
  const sent = chat.flatMap((m) => (m.proposal?.sentAt && m.proposal.sentAt > c.at ? [m.proposal] : []));
  return { data: sent.reduce((d, p) => applyActions(d, p.actions).data, c.data), sent };
};

export async function askClaude(sample: Sample, copy: Copy, chat: Msg[], o: { model: ModelName; signal: AbortSignal; onText(t: string): void; onLook(): void }) {
  const { data, sent } = withSent(copy, chat);
  const canLook = !!(await sample.limits().catch(() => null))?.tools;
  let proposal: Pick<Proposal, 'actions' | 'lines'> | undefined;
  const look = (fn: (i: Record<string, unknown>) => string) => (i: Record<string, unknown>) => {
    o.onLook();
    return fn(i);
  };
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  const tools: SampleTool[] = [
    { name: 'exercise_history', description: 'Every time they did one exercise: dates, sets, weights and how it felt, plus their best. Use it for progress questions about an exercise.', inputSchema: { type: 'object', properties: { exercise: text('Id or name') }, required: ['exercise'] }, execute: look((i) => exerciseHistory(data, s(i.exercise))) },
    { name: 'days', description: 'Everything logged between two dates (31 days at most): workouts, steps, water, morning routine, meals and weight.', inputSchema: { type: 'object', properties: { from: text('YYYY-MM-DD'), to: text('YYYY-MM-DD') }, required: ['from', 'to'] }, execute: look((i) => daysBetween(data, s(i.from), s(i.to))) },
    { name: 'find_exercises', description: 'Exercises Steady has, with their ids. Use it before suggesting one that isn’t in their routines. Filter by words in the name, a muscle, or both.', inputSchema: { type: 'object', properties: { words: text('Words in the name'), muscle: text('quads, hams, glutes, calves, chest, upback, lats, fdelt, sdelt, rdelt, biceps, triceps, forearms, abs, obliques or lowback'), anyEquipment: { type: 'boolean', description: 'true = also what they have no equipment for' } } }, execute: look((i) => findExercises(data, s(i.words), s(i.muscle), i.anyEquipment !== true)) },
    {
      name: 'suggest_changes',
      description: 'Put changes to Steady under your answer for them to approve. Give all the changes in one call; they are tried in order on a copy. Calling it again replaces the earlier list. Returns what each change will say, and why any was skipped.',
      inputSchema: { type: 'object', properties: { changes: { type: 'array', items: CHANGE } }, required: ['changes'] },
      execute: (i) => {
        const asked = (Array.isArray(i.changes) ? i.changes : []).filter((a): a is CoachAction => !!a && typeof a === 'object' && typeof (a as CoachAction).do === 'string');
        if (!asked.length || asked.length > 40) throw new Error('Give 1 to 40 changes.');
        // a routine that only exists in changes already sent gets its real id in Steady, so go by its name
        const actions = asked.map((a) => {
          const r = 'routine' in a ? data.routines.find((x) => x.id === a.routine) : undefined;
          return r && !copy.data.routines.some((x) => x.id === r.id) ? ({ ...a, routine: r.name } as CoachAction) : a;
        });
        const out = applyActions(data, actions);
        if (!out.ok) throw new Error(`Nothing could be changed: ${out.lines.map((l) => l.no).join(' ')}`);
        proposal = { actions: actions.filter((_, n) => !out.lines[n].no), lines: out.lines.filter((l) => !l.no).map((l) => l.text) };
        return out.lines.map((l) => (l.no ? `SKIPPED (${l.text}): ${l.no}` : `Ready: ${l.text}`)).join('\n');
      },
    },
  ];
  const turns = chat.slice(-16).map((m) => ({
    role: m.who === 'me' ? ('user' as const) : ('assistant' as const),
    content: m.proposal ? `${m.text}\n\n[You put these changes below this answer${m.proposal.sentAt ? '; they tapped Send to Steady' : '; not sent yet'}: ${m.proposal.lines.join(' | ')}]` : m.text,
  }));
  const first = [RULES, canLook ? '' : 'In this view you have no lookups and can’t suggest changes: say so if asked for one.', brief(data, copy.at), sent.length ? 'The changes they have sent to Steady since that copy are already counted in.' : ''].filter(Boolean).join('\n\n');
  const model = MODELS[o.model];
  const r = await sample([{ role: 'user', content: first }, ...turns], { model, effort: 'medium', cache: false, signal: o.signal, onText: (u) => o.onText(u.text), ...(canLook ? { tools } : {}) });
  return { text: r.text, truncated: r.truncated, other: r.modelApplied !== model, proposal };
}

export function problem(e: unknown): string {
  const { code, reason } = (e ?? {}) as { code?: string; reason?: string };
  if (code === 'rate_limited') return reason === 'usage_limit' ? 'You’ve reached your Claude limit for now. It comes back by itself; Claude’s settings show when.' : 'That was a lot of questions at once. Wait a minute, then ask again.';
  if (code === 'not_granted') return 'Claude needs your permission to answer here. Reload this page and allow it when asked.';
  if (code === 'sampling_disabled' || code === 'capability_disabled' || code === 'not_declared') return 'Claude isn’t available on this page right now.';
  if (code === 'session_expired') return 'You’ve been signed out of Claude. Sign in again, then ask once more.';
  if (code === 'refused') return 'Claude couldn’t answer that one. Try asking it another way.';
  if (code === 'prompt_too_large') return 'That was too much to read at once. Start a new chat and ask again.';
  return 'The answer got interrupted. Check your connection and ask again.';
}

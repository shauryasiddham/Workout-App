import type { Copy } from '../src/domain/claude/pack';
import { MODELS, parts, type ModelName, type Msg } from './ask';

/** Finds which part of a question Claude turns down, by sending small requests made of the real parts. */
export interface Step {
  name: string;
  state: 'running' | 'ok' | 'failed' | 'stopped';
  code?: string;
  message?: string;
}

type Turn = { role: 'user' | 'assistant'; content: string };
const OK = 'This is a connection test. Reply with only the word OK.';
// after these, asking more would only fail the same way or use up more of the limits
const ENDS = ['cancelled', 'rate_limited', 'not_granted', 'session_expired', 'sampling_disabled', 'not_declared', 'capability_disabled'];

/** Words of your own that an error could repeat. They never go in the result you copy. */
const mine = ({ data: d, question }: Copy, chat: Msg[]) =>
  [
    ...d.routines.map((r) => r.name),
    ...d.customExercises.map((e) => e.name),
    ...d.morning.map((m) => m.name),
    ...d.sessions.flatMap((s) => [s.routineName, s.note]),
    ...d.meals.map((m) => m.text),
    ...chat.map((m) => m.text),
    question,
  ]
    .filter((x): x is string => !!x && x.length > 2)
    .sort((a, b) => b.length - a.length);

export function report(e: unknown, copy: Copy, chat: Msg[]): { code: string; message: string } {
  const { code, message, cause } = (e ?? {}) as { code?: string; message?: string; cause?: unknown };
  const real = cause instanceof Error ? cause : e instanceof Error ? e : null;
  let m = String(real ? real.message : (message ?? ''));
  for (const x of new Set(mine(copy, chat))) m = m.split(x).join('…');
  return { code: code ?? real?.name ?? 'unknown', message: m.slice(0, 400) };
}

export async function findProblem(sample: Sample, copy: Copy, chat: Msg[], o: { model: ModelName; signal: AbortSignal; onSteps(s: Step[]): void }): Promise<Step[]> {
  const steps: Step[] = [];
  const show = () => o.onSteps(steps.map((s) => ({ ...s })));
  const p = await parts(sample, copy, chat, () => {});
  const usual = { model: MODELS[o.model], effort: 'low' as const };
  let over = false;

  const go = async (name: string, input: Turn[], tools: SampleTool[] = [], how: { model?: string; effort?: 'low' } = usual): Promise<boolean> => {
    if (over) return false;
    const step: Step = { name, state: 'running' };
    steps.push(step);
    show();
    try {
      await sample(input, { ...how, cache: false, signal: o.signal, onText: () => {}, ...(tools.length ? { tools } : {}) });
      step.state = 'ok';
    } catch (e) {
      const r = report(e, copy, chat);
      over = ENDS.includes(r.code);
      // no words back still means the request itself was accepted
      step.state = r.code === 'cancelled' ? 'stopped' : r.code === 'empty_completion' ? 'ok' : 'failed';
      Object.assign(step, r);
    }
    show();
    return step.state === 'ok';
  };
  const say = (...content: string[]): Turn[] => content.map((c) => ({ role: 'user', content: c }));

  if (!(await go('A plain hello', say(OK)))) {
    await go('A plain hello, with Claude’s usual model', say(OK), [], {});
    return steps;
  }
  const textOk = await go('Instructions and training summary', say(p.first, OK));
  if (!textOk) {
    await go('Only the instructions', say(p.rules, OK));
    await go('Only the training summary', say(p.summary, OK));
  }
  let toolsOk = true;
  if (p.tools.length) {
    toolsOk = await go('All tools', say(OK), p.tools);
    if (!toolsOk) for (const t of p.tools) await go(`Only the tool ${t.name}`, say(OK), [t]);
  }
  if (!textOk || !toolsOk) return steps;

  if (!(await go('Everything together', say(p.first, OK), p.tools))) return steps;
  const earlier = p.turns.length ? [...p.turns, ...say(OK)] : [];
  if (earlier.length) await go('Everything, with your chat so far', [...say(p.first), ...earlier], p.tools);
  if (p.tools.length) {
    await go('A question that looks something up', say(p.first, 'Look up my history for the first exercise in my next workout, then tell me about it in one sentence.'), p.tools);
    await go('A question that suggests a change', say(p.first, 'Suggest one small change that makes my next workout shorter, in one sentence.'), p.tools);
  }
  return steps;
}

export const asText = (steps: Step[], model: ModelName) =>
  [`Steady Coach check (${model})`, ...steps.map((s) => `${s.state === 'ok' ? 'OK' : s.state.toUpperCase()}: ${s.name}${s.code ? ` [${s.code}] ${s.message ?? ''}` : ''}`.trim())].join('\n');

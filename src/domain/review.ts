import { remember } from './remember';
import type { AppData, ExerciseDef, Readiness, Session, SessionExercise } from './types';
import { aimFor, aimHit, aimText, planOf } from './aim';
import { findExercise } from './library';
import { isRepPB, lastResult } from './records';
import { fmtLoad } from './load';
import { differentFrom, easierThan, harderThan, starterFor, usableGear } from './ladders';
import { isStretch, muscleLoads, MUSCLE_NAMES, type MuscleId } from './muscles';

const DAY = 86_400_000;
export const plain = (name: string) => name.replace(/ \(seconds\)$/, '');

/** What to change in the routine if you take the suggestion. */
export type Change = { kind: 'swap'; to: ExerciseDef } | { kind: 'set'; patch: { reps?: number; repsMax?: number; weight?: number; sets?: number } };

export interface NextStep {
  index: number;
  exerciseId: string;
  name: string;
  tone: 'up' | 'keep' | 'ease' | 'stop';
  text: string;
  /** button label + change, when there's something to apply */
  action?: { label: string; change: Change };
}

export interface Gap {
  muscle: MuscleId;
  name: string;
  none: boolean;
  suggestion: ExerciseDef | null;
}

export interface Review {
  highlights: string[];
  next: NextStep[];
  gaps: Gap[];
  /** under 3 workouts: say "not covered yet" */
  early: boolean;
}

const isTimed = (e: SessionExercise) => e.kind === 'time' || findExercise(e.exerciseId)?.kind === 'time';

/** Exercises you've rated as hurting; never suggested. */
export function painful(sessions: readonly Session[]): Set<string> {
  const last = new Map<string, string>();
  for (const s of sessions) for (const e of s.exercises) if (e.feel) last.set(e.exerciseId, e.feel);
  return new Set([...last].filter(([, f]) => f === 'pain').map(([id]) => id));
}

/** The next step for one exercise, from its sets and your rating. */
export function nextStep(e: SessionExercise, index: number, d: AppData, coached = false, at = Date.now(), readiness?: Readiness): NextStep | null {
  if (!e.sets.length && !e.feel) return null;
  const { levelKg, units } = d.settings;
  const gear = usableGear(d);
  const avoid = painful([...d.sessions, { exercises: [e] } as Session]);
  const name = plain(e.name);
  const timed = isTimed(e);
  const def = findExercise(e.exerciseId) ?? d.customExercises.find((c) => c.id === e.exerciseId);
  const base = { index, exerciseId: e.exerciseId, name };
  const unit = timed ? 's' : 'reps';
  const used = e.sets.reduce((m, s) => Math.max(m, s.weight), 0) || e.targetWeight;
  const inc = e.load === 'level' ? levelKg : units === 'lb' ? 5 : 2.5;

  if (e.feel === 'pain') {
    const alt = differentFrom(e.exerciseId, gear, avoid, d.customExercises);
    return {
      ...base,
      tone: 'stop',
      text: `Give this one a rest. If the pain sticks around, see a doctor or physio.${alt ? ` ${plain(alt.name)} works the same area in a different way.` : ''}`,
      action: alt ? { label: `Switch to ${plain(alt.name)}`, change: { kind: 'swap', to: alt } } : undefined,
    };
  }

  if (isStretch(e.exerciseId)) return null;

  // Tired days and lighter weeks never change the plan.
  if (readiness === 'tired' && e.feel === 'hard') return { ...base, tone: 'keep', text: 'Hard on a tired day is normal. Nothing changes: your usual target is back next time.' };
  if (e.eased) return e.sets.length ? { ...base, tone: 'keep', text: 'Lighter week, done as planned. Your normal target comes back by itself.' } : null;

  // An all-out set at a new weight is meant to be hard; only step back if it was barely possible.
  const tested = !!e.aim?.test && (e.sets[0]?.reps ?? 0) >= Math.min(3, e.targetReps) && e.sets[0].goodForm;
  if (e.feel === 'hard' && !tested) {
    // lighter first when there's weight to take off; otherwise an easier version; otherwise fewer reps
    if (used > inc) {
      const w = +(used - inc).toFixed(2);
      return { ...base, tone: 'ease', text: `Go a little lighter: ${fmtLoad(w, e.load, levelKg, units)} next time. Building back up is quick.`, action: { label: `Use ${fmtLoad(w, e.load, levelKg, units)}`, change: { kind: 'set', patch: { weight: w } } } };
    }
    const easier = easierThan(e.exerciseId, gear, avoid);
    if (easier) return { ...base, tone: 'ease', text: `${plain(easier.name)} trains the same muscles with an easier movement.`, action: { label: `Switch to ${plain(easier.name)}`, change: { kind: 'swap', to: easier } } };
    const cut = timed ? 10 : 2;
    const reps = Math.max(timed ? 10 : 3, e.targetReps - cut);
    if (reps < e.targetReps)
      return { ...base, tone: 'ease', text: `Try ${reps} ${unit} per set until it feels steady.`, action: { label: `Use ${reps} ${unit}`, change: { kind: 'set', patch: { reps, repsMax: e.targetRepsMax && e.targetRepsMax - cut > reps ? e.targetRepsMax - cut : undefined } } } };
    return { ...base, tone: 'ease', text: 'Take longer rests and stop a rep or two early. That still counts.' };
  }

  if (!e.sets.length) return null;
  const top = Math.max(e.targetReps, e.targetRepsMax ?? 0);
  const clean = e.sets.filter((s) => s.goodForm);
  const atWeight = clean.filter((s) => s.weight >= e.targetWeight);
  const topped = atWeight.filter((s) => s.reps >= top).length >= Math.max(1, e.targetSets);

  // The very target the workout page will show next time.
  const today = { id: '', finishedAt: at, readiness, exercises: [e] } as unknown as Session;
  const aim = aimFor(planOf(e), { sessions: [...d.sessions.filter((s) => (s.finishedAt ?? 0) < at), today], levelKg, units, gear, now: at });
  const goal = aimText(aim, e, levelKg, units);
  if (!topped) {
    if (tested && e.feel === 'hard') return { ...base, tone: 'keep', text: `A new weight is meant to feel hard. Next time’s target: ${goal}.` };
    if (readiness === 'tired') return { ...base, tone: 'keep', text: `Good work on a tired day. Next time’s target: ${goal}.` };
    if (clean.length < e.sets.length) return { ...base, tone: 'keep', text: `Get every set feeling clean first. Next time’s target stays at ${goal}.` };
    if (e.sets.length < e.targetSets) return { ...base, tone: 'keep', text: `Next time’s target: all ${e.targetSets} sets, ${goal}.` };
    return { ...base, tone: 'keep', text: `Next time’s target: ${goal}${e.targetSets > 1 ? ' on every set' : ''}.` };
  }

  // Every set hit the top with good form.
  if (coached) return { ...base, tone: 'up', text: 'Target hit on every set. The coach moves you up by itself when you pass a level.' };
  if (used > 0) {
    const w = +(used + inc).toFixed(2);
    const label = fmtLoad(w, e.load, levelKg, units);
    return { ...base, tone: 'up', text: `Every set hit the target. Ready for ${label}.${timed ? '' : ' Your first set there will show how many reps to do.'}`, action: { label: `Go up to ${label}`, change: { kind: 'set', patch: { weight: w } } } };
  }
  if (def && !def.bodyweight) return { ...base, tone: 'keep', text: 'Every set hit the target. Log the weight you used so the app can tell you when to add more.' };
  const harder = harderThan(e.exerciseId, gear, avoid);
  const strong = timed ? top >= 45 : top >= 12;
  if (harder && (strong || e.feel === 'easy'))
    return { ...base, tone: 'up', text: `You’ve got this one. Next up: ${plain(harder.name)}.`, action: { label: `Move up to ${plain(harder.name)}`, change: { kind: 'swap', to: harder } } };
  // One fixed number of reps: the target climbs by itself, nothing to press.
  if (!e.targetRepsMax) return { ...base, tone: 'up', text: `Every set hit the target. Next time’s target: ${goal}${harder ? `. Then on to ${plain(harder.name)}` : ''}.` };
  const add = timed ? 10 : 2;
  const reps = e.targetReps + add;
  const repsMax = e.targetRepsMax + add;
  return {
    ...base,
    tone: 'up',
    text: `Every set hit the target. Try ${reps}–${repsMax} ${unit}${harder ? `, then ${plain(harder.name)}` : ''}.`,
    action: { label: `Use ${reps}–${repsMax} ${unit}`, change: { kind: 'set', patch: { reps, repsMax } } },
  };
}

function highlights(s: Session, earlier: Session[], d: AppData): string[] {
  const { levelKg, units } = d.settings;
  const out: { rank: number; text: string }[] = [];
  const done = s.exercises.filter((e) => e.sets.length);
  for (const e of done) {
    if (isStretch(e.exerciseId)) continue;
    const name = plain(e.name);
    const unit = isTimed(e) ? 's' : 'reps';
    const prev = lastResult(earlier, e.exerciseId);
    const past = earlier.flatMap((x) => x.exercises.filter((y) => y.exerciseId === e.exerciseId).flatMap((y) => y.sets));
    const best = [...e.sets].filter((x) => x.goodForm).sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
    if (best && isRepPB(past, best)) out.push({ rank: 0, text: `New best on ${name}: ${best.reps} ${unit}${best.weight ? ` @ ${fmtLoad(best.weight, e.load, levelKg, units)}` : ''}` });
    else if (prev) {
      const w = (l: typeof e.sets) => Math.max(...l.map((x) => x.weight));
      const r = (l: typeof e.sets) => l.reduce((n, x) => n + x.reps, 0);
      if (w(e.sets) > w(prev)) out.push({ rank: 1, text: `More weight on ${name} than last time` });
      else if (w(e.sets) === w(prev) && r(e.sets) > r(prev)) out.push({ rank: 1, text: `${r(e.sets) - r(prev)} more ${unit} on ${name} than last time` });
    }
  }
  const sets = done.flatMap((e) => e.sets);
  if (sets.length >= 3 && sets.every((x) => x.goodForm)) out.push({ rank: 2, text: 'Good form on every set' });
  if (done.length && s.exercises.every((e) => e.sets.length >= e.targetSets)) out.push({ rank: 3, text: 'You finished every planned set' });
  const hit = done.filter((e) => aimHit(e)).map((e) => plain(e.name));
  if (hit.length) out.push({ rank: 0.5, text: `Target hit: ${hit.slice(0, 3).join(', ')}${hit.length > 3 ? ` and ${hit.length - 3} more` : ''}` });
  const right = done.filter((e) => e.feel === 'right').length;
  if (right >= 2) out.push({ rank: 4, text: `${right} exercises felt just right, so the plan fits you` });
  if (!out.length && sets.length) out.push({ rank: 9, text: earlier.length ? 'You showed up and did the work' : 'First workout logged. Now there’s something to build on' });
  return out
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map((x) => x.text);
}

/** Order gaps are mentioned in: big muscles first. Forearms and front shoulders get plenty from other lifts. */
const GAP_ORDER: MuscleId[] = ['quads', 'upback', 'lats', 'chest', 'glutes', 'hams', 'abs', 'sdelt', 'rdelt', 'triceps', 'biceps', 'calves', 'obliques', 'lowback'];

export function findGaps(d: AppData, sessions: Session[], now: number, max = 3): Gap[] {
  const recent = sessions.filter((s) => (s.finishedAt ?? 0) > now - 14 * DAY && (s.finishedAt ?? 0) <= now);
  const loads = muscleLoads(recent, d.customExercises);
  const gear = usableGear(d);
  const avoid = new Set([...painful(sessions), ...d.routines.flatMap((r) => r.exercises.map((e) => e.exerciseId))]);
  return GAP_ORDER.filter((m) => loads.get(m)!.sets < 2)
    .sort((a, b) => Number(loads.get(a)!.sets > 0) - Number(loads.get(b)!.sets > 0))
    .slice(0, max)
    .map((m) => {
      const suggestion = starterFor(m, gear, avoid);
      if (suggestion) avoid.add(suggestion.id);
      return { muscle: m, name: MUSCLE_NAMES[m], none: loads.get(m)!.sets === 0, suggestion };
    });
}

/** Study one finished workout against everything before it. Runs on the device. */
export function reviewWorkout(s: Session, d: AppData): Review {
  const at = s.finishedAt ?? Date.now();
  const earlier = d.sessions.filter((x) => x.id !== s.id && (x.finishedAt ?? 0) <= at);
  const coached = !!d.routines.find((r) => r.id === s.routineId)?.coach;
  return {
    highlights: highlights(s, earlier, d),
    next: s.exercises.map((e, i) => nextStep(e, i, { ...d, sessions: earlier }, coached && !!e.path, at, s.readiness)).filter((x): x is NextStep => !!x),
    gaps: findGaps(d, [...earlier, s], at),
    early: earlier.length + 1 < 3,
  };
}

export interface FeelRow {
  exerciseId: string;
  name: string;
  hard: number;
  pain: number;
  easier: ExerciseDef | null;
}

/** Exercises you've rated hard or painful more than once. */
export const toughOnes = remember(function toughOnes(d: AppData): FeelRow[] {
  const m = new Map<string, FeelRow>();
  for (const s of d.sessions)
    for (const e of s.exercises) {
      if (e.feel !== 'pain' && (e.feel !== 'hard' || s.readiness === 'tired')) continue;
      const row = m.get(e.exerciseId) ?? { exerciseId: e.exerciseId, name: plain(e.name), hard: 0, pain: 0, easier: null };
      row[e.feel]++;
      m.set(e.exerciseId, row);
    }
  const gear = usableGear(d);
  const avoid = painful(d.sessions);
  return [...m.values()]
    .filter((r) => r.hard + r.pain >= 2)
    .map((r) => ({ ...r, easier: r.pain ? differentFrom(r.exerciseId, gear, avoid, d.customExercises) : easierThan(r.exerciseId, gear, avoid) }))
    .sort((a, b) => b.pain - a.pain || b.hard - a.hard);
});

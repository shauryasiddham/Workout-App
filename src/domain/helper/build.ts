import type { AppData, Equipment, ExerciseDef, Routine, RoutineExercise } from '../types';
import { LIBRARY } from '../library';
import { canDo, requiresOf, type Gear } from '../gear';
import { LADDERS, STARTERS, usableGear } from '../ladders';
import { isStretch, MUSCLE_IDS, MUSCLE_NAMES, workOf, type MuscleId } from '../muscles';
import { MORNING_SUGGESTIONS } from '../morning';
import { painful } from '../review';
import { pickStretches, routineMinutes, stretchEntry } from '../restDay';
import { newEntry, uid } from '../../store/store';

export type Focus = 'full' | 'upper' | 'lower' | 'push' | 'pull' | 'core' | 'back' | 'shoulders' | 'arms' | 'hips' | 'cardio' | MuscleId;

/** What each area trains, most important first. A workout takes turns through the list. */
// prettier-ignore
const AREAS: Partial<Record<Focus, MuscleId[]>> = {
  full: ['quads', 'chest', 'upback', 'hams', 'fdelt', 'abs', 'lats', 'glutes', 'triceps', 'biceps', 'calves', 'obliques'],
  upper: ['chest', 'upback', 'fdelt', 'lats', 'biceps', 'triceps', 'sdelt', 'rdelt', 'upchest'],
  lower: ['quads', 'hams', 'glutes', 'calves', 'adductors', 'abductors'],
  push: ['chest', 'fdelt', 'triceps', 'upchest', 'sdelt'],
  pull: ['lats', 'upback', 'biceps', 'rdelt', 'traps', 'forearms'],
  core: ['abs', 'obliques', 'lowabs', 'lowback'],
  back: ['upback', 'lats', 'lowback', 'traps'],
  shoulders: ['fdelt', 'sdelt', 'rdelt'],
  arms: ['biceps', 'triceps', 'forearms'],
  hips: ['glutes', 'adductors', 'abductors'],
  chest: ['chest', 'upchest'],
  glutes: ['glutes', 'abductors', 'hams'],
  abs: ['abs', 'lowabs', 'obliques'],
};
// prettier-ignore
export const FOCUS_NAMES: Partial<Record<Focus, string>> = { full: 'Full body', upper: 'Upper body', lower: 'Legs', push: 'Push', pull: 'Pull', core: 'Core', back: 'Back', shoulders: 'Shoulders', arms: 'Arms', hips: 'Hips', cardio: 'Cardio' };
export const focusName = (f: Focus) => FOCUS_NAMES[f] ?? MUSCLE_NAMES[f as MuscleId];
export const musclesOf = (f: Focus): MuscleId[] => AREAS[f] ?? (f === 'cardio' ? [] : [f as MuscleId]);

/** Real skills: only used if you already do them. */
// prettier-ignore
export const SKILLS = new Set('one-arm-push-up archer-push-up pseudo-planche-push-up explosive-push-up handstand-push-up wall-handstand wall-walk crow-hold pistol-squat box-pistol assisted-pistol shrimp-squat nordic-curl reverse-nordic sissy-squat copenhagen-plank dragon-flag dragon-flag-tuck l-sit one-leg-l-sit tuck-l-sit v-up toes-to-bar hanging-leg-raise archer-pull-up wide-pull-up muscle-up negative-pull-up ring-dip ring-push-up hindu-push-up spiderman-push-up t-push-up broad-jump box-jump turkish-getup kb-snatch kb-windmill db-snatch power-clean z-press db-z-press push-press rack-pull pause-squat box-squat renegade-row bb-rollout deadlift sumo-deadlift hollow-rock decline-push-up'.split(' '));

export interface Wish {
  stretch: boolean;
  /** for rest days, so it stays out of the rotation */
  rest: boolean;
  focus: Focus[];
  minutes?: number;
  /** use this equipment (bodyweight fills any gaps) */
  only?: Equipment[];
  /** leave this equipment out */
  no?: Equipment[];
  /** areas to leave alone */
  notFor?: Focus[];
  /** these have to be in it */
  include?: ExerciseDef[];
  /** leave these exercises out */
  skip?: string[];
  easy?: boolean;
  name?: string;
}

const HAS: Partial<Record<Equipment, Gear[]>> = { dumbbell: ['dumbbells'], barbell: ['barbell', 'bench'], kettlebell: ['kettlebell'], machine: ['machines', 'lat-pulldown'], cable: ['cable'], band: ['bands'], 'bench-bar': ['bar'] };
const SETS_PER_MINUTE = 1 / 2.5;

/** Exercises in the order they'd be chosen for one muscle. */
function choices(d: AppData, m: MuscleId, ok: (e: ExerciseDef) => boolean, done: Map<string, number>): ExerciseDef[] {
  const all = [...d.customExercises, ...LIBRARY];
  const start = STARTERS[m];
  const score = (e: ExerciseDef) => {
    const w = workOf(e.id, d.customExercises);
    const main = w.main.indexOf(m);
    if (main < 0) return -1;
    const s = start.indexOf(e.id);
    return (main === 0 ? 40 : 0) + (s >= 0 ? 30 - s : 0) + Math.min(35, (done.get(e.id) ?? 0) * 8);
  };
  return all
    .filter((e) => ok(e) && !isStretch(e.id) && e.muscle !== 'cardio')
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.e);
}

export function wishName(w: Wish): string {
  if (w.name) return w.name;
  const area = w.focus.length ? w.focus.map(focusName).join(' & ') : 'Full body';
  const kit: Partial<Record<Equipment, string>> = { none: 'Bodyweight', dumbbell: 'Dumbbell', barbell: 'Barbell', kettlebell: 'Kettlebell', machine: 'Machine', cable: 'Cable', band: 'Band', 'bench-bar': 'Bar' };
  const tool = !w.stretch && w.only?.length ? kit[w.only[0]] : '';
  const base = tool ? `${tool} ${area.toLowerCase()}` : area;
  return w.stretch ? `${base} stretch` : base;
}

/** "Legs", then "Legs 2" */
export function freeName(want: string, routines: readonly Routine[]): string {
  const taken = new Set(routines.map((r) => r.name.trim().toLowerCase()));
  let name = want;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${want} ${n}`;
  return name;
}

/** A routine for a wish, from exercises you can really do, or null when nothing fits. */
export function buildRoutine(d: AppData, w: Wish): Routine | null {
  const spared = new Set((w.notFor ?? []).flatMap(musclesOf));
  // take turns between the areas you named, so each one gets its share
  const areas = (w.focus.length ? w.focus : (['full'] as Focus[])).map(musclesOf);
  const longest = Math.max(...areas.map((a) => a.length));
  const muscles = [...new Set(Array.from({ length: longest }, (_, i) => areas.map((a) => a[i])).flat())].filter((m) => m && !spared.has(m));
  const name = freeName(wishName(w), d.routines);
  const skip = new Set(w.skip);
  if (w.stretch) {
    const want = !w.focus.length || w.focus.includes('full') ? MUSCLE_IDS.filter((m) => !spared.has(m)) : muscles;
    const asked = w.include ?? [];
    const picks = [...asked, ...pickStretches(d, want, (w.minutes ?? 12) - asked.length * 1.3, new Set([...skip, ...asked.map((e) => e.id)]))];
    if (!picks.length) return null;
    const list = picks.map((e) => stretchEntry(e, uid()));
    // few stretches for a small area: a third round instead of stopping early
    if (w.minutes && routineMinutes(list) < w.minutes * 0.8) list.forEach((e) => (e.sets = 3));
    return { id: uid(), name, rest: true, createdAt: Date.now(), exercises: list };
  }

  const gear = [...new Set([...usableGear(d), ...(w.only ?? []).flatMap((q) => HAS[q] ?? [])])];
  const done = new Map<string, number>();
  for (const s of d.sessions.slice(-40)) for (const e of s.exercises) if (e.sets.length) done.set(e.exerciseId, (done.get(e.exerciseId) ?? 0) + 1);
  const hurts = painful(d.sessions);
  const banned = new Set(w.no);
  // an exercise can be listed under one kind of equipment and need another
  const bannedGear = new Set<Gear>((w.no ?? []).flatMap((q) => (HAS[q] ?? []).filter((g) => g !== 'bench')));
  const usable = gear.filter((g) => !bannedGear.has(g));
  const ok = (e: ExerciseDef) =>
    canDo(e, usable) && !banned.has(e.equipment) && !skip.has(e.id) && !hurts.has(e.id) && e.muscle !== 'stretch' && !workOf(e.id, d.customExercises).main.some((m) => spared.has(m)) && (!SKILLS.has(e.id) || (done.get(e.id) ?? 0) > 0);
  const toolOk = (e: ExerciseDef) => !w.only || w.only.includes(e.equipment);
  // "bodyweight" means just that; with a tool named, bodyweight fills the gaps
  const spare = (e: ExerciseDef) => !!w.only && !w.only.includes('none') && requiresOf(e).some((o) => !o.length) && e.equipment === 'none';

  const minutes = Math.max(5, Math.min(120, w.minutes ?? 30));
  const totalSets = Math.max(2, Math.round(minutes * SETS_PER_MINUTE));
  const perExercise = w.easy || totalSets <= 5 ? 2 : 3;
  const room = Math.max(minutes >= 10 ? 2 : 1, Math.min(10, Math.round(totalSets / perExercise)));

  const out: ExerciseDef[] = [];
  const used = new Set<string>();
  const families = new Set<string[]>();
  const family = (e: ExerciseDef) => LADDERS.filter((l) => l.includes(e.id));
  const add = (e: ExerciseDef | undefined) => {
    if (!e) return false;
    out.push(e);
    used.add(e.id);
    family(e).forEach((l) => families.add(l));
    return true;
  };
  for (const e of w.include ?? []) if (!used.has(e.id)) add(e);
  if (w.focus.includes('cardio')) {
    const pool = LIBRARY.filter((e) => e.muscle === 'cardio' && ok(e) && toolOk(e));
    pool.sort((a, b) => (done.get(b.id) ?? 0) - (done.get(a.id) ?? 0));
    const share = w.focus.length > 1 ? Math.ceil(room / 2) : room;
    for (const e of pool) if (out.length < share && !used.has(e.id)) add(e);
  }
  if (muscles.length)
    // first with the tool you named and no near-copies, then looser
    for (const [match, fresh] of [[toolOk, true], [spare, true], [toolOk, false], [spare, false]] as const)
      for (let more = true; more && out.length < room; ) {
        more = false;
        for (const m of muscles) {
          if (out.length >= room) break;
          const list = choices(d, m, (e) => ok(e) && match(e) && !used.has(e.id) && !(fresh && family(e).some((l) => families.has(l))), done);
          // the main muscle first; a muscle worked second only if nothing else fits
          if (add(list[0])) more = true;
        }
      }
  if (!out.length) return null;

  // share the sets out so the length comes close to what you asked for
  const sets = out.map(() => Math.min(5, Math.floor(totalSets / out.length)) || 1);
  for (let left = totalSets - sets.reduce((a, b) => a + b, 0), i = 0; left > 0 && sets.some((s) => s < 5); i = (i + 1) % out.length) if (sets[i] < 5) (sets[i]++, left--);
  const exercises: RoutineExercise[] = out.map((e, i) => {
    const x = newEntry(e, d.sessions);
    return { ...x, id: uid(), sets: sets[i], ...(e.kind === 'time' ? { reps: 30 } : e.muscle === 'cardio' ? { reps: 20 } : { reps: w.easy ? 10 : 8, repsMax: 12 }) };
  });
  return { id: uid(), name, createdAt: Date.now(), exercises, ...(w.rest ? { rest: true } : {}) };
}

export const minutesOf = (r: Routine) => routineMinutes(r.exercises);

/** Morning moves that add up to about this many minutes. */
export function buildMorning(minutes = 5) {
  const goal = Math.max(1, Math.min(20, minutes)) * 60;
  const moves = [];
  let total = 0;
  for (const m of MORNING_SUGGESTIONS) {
    if (total >= goal - 14) break;
    moves.push({ ...m, id: uid() });
    total += m.seconds;
  }
  // longer than one round of everything: hold each move a little longer
  const stretch = Math.max(1, goal / total);
  return moves.map((m) => ({ ...m, seconds: Math.round((m.seconds * (stretch > 1.05 ? stretch : 1)) / 5) * 5 }));
}

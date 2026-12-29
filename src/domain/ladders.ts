import type { AppData, ExerciseDef } from './types';
import { findExercise, LIBRARY } from './library';
import { canDo, requiresOf, type Gear } from './gear';
import { isStretch, stretchOf, workOf, type MuscleId } from './muscles';

/** Easy → hard within one kind of movement. Bodyweight chains follow the coach's skill paths. */
// prettier-ignore
export const LADDERS: string[][] = [
  // push
  ['wall-push-up', 'incline-push-up', 'knee-push-up', 'push-up', 'decline-push-up', 'diamond-push-up', 'archer-push-up', 'pseudo-planche-push-up'],
  ['incline-push-up', 'push-up', 'wide-push-up'],
  ['band-press', 'chest-press', 'db-bench', 'bench-press'],
  ['chest-press', 'incline-db', 'incline-bench'],
  ['pec-deck', 'cable-fly', 'db-fly'],
  ['bench-dip', 'dips'],
  // pull
  ['band-row', 'towel-door-row', 'table-row-knees', 'inverted-row', 'table-row'],
  ['band-row', 'machine-row', 'cable-row', 'db-row', 'db-bent-row', 'barbell-row', 'pendlay-row'],
  ['band-row', 'kb-row'],
  ['band-pulldown', 'lat-pulldown', 'negative-pulldown', 'single-arm-pulldown'],
  ['lat-pulldown', 'assisted-pull-up', 'negative-pull-up', 'band-pull-up', 'chin-up', 'pull-up'],
  ['dead-hang', 'scap-pull', 'negative-pull-up'],
  ['band-pull-apart', 'face-pull', 'rear-delt-fly'],
  // squat
  ['wall-sit', 'bw-squat', 'split-squat', 'bulgarian', 'box-pistol', 'assisted-pistol', 'pistol-squat'],
  ['bw-squat', 'split-squat', 'cossack-squat', 'shrimp-squat', 'pistol-squat'],
  ['split-squat', 'reverse-lunge', 'lunge', 'walking-lunge', 'bulgarian'],
  ['bw-squat', 'sumo-squat', 'lateral-lunge', 'cossack-squat'],
  ['bw-squat', 'step-up', 'bulgarian'],
  ['bw-squat', 'jump-squat'],
  ['leg-press', 'smith-squat', 'hack-squat', 'squat', 'front-squat'],
  ['bw-squat', 'goblet-squat', 'squat'],
  ['bw-squat', 'kb-goblet'],
  ['bw-squat', 'band-squat'],
  ['lunge', 'db-lunge', 'db-split-squat'],
  ['step-up', 'db-step-up'],
  ['db-lunge', 'bb-lunge'],
  ['calf-raise-bw', 'db-calf-raise', 'calf-raise'],
  // hinge and hips
  ['glute-bridge', 'single-leg-bridge', 'db-hip-thrust', 'hip-thrust'],
  ['fire-hydrant', 'donkey-kick', 'glute-bridge'],
  ['band-walk', 'hip-abduction', 'cable-kickback'],
  ['glute-bridge', 'db-rdl', 'rdl', 'deadlift'],
  ['glute-bridge', 'band-good-morning', 'good-morning'],
  ['glute-bridge', 'kb-deadlift', 'kb-swing', 'kb-clean', 'kb-snatch'],
  ['deadlift', 'power-clean'],
  ['kb-deadlift', 'sumo-deadlift'],
  // shoulders
  ['incline-push-up', 'pike-push-up', 'box-pike-push-up'],
  ['band-ohp', 'machine-shoulder', 'db-shoulder', 'arnold-press', 'ohp'],
  ['band-ohp', 'kb-press'],
  ['cable-lateral', 'lateral-raise', 'upright-row'],
  // arms
  ['band-curl', 'cable-curl', 'bicep-curl', 'bb-curl'],
  ['band-curl', 'bicep-curl', 'hammer-curl'],
  ['band-pushdown', 'triceps-pushdown', 'db-kickback', 'db-overhead-ext', 'db-skullcrusher', 'skullcrusher', 'close-grip-bench'],
  // core
  ['dead-bug', 'hollow-hold', 'foot-supported-l-sit', 'tuck-l-sit', 'one-leg-l-sit', 'l-sit'],
  ['hollow-hold', 'hollow-rock'],
  ['dead-bug', 'plank', 'side-plank'],
  ['bird-dog', 'superman'],
  ['crunch', 'bicycle-crunch', 'russian-twist'],
  ['crunch', 'leg-raise', 'hanging-knee-raise'],
  ['pallof-press', 'cable-woodchop'],
  ['crunch', 'cable-crunch'],
  // cardio
  ['jumping-jack', 'high-knees', 'mountain-climber', 'burpee'],
  ['jumping-jack', 'skater', 'jump-squat'],
  // v1.7
  ['push-up', 'hindu-push-up', 'archer-push-up', 'one-arm-push-up'],
  ['push-up', 'explosive-push-up'],
  ['push-up', 'spiderman-push-up', 't-push-up'],
  ['push-up', 'ring-push-up', 'ring-dip'],
  ['ring-row', 'inverted-row'],
  ['pike-push-up', 'box-pike-push-up', 'wall-walk', 'wall-handstand', 'handstand-push-up'],
  ['plank', 'crow-hold', 'wall-handstand'],
  ['pull-up', 'wide-pull-up', 'archer-pull-up', 'muscle-up'],
  ['glute-bridge', 'sliding-leg-curl', 'nordic-curl'],
  ['bw-squat', 'sissy-squat', 'reverse-nordic'],
  ['calf-raise-bw', 'single-calf-raise', 'bb-calf-raise'],
  ['seated-calf-raise', 'calf-press', 'calf-raise'],
  ['glute-bridge', 'single-leg-rdl', 'db-single-rdl'],
  ['reverse-lunge', 'curtsy-lunge', 'bulgarian'],
  ['clamshell', 'side-leg-raise', 'fire-hydrant', 'band-walk', 'cable-hip-abduction', 'hip-abduction'],
  ['frog-pump', 'glute-bridge', 'machine-hip-thrust', 'hip-thrust'],
  ['hip-adduction', 'copenhagen-plank'],
  ['jump-squat', 'broad-jump', 'box-jump'],
  ['crunch', 'toe-touch-crunch', 'v-up'],
  ['reverse-crunch', 'flutter-kick', 'leg-raise', 'v-up', 'dragon-flag-tuck', 'dragon-flag'],
  ['hanging-knee-raise', 'hanging-leg-raise', 'toes-to-bar'],
  ['plank', 'plank-shoulder-tap', 'bb-rollout'],
  ['side-plank', 'side-plank-dip', 'copenhagen-plank'],
  ['ab-machine', 'cable-crunch'],
  ['superman', 'back-extension', 'good-morning'],
  ['close-pulldown', 'lat-pulldown', 'wide-pulldown', 'negative-pulldown'],
  ['underhand-pulldown', 'chin-up'],
  ['machine-row', 'single-cable-row', 'db-incline-row', 't-bar-row', 'barbell-row'],
  ['db-row', 'renegade-row'],
  ['kb-row', 'kb-gorilla-row'],
  ['leg-press', 'single-leg-press'],
  ['seated-leg-curl', 'lying-leg-curl', 'leg-curl', 'nordic-curl'],
  ['db-deadlift', 'db-rdl', 'db-single-rdl'],
  ['cable-pull-through', 'db-rdl'],
  ['deadlift', 'rack-pull'],
  ['kb-suitcase-deadlift', 'kb-swing', 'kb-single-swing'],
  ['goblet-squat', 'db-front-squat', 'front-squat'],
  ['kb-goblet', 'kb-front-squat'],
  ['sumo-squat', 'db-sumo-squat'],
  ['lateral-lunge', 'db-side-lunge'],
  ['reverse-lunge', 'db-reverse-lunge', 'bb-split-squat'],
  ['box-squat', 'squat', 'pause-squat'],
  ['smith-bench', 'bench-press'],
  ['db-floor-press', 'db-bench'],
  ['db-floor-press', 'bb-floor-press', 'bench-press'],
  ['cable-press', 'db-squeeze-press', 'db-bench'],
  ['incline-chest-press', 'incline-db'],
  ['low-cable-fly', 'db-incline-fly'],
  ['machine-dip', 'bench-dip', 'dips', 'ring-dip'],
  ['rope-pushdown', 'cable-overhead-ext', 'db-overhead-ext'],
  ['preacher-curl', 'bicep-curl', 'db-incline-curl'],
  ['rope-hammer-curl', 'hammer-curl', 'zottman-curl', 'reverse-curl'],
  ['wrist-curl', 'reverse-wrist-curl', 'reverse-curl'],
  ['machine-lateral', 'cable-lateral', 'lateral-raise'],
  ['reverse-pec-deck', 'cable-rear-fly', 'rear-delt-fly'],
  ['prone-y-raise', 'db-y-raise'],
  ['db-shrug', 'bb-shrug'],
  ['db-shoulder', 'db-single-press', 'db-z-press', 'z-press'],
  ['landmine-press', 'ohp', 'push-press'],
  ['db-side-bend', 'suitcase-carry', 'kb-windmill'],
  ['db-thruster', 'db-snatch'],
];

/** Friendly picks per muscle, easiest to start first. The first one your equipment allows is used. */
// prettier-ignore
export const STARTERS: Record<MuscleId, string[]> = {
  chest: ['chest-press', 'db-bench', 'band-press', 'incline-push-up', 'knee-push-up'],
  fdelt: ['machine-shoulder', 'db-shoulder', 'band-ohp', 'kb-press', 'pike-push-up'],
  sdelt: ['lateral-raise', 'cable-lateral', 'machine-shoulder', 'band-ohp', 'kb-halo'],
  rdelt: ['face-pull', 'band-pull-apart', 'rear-delt-fly', 'reverse-snow-angel'],
  biceps: ['bicep-curl', 'cable-curl', 'band-curl', 'bb-curl', 'chin-up'],
  triceps: ['triceps-pushdown', 'band-pushdown', 'db-overhead-ext', 'bench-dip', 'diamond-push-up'],
  forearms: ['hammer-curl', 'dead-hang', 'db-farmer'],
  abs: ['dead-bug', 'plank', 'crunch'],
  obliques: ['side-plank', 'bicycle-crunch', 'pallof-press'],
  upback: ['machine-row', 'cable-row', 'db-row', 'band-row', 'kb-row', 'table-row-knees', 'towel-door-row', 'reverse-snow-angel'],
  lats: ['lat-pulldown', 'band-pulldown', 'assisted-pull-up', 'db-row', 'kb-row', 'cable-row', 'table-row-knees', 'towel-door-row'],
  lowback: ['bird-dog', 'superman'],
  glutes: ['glute-bridge', 'hip-thrust', 'db-hip-thrust'],
  quads: ['leg-press', 'goblet-squat', 'bw-squat', 'split-squat'],
  hams: ['leg-curl', 'db-rdl', 'kb-deadlift', 'rdl', 'band-good-morning'],
  calves: ['calf-raise', 'db-calf-raise', 'calf-raise-bw'],
  upchest: ['incline-chest-press', 'incline-db', 'low-cable-fly', 'landmine-press', 'decline-push-up'],
  traps: ['db-shrug', 'bb-shrug', 'prone-y-raise'],
  lowabs: ['reverse-crunch', 'leg-raise', 'hanging-knee-raise'],
  adductors: ['hip-adduction', 'db-sumo-squat', 'sumo-squat'],
  abductors: ['hip-abduction', 'band-walk', 'clamshell'],
  shins: ['tibialis-raise'],
};

/** Your equipment: what you told the coach, or else whatever the exercises you already use need. */
export function usableGear(d: Pick<AppData, 'profile' | 'routines' | 'sessions'>): Gear[] {
  const gear = new Set<Gear>(d.profile?.gear ?? []);
  const ids = new Set([...d.routines.flatMap((r) => r.exercises), ...d.sessions.slice(-20).flatMap((s) => s.exercises)].map((e) => e.exerciseId));
  for (const id of ids) {
    const e = findExercise(id);
    if (e && !canDo(e, [...gear])) requiresOf(e)[0].forEach((g) => gear.add(g));
  }
  return [...gear];
}

type Skip = ReadonlySet<string>;
const NONE: Skip = new Set();

function step(id: string, gear: readonly Gear[], dir: 1 | -1, skip: Skip): ExerciseDef | null {
  for (const l of LADDERS) {
    for (let i = l.indexOf(id) + dir; l.includes(id) && i >= 0 && i < l.length; i += dir) {
      const e = findExercise(l[i])!;
      if (!skip.has(e.id) && canDo(e, gear)) return e;
    }
  }
  return null;
}

/** The next easier version you have the equipment for. */
export const easierThan = (id: string, gear: readonly Gear[], skip: Skip = NONE) => step(id, gear, -1, skip);
/** The next harder version you have the equipment for. */
export const harderThan = (id: string, gear: readonly Gear[], skip: Skip = NONE) => step(id, gear, 1, skip);

/** A beginner-friendly exercise for a muscle. */
export function starterFor(m: MuscleId, gear: readonly Gear[], skip: Skip = NONE): ExerciseDef | null {
  for (const id of STARTERS[m]) {
    const e = findExercise(id)!;
    if (!skip.has(id) && canDo(e, gear)) return e;
  }
  return null;
}

/** Same area, different movement: for when an exercise hurts. */
export function differentFrom(id: string, gear: readonly Gear[], skip: Skip = NONE, custom: AppData['customExercises'] = []): ExerciseDef | null {
  const related = new Set([id, ...skip, ...LADDERS.filter((l) => l.includes(id)).flat()]);
  for (const m of workOf(id, custom).main) {
    const e = starterFor(m, gear, related);
    if (e) return e;
  }
  return null;
}

/** Other choices for the same main muscle, for swapping mid-workout. */
export function alternatives(id: string, gear: readonly Gear[], custom: AppData['customExercises'] = []): ExerciseDef[] {
  // a stretch swaps for another stretch, closest first
  if (isStretch(id)) {
    const mine = stretchOf(id);
    const near = (e: ExerciseDef) => stretchOf(e.id).filter((m) => mine.includes(m)).length;
    return LIBRARY.filter((e) => e.id !== id && isStretch(e.id) && canDo(e, gear)).sort((a, b) => near(b) - near(a));
  }
  const main = workOf(id, custom).main[0];
  if (!main) return [];
  const first = [easierThan(id, gear), harderThan(id, gear), ...STARTERS[main].map((x) => findExercise(x)!)];
  const rest = LIBRARY.filter((e) => workOf(e.id).main[0] === main);
  const seen = new Set([id]);
  return [...first, ...rest].filter((e): e is ExerciseDef => {
    if (!e || seen.has(e.id) || !canDo(e, gear)) return false;
    seen.add(e.id);
    return true;
  });
}

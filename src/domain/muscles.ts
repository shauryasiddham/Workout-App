import { remember } from './remember';
import type { Muscle, Session } from './types';
import { findExercise } from './library';

export type MuscleId =
  | 'chest' | 'fdelt' | 'sdelt' | 'rdelt' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques'
  | 'upback' | 'lats' | 'lowback' | 'glutes' | 'quads' | 'hams' | 'calves'
  | 'upchest' | 'traps' | 'lowabs' | 'adductors' | 'abductors' | 'shins';

export const MUSCLE_NAMES: Record<MuscleId, string> = {
  chest: 'Chest',
  fdelt: 'Front shoulders',
  sdelt: 'Side shoulders',
  rdelt: 'Rear shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Side abs',
  upback: 'Upper back',
  lats: 'Lats',
  lowback: 'Lower back',
  glutes: 'Glutes',
  quads: 'Quads',
  hams: 'Hamstrings',
  calves: 'Calves',
  upchest: 'Upper chest',
  traps: 'Traps',
  lowabs: 'Lower abs',
  adductors: 'Inner thighs',
  abductors: 'Outer hips',
  shins: 'Shins',
};
export const MUSCLE_IDS = Object.keys(MUSCLE_NAMES) as MuscleId[];

export interface Work {
  main: MuscleId[];
  helper: MuscleId[];
}

/** "main,main|helper,helper" per library exercise. A main muscle counts as a full set, a helper as half. */
// prettier-ignore
const WORK: Record<string, string> = {
  // squats, lunges, legs
  'bw-squat': 'quads,glutes|hams', 'jump-squat': 'quads,glutes|calves,hams', 'sumo-squat': 'quads,glutes,adductors|hams',
  'lunge': 'quads,glutes|hams', 'reverse-lunge': 'quads,glutes|hams', 'walking-lunge': 'quads,glutes|hams,calves', 'lateral-lunge': 'quads,glutes|adductors,hams',
  'split-squat': 'quads,glutes|hams', 'bulgarian': 'quads,glutes|hams,abductors', 'step-up': 'quads,glutes|hams,calves,abductors', 'wall-sit': 'quads|glutes', 'calf-raise-bw': 'calves|',
  'box-pistol': 'quads,glutes|hams,abs', 'assisted-pistol': 'quads,glutes|hams', 'pistol-squat': 'quads,glutes|hams,abs,abductors', 'shrimp-squat': 'quads,glutes|hams', 'cossack-squat': 'quads,glutes,adductors|hams',
  'goblet-squat': 'quads,glutes|abs', 'db-lunge': 'quads,glutes|hams,forearms', 'db-split-squat': 'quads,glutes|hams,forearms', 'db-step-up': 'quads,glutes|hams', 'db-calf-raise': 'calves|',
  'squat': 'quads,glutes|hams,lowback', 'front-squat': 'quads,glutes|abs,upback', 'bb-lunge': 'quads,glutes|hams', 'kb-goblet': 'quads,glutes|abs', 'band-squat': 'quads,glutes|hams',
  'leg-press': 'quads,glutes|hams', 'leg-extension': 'quads|', 'leg-curl': 'hams|calves', 'hack-squat': 'quads|glutes', 'calf-raise': 'calves|', 'smith-squat': 'quads,glutes|hams',
  // hips and hinges
  'glute-bridge': 'glutes|hams', 'single-leg-bridge': 'glutes|hams,abs', 'donkey-kick': 'glutes|hams', 'fire-hydrant': 'abductors,glutes|', 'db-hip-thrust': 'glutes|hams', 'hip-thrust': 'glutes|hams',
  'hip-abduction': 'abductors|glutes', 'cable-kickback': 'glutes|hams', 'band-walk': 'abductors,glutes|quads', 'db-rdl': 'hams,glutes|lowback,forearms', 'rdl': 'hams,glutes|lowback,forearms', 'good-morning': 'hams,glutes|lowback',
  'band-good-morning': 'hams,glutes|lowback', 'deadlift': 'glutes,hams,lowback|quads,upback,traps,forearms', 'sumo-deadlift': 'glutes,quads|hams,adductors,lowback,forearms,traps', 'kb-deadlift': 'glutes,hams|lowback,quads',
  // chest and pressing
  'push-up': 'chest|triceps,fdelt,abs', 'knee-push-up': 'chest|triceps,fdelt', 'incline-push-up': 'chest|triceps,fdelt', 'decline-push-up': 'chest,upchest|fdelt,triceps,abs', 'wide-push-up': 'chest|fdelt,triceps',
  'diamond-push-up': 'triceps,chest|fdelt', 'wall-push-up': 'chest|triceps,fdelt', 'archer-push-up': 'chest|triceps,fdelt,abs', 'pseudo-planche-push-up': 'chest,fdelt|triceps,abs',
  'dips': 'chest,triceps|fdelt', 'bench-dip': 'triceps|chest,fdelt', 'db-bench': 'chest|triceps,fdelt', 'incline-db': 'upchest,chest|fdelt,triceps', 'db-fly': 'chest|fdelt', 'db-pullover': 'chest,lats|triceps',
  'bench-press': 'chest|triceps,fdelt', 'incline-bench': 'upchest,chest|fdelt,triceps', 'close-grip-bench': 'triceps,chest|fdelt', 'chest-press': 'chest|triceps,fdelt', 'pec-deck': 'chest|fdelt', 'cable-fly': 'chest|fdelt', 'band-press': 'chest|triceps,fdelt',
  // back and pulling
  'superman': 'lowback|glutes,upback', 'reverse-snow-angel': 'upback,rdelt|traps,lowback', 'pull-up': 'lats|biceps,upback,forearms', 'chin-up': 'lats,biceps|upback,forearms', 'inverted-row': 'upback,lats|biceps,rdelt', 'dead-hang': 'forearms|lats',
  'db-row': 'lats,upback|biceps,rdelt', 'db-bent-row': 'upback,lats|biceps,rdelt,lowback', 'db-shrug': 'traps|upback,forearms', 'barbell-row': 'upback,lats|biceps,rdelt,lowback,traps', 'pendlay-row': 'upback,lats|biceps,rdelt,lowback', 'kb-row': 'lats,upback|biceps,rdelt',
  'lat-pulldown': 'lats|biceps,upback', 'machine-row': 'upback,lats|biceps,rdelt', 'assisted-pull-up': 'lats|biceps,upback', 'cable-row': 'upback,lats|biceps,rdelt', 'straight-arm-pulldown': 'lats|triceps', 'band-pull-apart': 'rdelt,upback|traps', 'band-row': 'upback,lats|biceps,rdelt',
  'table-row-knees': 'upback,lats|biceps,rdelt', 'table-row': 'upback,lats|biceps,rdelt', 'towel-door-row': 'upback,lats|biceps,forearms', 'band-pulldown': 'lats|biceps,upback', 'scap-pulldown': 'upback,lats|', 'negative-pulldown': 'lats|biceps,upback',
  'single-arm-pulldown': 'lats|biceps,obliques', 'scap-pull': 'upback,lats|traps,forearms', 'negative-pull-up': 'lats|biceps,upback,forearms', 'band-pull-up': 'lats|biceps,upback,forearms',
  // shoulders
  'pike-push-up': 'fdelt|triceps,sdelt,upchest', 'box-pike-push-up': 'fdelt|triceps,sdelt,upchest', 'db-shoulder': 'fdelt,sdelt|triceps', 'arnold-press': 'fdelt,sdelt|triceps', 'lateral-raise': 'sdelt|', 'front-raise': 'fdelt|', 'rear-delt-fly': 'rdelt|upback',
  'ohp': 'fdelt,sdelt|triceps,abs,traps', 'upright-row': 'sdelt,traps|upback,biceps', 'kb-press': 'fdelt,sdelt|triceps', 'kb-halo': 'sdelt|fdelt,abs', 'machine-shoulder': 'fdelt,sdelt|triceps', 'face-pull': 'rdelt,upback|traps,biceps', 'cable-lateral': 'sdelt|', 'band-ohp': 'fdelt,sdelt|triceps',
  // arms
  'bicep-curl': 'biceps|forearms', 'hammer-curl': 'biceps,forearms|', 'concentration-curl': 'biceps|', 'bb-curl': 'biceps|forearms', 'cable-curl': 'biceps|forearms', 'band-curl': 'biceps|forearms',
  'db-overhead-ext': 'triceps|', 'db-kickback': 'triceps|', 'db-skullcrusher': 'triceps|', 'skullcrusher': 'triceps|', 'triceps-pushdown': 'triceps|', 'band-pushdown': 'triceps|',
  // core
  'plank': 'abs|obliques,fdelt', 'side-plank': 'obliques|abs,abductors', 'dead-bug': 'abs|lowabs,obliques', 'bird-dog': 'lowback,abs|glutes', 'hollow-hold': 'abs,lowabs|quads', 'hollow-rock': 'abs,lowabs|quads', 'crunch': 'abs|', 'bicycle-crunch': 'abs,obliques|', 'leg-raise': 'lowabs,abs|quads',
  'russian-twist': 'obliques,abs|', 'hanging-knee-raise': 'lowabs,abs|forearms', 'db-woodchop': 'obliques,abs|', 'db-side-bend': 'obliques|', 'cable-woodchop': 'obliques,abs|', 'pallof-press': 'abs,obliques|', 'cable-crunch': 'abs|',
  'foot-supported-l-sit': 'abs|lowabs,triceps,quads', 'tuck-l-sit': 'abs,lowabs|triceps,quads', 'one-leg-l-sit': 'abs,lowabs,quads|triceps', 'l-sit': 'abs,lowabs,quads|triceps',
  // cardio and full body
  'mountain-climber': 'abs,lowabs|quads,fdelt', 'burpee': 'quads,chest|abs,triceps,calves', 'jumping-jack': 'calves|sdelt', 'high-knees': 'quads|calves,abs', 'skater': 'glutes,quads|abductors,calves', 'bear-crawl': 'abs,quads|fdelt', 'inchworm': 'abs|fdelt,hams',
  'db-farmer': 'forearms,traps|upback,abs', 'db-thruster': 'quads,fdelt|glutes,triceps', 'power-clean': 'glutes,hams,traps|quads,upback,fdelt', 'kb-swing': 'glutes,hams|lowback,forearms', 'kb-clean': 'glutes,hams|upback,forearms', 'turkish-getup': 'abs,fdelt|glutes,obliques', 'kb-snatch': 'glutes,hams,fdelt|upback,forearms',
  // added in v1.7
  'hindu-push-up': 'chest,fdelt|triceps,abs', 'explosive-push-up': 'chest,triceps|fdelt,abs', 'spiderman-push-up': 'chest|obliques,triceps,fdelt', 't-push-up': 'chest|obliques,triceps,fdelt',
  'one-arm-push-up': 'chest,triceps|fdelt,abs,obliques', 'ring-push-up': 'chest|triceps,fdelt,abs', 'ring-row': 'upback,lats|biceps,rdelt', 'ring-dip': 'chest,triceps|fdelt,abs',
  'wall-handstand': 'fdelt,sdelt|traps,triceps,abs', 'wall-walk': 'fdelt|traps,triceps,abs', 'handstand-push-up': 'fdelt,sdelt|triceps,traps,upchest', 'crow-hold': 'fdelt|triceps,forearms,abs',
  'prone-y-raise': 'traps,rdelt|upback', 'nordic-curl': 'hams|glutes,calves', 'sliding-leg-curl': 'hams|glutes', 'reverse-nordic': 'quads|abs',
  'sissy-squat': 'quads|', 'single-leg-rdl': 'hams,glutes|abductors,lowback', 'single-calf-raise': 'calves|', 'tibialis-raise': 'shins|',
  'curtsy-lunge': 'glutes,quads|abductors,adductors', 'side-leg-raise': 'abductors|glutes', 'clamshell': 'abductors,glutes|', 'frog-pump': 'glutes|abductors',
  'copenhagen-plank': 'adductors|obliques,abs', 'broad-jump': 'quads,glutes|hams,calves', 'box-jump': 'quads,glutes|calves,hams', 'reverse-crunch': 'lowabs,abs|',
  'toe-touch-crunch': 'abs|lowabs', 'v-up': 'abs,lowabs|quads', 'flutter-kick': 'lowabs|abs,quads', 'plank-shoulder-tap': 'abs|obliques,fdelt',
  'side-plank-dip': 'obliques|abductors,abs', 'dragon-flag-tuck': 'abs,lowabs|lats', 'dragon-flag': 'abs,lowabs|lats,glutes', 'hanging-leg-raise': 'lowabs,abs|forearms,quads',
  'toes-to-bar': 'abs,lowabs|lats,forearms,quads', 'wide-pull-up': 'lats|upback,biceps,forearms', 'archer-pull-up': 'lats|biceps,upback,forearms', 'muscle-up': 'lats,chest|triceps,biceps,abs',
  'close-pulldown': 'lats|biceps,upback', 'wide-pulldown': 'lats|upback,biceps', 'underhand-pulldown': 'lats,biceps|upback', 'seated-leg-curl': 'hams|calves',
  'lying-leg-curl': 'hams|calves', 'single-leg-press': 'quads,glutes|hams,abductors', 'calf-press': 'calves|', 'seated-calf-raise': 'calves|',
  'hip-adduction': 'adductors|', 'machine-hip-thrust': 'glutes|hams', 'back-extension': 'lowback|glutes,hams', 't-bar-row': 'upback,lats|biceps,rdelt,traps',
  'incline-chest-press': 'upchest,chest|fdelt,triceps', 'machine-dip': 'triceps,chest|fdelt', 'preacher-curl': 'biceps|forearms', 'machine-lateral': 'sdelt|',
  'reverse-pec-deck': 'rdelt|upback', 'ab-machine': 'abs|', 'smith-bench': 'chest|triceps,fdelt', 'cable-press': 'chest|triceps,fdelt,abs',
  'low-cable-fly': 'upchest|chest,fdelt', 'single-cable-row': 'lats,upback|biceps,obliques', 'rope-pushdown': 'triceps|', 'cable-overhead-ext': 'triceps|',
  'rope-hammer-curl': 'biceps,forearms|', 'cable-rear-fly': 'rdelt|upback', 'cable-pull-through': 'glutes,hams|lowback', 'cable-hip-abduction': 'abductors|glutes',
  'db-floor-press': 'chest,triceps|fdelt', 'db-squeeze-press': 'chest|triceps,fdelt', 'db-incline-fly': 'upchest|chest,fdelt', 'db-incline-row': 'upback,lats|rdelt,biceps',
  'renegade-row': 'upback,lats|abs,obliques,biceps', 'db-y-raise': 'traps,rdelt|sdelt', 'db-deadlift': 'glutes,hams|quads,lowback,forearms', 'db-single-rdl': 'hams,glutes|abductors,forearms',
  'db-sumo-squat': 'quads,glutes,adductors|hams', 'db-front-squat': 'quads,glutes|abs,upback', 'db-reverse-lunge': 'quads,glutes|hams,forearms', 'db-side-lunge': 'quads,glutes|adductors,hams',
  'db-single-press': 'fdelt,sdelt|triceps,obliques', 'db-z-press': 'fdelt,sdelt|triceps,abs', 'db-snatch': 'glutes,hams,fdelt|quads,traps', 'db-incline-curl': 'biceps|forearms',
  'zottman-curl': 'biceps,forearms|', 'wrist-curl': 'forearms|', 'reverse-wrist-curl': 'forearms|', 'suitcase-carry': 'obliques,forearms|traps,abs',
  'pause-squat': 'quads,glutes|hams,lowback,abs', 'box-squat': 'glutes,quads|hams,lowback', 'bb-split-squat': 'quads,glutes|hams', 'rack-pull': 'glutes,lowback,traps|hams,upback,forearms',
  'bb-calf-raise': 'calves|', 'bb-floor-press': 'chest,triceps|fdelt', 'landmine-press': 'upchest,fdelt|triceps,abs', 'push-press': 'fdelt,sdelt|quads,triceps',
  'z-press': 'fdelt,sdelt|triceps,abs', 'bb-shrug': 'traps|forearms,upback', 'reverse-curl': 'forearms,biceps|', 'bb-rollout': 'abs|lowabs,lats',
  'kb-single-swing': 'glutes,hams|lowback,obliques,forearms', 'kb-windmill': 'obliques|fdelt,hams', 'kb-gorilla-row': 'upback,lats|biceps,hams', 'kb-front-squat': 'quads,glutes|abs,upback',
  'kb-suitcase-deadlift': 'glutes,hams|obliques,forearms',
};

/** What each stretch loosens. Kept apart from WORK, because stretching isn't training a muscle. */
const STRETCHES: Record<string, string> = {
  'st-hip-flexor': 'quads,lowabs',
  'st-couch': 'quads',
  'st-quad': 'quads',
  'st-hamstring': 'hams',
  'st-hamstring-stand': 'hams',
  'st-toe-touch': 'hams,lowback',
  'st-figure-four': 'glutes,abductors',
  'st-pigeon': 'glutes,abductors',
  'st-ninety': 'glutes,abductors,adductors',
  'st-butterfly': 'adductors',
  'st-frog': 'adductors',
  'st-squat-hold': 'adductors,calves,lowback',
  'st-calf': 'calves',
  'st-soleus': 'calves',
  'st-ankle': 'calves,shins',
  'st-shin': 'shins',
  'st-down-dog': 'hams,calves,lats',
  'st-child': 'lats,lowback',
  'st-cobra': 'abs,lowabs',
  'st-cat-cow': 'lowback,upback,abs',
  'st-open-book': 'upback,chest,obliques',
  'st-thread': 'upback,rdelt',
  'st-twist': 'lowback,obliques,glutes',
  'st-side-bend': 'obliques,lats',
  'st-doorway': 'chest,upchest,fdelt',
  'st-chest-wall': 'chest,fdelt,biceps',
  'st-lat': 'lats,triceps',
  'st-shoulder': 'rdelt,sdelt',
  'st-triceps': 'triceps,lats',
  'st-wrist': 'forearms',
  'st-neck': 'traps',
};

export const stretchOf = (id: string): MuscleId[] => (STRETCHES[id]?.split(',') ?? []) as MuscleId[];

/** Broad fallback for your own exercises, from the muscle group you picked. */
const BROAD: Record<Muscle, string> = {
  legs: 'quads,glutes|hams',
  glutes: 'glutes|hams',
  chest: 'chest|triceps,fdelt',
  back: 'upback,lats|biceps',
  shoulders: 'fdelt,sdelt|triceps',
  arms: 'biceps,triceps|',
  core: 'abs|obliques',
  full: '|quads,glutes,chest,upback,abs',
  cardio: '|quads,calves',
  stretch: '|',
};

const parse = (s: string): Work => {
  const [m, h] = s.split('|').map((x) => (x ? (x.split(',') as MuscleId[]) : []));
  return { main: m, helper: h ?? [] };
};

export const hasOwnWork = (id: string) => id in WORK || id in STRETCHES;

/** A stretch: a fixed, relaxed time. Never raises targets, counts as muscle work or gets "stuck". */
export const isStretch = (id: string) => id in STRETCHES;

export function workOf(exerciseId: string, custom: readonly { id: string; muscle: Muscle }[] = []): Work {
  if (WORK[exerciseId]) return parse(WORK[exerciseId]);
  const m = custom.find((c) => c.id === exerciseId)?.muscle ?? findExercise(exerciseId)?.muscle;
  return m ? parse(BROAD[m]) : { main: [], helper: [] };
}

export interface MuscleLoad {
  id: MuscleId;
  /** sets, with helper work counted as half */
  sets: number;
  from: { name: string; sets: number; main: boolean }[];
}

/** How many sets each muscle got across these workouts. */
export const muscleLoads = remember(function muscleLoads(sessions: readonly Session[], custom: readonly { id: string; muscle: Muscle }[] = []): Map<MuscleId, MuscleLoad> {
  const out = new Map<MuscleId, MuscleLoad>(MUSCLE_IDS.map((id) => [id, { id, sets: 0, from: [] }]));
  for (const s of sessions)
    for (const e of s.exercises) {
      if (!e.sets.length) continue;
      const w = workOf(e.exerciseId, custom);
      const add = (id: MuscleId, main: boolean) => {
        const l = out.get(id)!;
        l.sets += e.sets.length * (main ? 1 : 0.5);
        const name = e.name.replace(/ \(seconds\)$/, '');
        const row = l.from.find((f) => f.name === name && f.main === main);
        if (row) row.sets += e.sets.length;
        else l.from.push({ name, sets: e.sets.length, main });
      };
      w.main.forEach((m) => add(m, true));
      w.helper.forEach((m) => add(m, false));
    }
  return out;
});

export type Shade = 0 | 1 | 2 | 3;
export const SHADE_WORDS = ['Not worked', 'A little', 'Good work', 'Lots of work'] as const;

/** Shade for one workout, or for a stretch of days (about 10 sets a week per muscle is plenty). */
export function shadeOf(sets: number, days = 0): Shade {
  if (sets <= 0) return 0;
  const [mid, high] = days ? [(4 * days) / 7, (8 * days) / 7] : [2, 5];
  return sets >= high ? 3 : sets >= mid ? 2 : 1;
}

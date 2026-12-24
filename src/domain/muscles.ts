import type { Muscle, Session } from './types';
import { findExercise } from './library';

export type MuscleId =
  | 'chest' | 'fdelt' | 'sdelt' | 'rdelt' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques'
  | 'upback' | 'lats' | 'lowback' | 'glutes' | 'quads' | 'hams' | 'calves';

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
  'bw-squat': 'quads,glutes|hams', 'jump-squat': 'quads,glutes|calves,hams', 'sumo-squat': 'quads,glutes|hams',
  'lunge': 'quads,glutes|hams', 'reverse-lunge': 'quads,glutes|hams', 'walking-lunge': 'quads,glutes|hams,calves', 'lateral-lunge': 'quads,glutes|hams',
  'split-squat': 'quads,glutes|hams', 'bulgarian': 'quads,glutes|hams', 'step-up': 'quads,glutes|hams,calves', 'wall-sit': 'quads|glutes', 'calf-raise-bw': 'calves|',
  'box-pistol': 'quads,glutes|hams,abs', 'assisted-pistol': 'quads,glutes|hams', 'pistol-squat': 'quads,glutes|hams,abs', 'shrimp-squat': 'quads,glutes|hams', 'cossack-squat': 'quads,glutes|hams',
  'goblet-squat': 'quads,glutes|abs', 'db-lunge': 'quads,glutes|hams,forearms', 'db-split-squat': 'quads,glutes|hams,forearms', 'db-step-up': 'quads,glutes|hams', 'db-calf-raise': 'calves|',
  'squat': 'quads,glutes|hams,lowback', 'front-squat': 'quads,glutes|abs,upback', 'bb-lunge': 'quads,glutes|hams', 'kb-goblet': 'quads,glutes|abs', 'band-squat': 'quads,glutes|hams',
  'leg-press': 'quads,glutes|hams', 'leg-extension': 'quads|', 'leg-curl': 'hams|calves', 'hack-squat': 'quads|glutes', 'calf-raise': 'calves|', 'smith-squat': 'quads,glutes|hams',
  // hips and hinges
  'glute-bridge': 'glutes|hams', 'single-leg-bridge': 'glutes|hams,abs', 'donkey-kick': 'glutes|hams', 'fire-hydrant': 'glutes|obliques', 'db-hip-thrust': 'glutes|hams', 'hip-thrust': 'glutes|hams',
  'hip-abduction': 'glutes|', 'cable-kickback': 'glutes|hams', 'band-walk': 'glutes|quads', 'db-rdl': 'hams,glutes|lowback,forearms', 'rdl': 'hams,glutes|lowback,forearms', 'good-morning': 'hams,glutes|lowback',
  'band-good-morning': 'hams,glutes|lowback', 'deadlift': 'glutes,hams,lowback|quads,upback,forearms', 'sumo-deadlift': 'glutes,quads|hams,lowback,forearms', 'kb-deadlift': 'glutes,hams|lowback,quads',
  // chest and pressing
  'push-up': 'chest|triceps,fdelt,abs', 'knee-push-up': 'chest|triceps,fdelt', 'incline-push-up': 'chest|triceps,fdelt', 'decline-push-up': 'chest|fdelt,triceps,abs', 'wide-push-up': 'chest|fdelt,triceps',
  'diamond-push-up': 'triceps,chest|fdelt', 'wall-push-up': 'chest|triceps,fdelt', 'archer-push-up': 'chest|triceps,fdelt,abs', 'pseudo-planche-push-up': 'chest,fdelt|triceps,abs',
  'dips': 'chest,triceps|fdelt', 'bench-dip': 'triceps|chest,fdelt', 'db-bench': 'chest|triceps,fdelt', 'incline-db': 'chest,fdelt|triceps', 'db-fly': 'chest|fdelt', 'db-pullover': 'chest,lats|triceps',
  'bench-press': 'chest|triceps,fdelt', 'incline-bench': 'chest,fdelt|triceps', 'close-grip-bench': 'triceps,chest|fdelt', 'chest-press': 'chest|triceps,fdelt', 'pec-deck': 'chest|fdelt', 'cable-fly': 'chest|fdelt', 'band-press': 'chest|triceps,fdelt',
  // back and pulling
  'superman': 'lowback|glutes,upback', 'reverse-snow-angel': 'upback,rdelt|lowback', 'pull-up': 'lats|biceps,upback,forearms', 'chin-up': 'lats,biceps|upback,forearms', 'inverted-row': 'upback,lats|biceps,rdelt', 'dead-hang': 'forearms|lats',
  'db-row': 'lats,upback|biceps,rdelt', 'db-bent-row': 'upback,lats|biceps,rdelt,lowback', 'db-shrug': 'upback|forearms', 'barbell-row': 'upback,lats|biceps,rdelt,lowback', 'pendlay-row': 'upback,lats|biceps,rdelt,lowback', 'kb-row': 'lats,upback|biceps,rdelt',
  'lat-pulldown': 'lats|biceps,upback', 'machine-row': 'upback,lats|biceps,rdelt', 'assisted-pull-up': 'lats|biceps,upback', 'cable-row': 'upback,lats|biceps,rdelt', 'straight-arm-pulldown': 'lats|triceps', 'band-pull-apart': 'rdelt,upback|', 'band-row': 'upback,lats|biceps,rdelt',
  'table-row-knees': 'upback,lats|biceps,rdelt', 'table-row': 'upback,lats|biceps,rdelt', 'towel-door-row': 'upback,lats|biceps,forearms', 'band-pulldown': 'lats|biceps,upback', 'scap-pulldown': 'upback,lats|', 'negative-pulldown': 'lats|biceps,upback',
  'single-arm-pulldown': 'lats|biceps,obliques', 'scap-pull': 'upback,lats|forearms', 'negative-pull-up': 'lats|biceps,upback,forearms', 'band-pull-up': 'lats|biceps,upback,forearms',
  // shoulders
  'pike-push-up': 'fdelt|triceps,sdelt,chest', 'box-pike-push-up': 'fdelt|triceps,sdelt,chest', 'db-shoulder': 'fdelt,sdelt|triceps', 'arnold-press': 'fdelt,sdelt|triceps', 'lateral-raise': 'sdelt|', 'front-raise': 'fdelt|', 'rear-delt-fly': 'rdelt|upback',
  'ohp': 'fdelt,sdelt|triceps,abs', 'upright-row': 'sdelt,upback|biceps', 'kb-press': 'fdelt,sdelt|triceps', 'kb-halo': 'sdelt|fdelt,abs', 'machine-shoulder': 'fdelt,sdelt|triceps', 'face-pull': 'rdelt,upback|biceps', 'cable-lateral': 'sdelt|', 'band-ohp': 'fdelt,sdelt|triceps',
  // arms
  'bicep-curl': 'biceps|forearms', 'hammer-curl': 'biceps,forearms|', 'concentration-curl': 'biceps|', 'bb-curl': 'biceps|forearms', 'cable-curl': 'biceps|forearms', 'band-curl': 'biceps|forearms',
  'db-overhead-ext': 'triceps|', 'db-kickback': 'triceps|', 'db-skullcrusher': 'triceps|', 'skullcrusher': 'triceps|', 'triceps-pushdown': 'triceps|', 'band-pushdown': 'triceps|',
  // core
  'plank': 'abs|obliques,fdelt', 'side-plank': 'obliques|abs,sdelt', 'dead-bug': 'abs|obliques', 'bird-dog': 'lowback,abs|glutes', 'hollow-hold': 'abs|quads', 'hollow-rock': 'abs|quads', 'crunch': 'abs|', 'bicycle-crunch': 'abs,obliques|', 'leg-raise': 'abs|quads',
  'russian-twist': 'obliques,abs|', 'hanging-knee-raise': 'abs|forearms', 'db-woodchop': 'obliques,abs|', 'db-side-bend': 'obliques|', 'cable-woodchop': 'obliques,abs|', 'pallof-press': 'abs,obliques|', 'cable-crunch': 'abs|',
  'foot-supported-l-sit': 'abs|triceps,quads', 'tuck-l-sit': 'abs|triceps,quads', 'one-leg-l-sit': 'abs,quads|triceps', 'l-sit': 'abs,quads|triceps',
  // cardio and full body
  'mountain-climber': 'abs|quads,fdelt', 'burpee': 'quads,chest|abs,triceps,calves', 'jumping-jack': 'calves|sdelt', 'high-knees': 'quads|calves,abs', 'skater': 'glutes,quads|calves', 'bear-crawl': 'abs,quads|fdelt', 'inchworm': 'abs|fdelt,hams',
  'db-farmer': 'forearms,upback|abs', 'db-thruster': 'quads,fdelt|glutes,triceps', 'power-clean': 'glutes,hams,upback|quads,fdelt', 'kb-swing': 'glutes,hams|lowback,forearms', 'kb-clean': 'glutes,hams|upback,forearms', 'turkish-getup': 'abs,fdelt|glutes,obliques', 'kb-snatch': 'glutes,hams,fdelt|upback,forearms',
};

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
};

const parse = (s: string): Work => {
  const [m, h] = s.split('|').map((x) => (x ? (x.split(',') as MuscleId[]) : []));
  return { main: m, helper: h ?? [] };
};

export const hasOwnWork = (id: string) => id in WORK;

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
export function muscleLoads(sessions: readonly Session[], custom: readonly { id: string; muscle: Muscle }[] = []): Map<MuscleId, MuscleLoad> {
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
}

export type Shade = 0 | 1 | 2 | 3;
export const SHADE_WORDS = ['Not worked', 'A little', 'Good work', 'Lots of work'] as const;

/** Shade for one workout, or for a stretch of days (about 10 sets a week per muscle is plenty). */
export function shadeOf(sets: number, days = 0): Shade {
  if (sets <= 0) return 0;
  const [mid, high] = days ? [(4 * days) / 7, (8 * days) / 7] : [2, 5];
  return sets >= high ? 3 : sets >= mid ? 2 : 1;
}

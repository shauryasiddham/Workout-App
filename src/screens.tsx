import type { ComponentType } from 'react';

type Loader = () => Promise<{ default: ComponentType }>;
export interface Screen {
  (): JSX.Element;
  load: () => Promise<void>;
}

/** Like React.lazy, except that once the code is here the screen appears in the same frame. */
function screen(loader: Loader): Screen {
  let C: ComponentType | null = null;
  let failed: unknown = null;
  let p: Promise<void> | null = null;
  const load = () =>
    (p ??= loader().then(
      (m) => {
        C = m.default;
        failed = null;
      },
      (e) => {
        failed = e ?? new Error('Could not load this page');
        p = null; // try again next time
      },
    ));
  const S = () => {
    if (C) return <C />;
    if (failed) {
      const e = failed;
      failed = null;
      throw e;
    }
    throw load();
  };
  S.load = load;
  return S;
}

export const Workout = screen(() => import('./screens/Workout'));
export const Settings = screen(() => import('./screens/Settings'));
export const PastWorkout = screen(() => import('./screens/PastWorkout'));
export const Progress = screen(() => import('./screens/Progress'));
export const RoutineEditor = screen(() => import('./screens/RoutineEditor'));
export const ExerciseDetail = screen(() => import('./screens/ExerciseDetail'));
export const Onboarding = screen(() => import('./screens/Onboarding'));
export const Goals = screen(() => import('./screens/Goals'));
export const Morning = screen(() => import('./screens/Morning'));
export const Food = screen(() => import('./screens/Food'));
export const Week = screen(() => import('./screens/Week'));
export const SkillPath = screen(() => import('./screens/SkillPath'));
export const MusclePage = screen(() => import('./screens/MusclePage'));

const BY_PATH: [string, Screen][] = [
  ['/workout', Workout],
  ['/settings', Settings],
  ['/progress/workout', PastWorkout],
  ['/progress/exercise', ExerciseDetail],
  ['/progress/skill', SkillPath],
  ['/progress', Progress],
  ['/routine', RoutineEditor],
  ['/coach', Onboarding],
  ['/goals', Goals],
  ['/morning', Morning],
  ['/food', Food],
  ['/week', Week],
  ['/muscle', MusclePage],
];

export const preload = (path: string): Promise<void> => BY_PATH.find(([p]) => path.startsWith(p))?.[1].load() ?? Promise.resolve();
/** Everything else, once the app is idle, so later pages open at once. */
export const warmAll = async () => {
  for (const [, s] of BY_PATH) await s.load();
};

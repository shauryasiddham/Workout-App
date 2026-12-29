import { emptyData } from '../src/store/migrations';
import { findExercise } from '../src/domain/library';
import { newEntry } from '../src/store/store';
import type { AppData, Routine, Session } from '../src/domain/types';

/** Wednesday, 10:00 */
export const NOW = new Date(2026, 5, 17, 10).getTime();
const DAY = 86_400_000;

const routine = (id: string, name: string, ids: string[]): Routine => ({ id, name, exercises: ids.map((x, i) => ({ ...newEntry(findExercise(x)!, []), id: `${id}${i}` })) });

export function sample(): AppData {
  const d = emptyData();
  d.routines = [
    routine('push', 'Push', ['bench-press', 'push-up', 'ohp', 'triceps-pushdown']),
    routine('pull', 'Pull', ['lat-pulldown', 'db-row', 'bicep-curl']),
    routine('legs', 'Legs', ['squat', 'leg-press', 'leg-curl', 'calf-raise']),
    routine('fa', 'Full Body A', ['goblet-squat', 'push-up', 'plank']),
    routine('fb', 'Full Body B', ['lunge', 'db-row', 'plank']),
  ];
  d.settings = { ...d.settings, workoutDays: [1, 3, 5], weeklyGoal: 3 };
  d.profile = null;
  const s = (r: Routine, ago: number): Session => ({
    id: `s${ago}`, routineId: r.id, routineName: r.name, startedAt: NOW - ago * DAY, finishedAt: NOW - ago * DAY + 3e6, cursor: 0,
    exercises: r.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, targetSets: 3, targetReps: e.reps, targetWeight: 0, kind: e.kind, sets: [1, 2, 3].map(() => ({ reps: e.reps, weight: 20, goodForm: true, at: NOW - ago * DAY })) })),
  });
  d.sessions = [s(d.routines[0], 5), s(d.routines[2], 2)];
  d.goals = [{ id: 'g', exerciseId: 'pull-up', name: 'Pull-up', reps: 5, weight: 0, load: 'kg', createdAt: 1 }];
  d.body = { weights: [{ at: NOW - 9 * DAY, kg: 71 }] };
  d.morning = [];
  return d;
}

import { remember } from './remember';
import type { Session } from './types';
import { goalForWeek, sessionsByWeek, weekKey, weeksBefore } from './week';

/**
 * Number of consecutive weeks that met the weekly goal.
 * Only finished weeks can break the streak; the current week can only add to it,
 * so planned rest days never cost you anything.
 */
export const weekStreak = remember(function weekStreak(sessions: Session[], currentGoal: number, now: number = Date.now()): number {
  const by = sessionsByWeek(sessions);
  let streak = 0;
  // Current week counts only once it's met.
  const cur = by.get(weekKey(now));
  if ((cur?.length ?? 0) >= currentGoal) streak++;
  for (let i = 1; i < 520; i++) {
    const key = weekKey(weeksBefore(now, i));
    const list = by.get(key);
    const goal = goalForWeek(list, currentGoal);
    if ((list?.length ?? 0) >= goal) streak++;
    else break;
  }
  return streak;
});

/** Longest run of goal-met weeks ever (for badges). */
export function bestStreak(sessions: Session[], currentGoal: number, now = Date.now()): number {
  const finished = sessions.filter((s) => s.finishedAt);
  if (finished.length === 0) return 0;
  const by = sessionsByWeek(finished);
  const first = Math.min(...finished.map((s) => s.finishedAt!));
  let best = 0;
  let run = 0;
  for (let i = 0; ; i++) {
    const start = weeksBefore(first, -i);
    if (start > now) break;
    const list = by.get(weekKey(start));
    const isCurrent = weekKey(start) === weekKey(now);
    const goal = isCurrent ? currentGoal : goalForWeek(list, currentGoal);
    if ((list?.length ?? 0) >= goal) {
      run++;
      best = Math.max(best, run);
    } else if (!isCurrent) {
      run = 0;
    }
  }
  return best;
}

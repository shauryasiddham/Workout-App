import type { LevelEvent, Session } from './types';
import { recentWeeks } from './week';

export const XP = { set: 10, workout: 50, levelUp: 100, weeklyGoal: 50 };

/** XP is worked out from your history, so undo and edits always keep it right. */
export function totalXp(sessions: Session[], levelLog: LevelEvent[], goal: number, now = Date.now()): number {
  const finished = sessions.filter((s) => s.finishedAt);
  let xp = 0;
  for (const s of finished) {
    xp += XP.workout;
    for (const e of s.exercises) xp += e.sets.length * XP.set;
  }
  xp += levelLog.filter((l) => l.to > l.from).length * XP.levelUp;
  if (finished.length) {
    const first = Math.min(...finished.map((s) => s.finishedAt!));
    const span = Math.min(520, Math.ceil((now - first) / (7 * 86_400_000)) + 2);
    xp += recentWeeks(finished, goal, span, now).filter((w) => w.met).length * XP.weeklyGoal;
  }
  return xp;
}

/** XP needed to go from level n to n+1: 200, 300, 400… */
export const xpForLevel = (n: number) => 100 + 100 * n;

export function playerLevel(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = xp;
  while (rest >= xpForLevel(level)) {
    rest -= xpForLevel(level);
    level++;
  }
  return { level, into: rest, need: xpForLevel(level) };
}

/** XP one session earns on its own (for the finish screen). */
export const sessionXp = (s: Session) => XP.workout + s.exercises.reduce((n, e) => n + e.sets.length * XP.set, 0);

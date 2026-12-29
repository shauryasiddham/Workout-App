import { remember } from './remember';
import type { IconName } from './icons';
import type { LevelEvent, PathId, Profile, Session } from './types';
import { PATHS, pathStatus } from './paths';
import { bestStreak } from './streak';
import { countPBs } from './records';
import { recentWeeks } from './week';

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: IconName;
}

export interface BadgeState extends BadgeDef {
  earned: boolean;
}

export const BADGES: BadgeDef[] = [
  { id: 'first', name: 'First Step', description: 'Finish your first workout', icon: 'shoe' },
  { id: 'steady', name: 'Steady', description: '4 good weeks in a row', icon: 'sprout' },
  { id: 'solid', name: 'Solid', description: '8 good weeks in a row', icon: 'tree' },
  { id: 'rock', name: 'Rock', description: '12 good weeks in a row', icon: 'mountain' },
  { id: 'w10', name: '10 Workouts', description: 'Finish 10 workouts', icon: 'medal' },
  { id: 'w25', name: '25 Workouts', description: 'Finish 25 workouts', icon: 'star' },
  { id: 'w50', name: '50 Workouts', description: 'Finish 50 workouts', icon: 'trophy' },
  { id: 'pb', name: 'New Best', description: 'Beat a rep best with good form', icon: 'bolt' },
  { id: 'comeback', name: 'Welcome Back', description: 'Hit your goal again after a break', icon: 'sparkle' },
  { id: 'levelup', name: 'Level Up', description: 'Pass your first skill level', icon: 'levelup' },
  { id: 'pullready', name: 'Pull-up Ready', description: 'Clear every pull level your gear allows', icon: 'target' },
  { id: 'pullup', name: 'First Pull-up', description: 'Finish the pull path', icon: 'pull' },
  { id: 'pushmaster', name: 'Push-up Master', description: 'Finish the push path', icon: 'push' },
  { id: 'pistol', name: 'Pistol', description: 'Finish the legs path', icon: 'legs' },
  { id: 'lsit', name: 'L-sit', description: 'Finish the core path', icon: 'core' },
];

const PATH_BADGE: Record<PathId, string> = { pull: 'pullup', push: 'pushmaster', legs: 'pistol', core: 'lsit' };

export const computeBadges = remember(function computeBadges(
  sessions: Session[],
  goal: number,
  now: number = Date.now(),
  coach: { profile: Profile | null; levelLog: LevelEvent[] } = { profile: null, levelLog: [] },
): BadgeState[] {
  const finished = sessions.filter((s) => s.finishedAt);
  const total = finished.length;
  const streak = bestStreak(finished, goal, now);
  const pbs = countPBs(finished);
  let comeback = false;
  if (total > 0) {
    const first = Math.min(...finished.map((s) => s.finishedAt!));
    const span = Math.ceil((now - first) / (7 * 86_400_000)) + 2;
    const weeks = recentWeeks(finished, goal, Math.min(span, 520), now);
    let seenMet = false;
    for (let i = 1; i < weeks.length; i++) {
      if (weeks[i - 1].met) seenMet = true;
      if (seenMet && weeks[i].met && !weeks[i - 1].met) comeback = true;
    }
  }
  const earned: Record<string, boolean> = {
    first: total >= 1,
    steady: streak >= 4,
    solid: streak >= 8,
    rock: streak >= 12,
    w10: total >= 10,
    w25: total >= 25,
    w50: total >= 50,
    pb: pbs >= 1,
    comeback,
    levelup: coach.levelLog.some((l) => l.to > l.from),
  };
  if (coach.profile) {
    for (const p of PATHS) {
      const st = pathStatus(p, coach.profile.paths[p.id] ?? 0, coach.profile.gear);
      if (st.kind === 'done') earned[PATH_BADGE[p.id]] = true;
      if (p.id === 'pull' && (st.kind === 'done' || (coach.profile.paths.pull ?? 0) >= 6 || (st.kind === 'ready' && (coach.profile.paths.pull ?? 0) > 0))) earned.pullready = true;
    }
  }
  return BADGES.map((b) => ({ ...b, earned: !!earned[b.id] }));
});

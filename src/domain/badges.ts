import type { Session } from './types';
import { bestStreak } from './streak';
import { countPBs } from './records';
import { recentWeeks } from './week';

export interface BadgeDef {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export interface BadgeState extends BadgeDef {
  earned: boolean;
}

export const BADGES: BadgeDef[] = [
  { id: 'first', name: 'First Step', description: 'Finish your first workout', icon: '\u{1F45F}' },
  { id: 'steady', name: 'Steady', description: '4 good weeks in a row', icon: '\u{1F331}' },
  { id: 'solid', name: 'Solid', description: '8 good weeks in a row', icon: '\u{1F333}' },
  { id: 'rock', name: 'Rock', description: '12 good weeks in a row', icon: '\u{1FAA8}' },
  { id: 'w10', name: '10 Workouts', description: 'Finish 10 workouts', icon: '\u{1F51F}' },
  { id: 'w25', name: '25 Workouts', description: 'Finish 25 workouts', icon: '⭐' },
  { id: 'w50', name: '50 Workouts', description: 'Finish 50 workouts', icon: '\u{1F3C6}' },
  { id: 'pb', name: 'New Best', description: 'Beat a rep best with good form', icon: '\u{1F4AA}' },
  { id: 'comeback', name: 'Welcome Back', description: 'Hit your goal again after a break', icon: '\u{1F31F}' },
];

export function computeBadges(sessions: Session[], goal: number, now = Date.now()): BadgeState[] {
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
  };
  return BADGES.map((b) => ({ ...b, earned: !!earned[b.id] }));
}

import type { AppData, LevelEvent, Profile } from './domain/types';
import { achievements } from './domain/achievements';
import { computeBadges } from './domain/badges';
import { bodyWeeks } from './domain/bodyWeeks';
import { thenVsNow } from './domain/compare';
import { bestsByExercise } from './domain/records';
import { remember } from './domain/remember';
import { toughOnes } from './domain/review';
import { stuckOnes } from './domain/stuck';
import { recentWeeks, weeklyVolume } from './domain/week';
import { reportWeeks } from './domain/weekly';

const coachOf = remember((profile: Profile | null, levelLog: LevelEvent[]) => ({ profile, levelLog }));
/** Badges, asked for the same way everywhere so the answer is shared. */
export const badgesOf = (d: Pick<AppData, 'sessions' | 'settings' | 'profile' | 'levelLog'>) => computeBadges(d.sessions, d.settings.weeklyGoal, undefined, coachOf(d.profile, d.levelLog));

/** The slow calculations behind Progress and Goals, one small job each. */
export const prepare = (d: AppData): (() => void)[] => [
  () => void badgesOf(d),
  () => void bestsByExercise(d.sessions),
  () => void stuckOnes(d),
  () => void toughOnes(d),
  () => void achievements(d),
  () => void thenVsNow(d.sessions, 1, d.settings.levelKg, d.settings.units),
  () => void reportWeeks(d),
  () => void recentWeeks(d.sessions, d.settings.weeklyGoal, 12),
  () => void weeklyVolume(d.sessions, 12),
  () => void bodyWeeks(d.sessions, d.customExercises),
];

import { describe, expect, it } from 'vitest';
import type { Session } from '../src/domain/types';
import { weekStreak, bestStreak } from '../src/domain/streak';
import { isRepPB, countPBs, lastResult } from '../src/domain/records';
import { computeBadges } from '../src/domain/badges';
import { weekKey, thisWeekCount } from '../src/domain/week';
import { migrate, SCHEMA_VERSION } from '../src/store/migrations';

const DAY = 86_400_000;
// Wednesday 2026-12-02 12:00 local
const NOW = new Date(2026, 11, 2, 12).getTime();

let n = 0;
function s(at: number, sets: { reps: number; weight: number; goodForm?: boolean }[] = [], goal?: number): Session {
  return {
    id: String(n++),
    routineId: 'r',
    routineName: 'A',
    startedAt: at - 3600_000,
    finishedAt: at,
    cursor: 0,
    goal,
    exercises: [{ exerciseId: 'squat', name: 'Squat', targetSets: 3, targetReps: 10, targetWeight: 20, sets: sets.map((x) => ({ goodForm: true, at, ...x })) }],
  };
}
/** 3 sessions in the week that is `w` weeks before NOW (Mon, Wed, Fri). */
const fullWeek = (w: number) => {
  const mon = new Date(2026, 10, 30 - 7 * w, 10).getTime();
  return [s(mon), s(mon + 2 * DAY), s(mon + 4 * DAY)];
};

describe('weeks', () => {
  it('uses Monday-start weeks', () => {
    expect(weekKey(NOW)).toBe('2026-11-30');
    expect(weekKey(new Date(2026, 10, 29, 23).getTime())).toBe('2026-11-23'); // Sunday
  });
  it('counts this week', () => {
    expect(thisWeekCount([...fullWeek(0), ...fullWeek(1)], NOW)).toBe(3); // all three fall in this Mon–Sun week
  });
});

describe('streak', () => {
  it('rest days and an unfinished current week never break the streak', () => {
    const data = [...fullWeek(1), ...fullWeek(2), ...fullWeek(3)];
    expect(weekStreak(data, 3, NOW)).toBe(3); // 0 workouts so far this week: still 3
  });
  it('current week adds once the goal is met', () => {
    const data = [...fullWeek(0), ...fullWeek(1)];
    expect(weekStreak(data, 3, NOW + 3 * DAY)).toBe(2);
  });
  it('a missed finished week ends the streak', () => {
    const data = [...fullWeek(1), ...fullWeek(3)];
    expect(weekStreak(data, 3, NOW)).toBe(1);
  });
  it('raising the goal later does not rewrite past weeks', () => {
    const data = [...fullWeek(1), ...fullWeek(2)].map((x) => ({ ...x, goal: 3 }));
    expect(weekStreak(data, 5, NOW)).toBe(2);
  });
  it('best streak', () => {
    const data = [...fullWeek(1), ...fullWeek(3), ...fullWeek(4), ...fullWeek(5)];
    expect(bestStreak(data, 3, NOW)).toBe(3);
  });
});

describe('personal bests', () => {
  const hist = [{ reps: 10, weight: 20, goodForm: true, at: 0 }];
  it('beats reps at same weight with good form', () => {
    expect(isRepPB(hist, { reps: 11, weight: 20, goodForm: true, at: 1 })).toBe(true);
  });
  it('ignores sets without good form', () => {
    expect(isRepPB(hist, { reps: 15, weight: 20, goodForm: false, at: 1 })).toBe(false);
    expect(isRepPB([{ reps: 20, weight: 20, goodForm: false, at: 0 }, ...hist], { reps: 12, weight: 20, goodForm: true, at: 1 })).toBe(true);
  });
  it('counts heavier weight with more reps than any heavier-or-equal set', () => {
    expect(isRepPB(hist, { reps: 5, weight: 25, goodForm: true, at: 1 })).toBe(true);
    expect(isRepPB(hist, { reps: 10, weight: 20, goodForm: true, at: 1 })).toBe(false);
  });
  it('first ever set is not a "beat"', () => {
    expect(isRepPB([], { reps: 10, weight: 20, goodForm: true, at: 1 })).toBe(false);
  });
  it('counts across history and finds last result', () => {
    const data = [s(NOW - 2 * DAY, [{ reps: 10, weight: 20 }]), s(NOW - DAY, [{ reps: 12, weight: 20 }])];
    expect(countPBs(data)).toBe(1);
    expect(lastResult(data, 'squat')![0].reps).toBe(12);
  });
});

describe('badges', () => {
  it('awards first workout and 4 good weeks', () => {
    const data = [1, 2, 3, 4].flatMap(fullWeek);
    const b = Object.fromEntries(computeBadges(data, 3, NOW).map((x) => [x.id, x.earned]));
    expect(b.first).toBe(true);
    expect(b.steady).toBe(true);
    expect(b.solid).toBe(false);
    expect(b.w10).toBe(true);
    expect(b.comeback).toBe(false);
  });
  it('comeback after a missed week', () => {
    const data = [...fullWeek(1), ...fullWeek(3)];
    const b = Object.fromEntries(computeBadges(data, 3, NOW).map((x) => [x.id, x.earned]));
    expect(b.comeback).toBe(true);
  });
});

describe('migrations', () => {
  it('upgrades unversioned data without losing history', () => {
    const old = { routines: [{ id: 'x', name: 'A', exercises: [] }], sessions: [s(NOW)], settings: { theme: 'ember' } };
    const d = migrate(old);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.sessions).toHaveLength(1);
    expect(d.routines[0].name).toBe('A');
    expect(d.settings.theme).toBe('ember');
    expect(d.settings.weeklyGoal).toBe(3);
  });
  it('handles empty/garbage', () => {
    expect(migrate(null).routines).toEqual([]);
    expect(migrate('nope').settings.weeklyGoal).toBe(3);
  });
});

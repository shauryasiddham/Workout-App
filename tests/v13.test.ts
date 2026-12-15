import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {} }));
import { migrate, emptyData, SCHEMA_VERSION } from '../src/store/migrations';
import { goalProgress, newlyReached, nextGoal, rangeTopped } from '../src/domain/goals';
import { fmtLoad, fmtReps, fromLevel, toLevel } from '../src/domain/load';
import { stepHistory, todayRings, weekStrip, morningsThisWeek, isWorkoutDay } from '../src/domain/daily';
import { achievements } from '../src/domain/achievements';
import { dayKey } from '../src/domain/week';
import { useStore } from '../src/store/store';
import type { AppData, Goal, Session } from '../src/domain/types';

const set = (reps: number, weight: number, goodForm = true, at = 1) => ({ reps, weight, goodForm, at });
const sess = (id: string, exerciseId: string, sets: ReturnType<typeof set>[], at = Date.now()): Session => ({
  id, routineId: 'r', routineName: 'A', startedAt: at - 1000, finishedAt: at, cursor: 0,
  exercises: [{ exerciseId, name: exerciseId, targetSets: 3, targetReps: 8, targetRepsMax: 12, targetWeight: 15, load: 'level', sets }],
});
const goal = (p: Partial<Goal> = {}): Goal => ({ id: 'g', exerciseId: 'chest-press', name: 'Chest Press', reps: 15, weight: 15, load: 'level', createdAt: 0, ...p });

describe('schema v4', () => {
  it('migrates v3 data and offers a fresh start once', () => {
    const d = migrate({ ...emptyData(), schemaVersion: 3, routines: [{ id: 'x', name: 'X', exercises: [] }], daily: undefined, goals: undefined, settings: { theme: 'ocean' } } as any);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.freshStartOffered).toBe(false);
    expect(d.goals).toEqual([]);
    expect(d.daily).toEqual({});
    expect(d.settings.stepGoal).toBe(5000);
    expect(d.settings.levelKg).toBe(5);
    expect(d.settings.workoutDays).toEqual([]);
    expect(d.settings.theme).toBe('ocean');
    expect(emptyData().freshStartOffered).toBe(true);
  });
});

describe('load', () => {
  it('levels ↔ kg', () => {
    expect(fromLevel(3, 5)).toBe(15);
    expect(toLevel(15, 5)).toBe(3);
    expect(fmtLoad(15, 'level', 5, 'kg')).toBe('Level 3');
    expect(fmtLoad(12.5, 'kg', 5, 'kg')).toBe('12.5 kg');
    expect(fmtLoad(0, 'kg', 5, 'kg')).toBe('');
    expect(fmtReps(8, 12)).toBe('8–12');
    expect(fmtReps(10)).toBe('10');
  });
});

describe('goals', () => {
  it('counts only clean sets at the goal weight or more', () => {
    const s = [sess('a', 'chest-press', [set(12, 15), set(16, 10), set(15, 15, false)])];
    const p = goalProgress(goal(), s, []);
    expect(p.best).toBe(12);
    expect(p.reached).toBe(false);
    expect(p.pct).toBeCloseTo(0.8);
    expect(goalProgress(goal(), s, [{ exerciseId: 'chest-press', set: set(15, 20, true, 5) }])).toMatchObject({ reached: true, reachedAt: 5 });
    expect(newlyReached([goal(), goal({ id: 'h', achievedAt: 1 })], [sess('b', 'chest-press', [set(15, 15)])], []).map((g) => g.id)).toEqual(['g']);
  });
  it('a goal can target another exercise (incline push-ups → push-up)', () => {
    const g = goal({ exerciseId: 'push-up', reps: 1, weight: 0, load: 'kg' });
    expect(goalProgress(g, [sess('a', 'incline-push-up', [set(5, 0)])], []).reached).toBe(false);
    expect(goalProgress(g, [], [{ exerciseId: 'push-up', set: set(1, 0) }]).reached).toBe(true);
  });
  it('suggests the next goal', () => {
    expect(nextGoal(goal(), 5)).toEqual({ reps: 15, weight: 20 });
    expect(nextGoal(goal({ load: 'kg', weight: 5 }), 5)).toEqual({ reps: 15, weight: 7.5 });
    expect(nextGoal(goal({ load: 'kg', weight: 0, reps: 1 }), 5)).toEqual({ reps: 3, weight: 0 });
  });
  it('rep range topped', () => {
    expect(rangeTopped([set(12, 15), set(12, 15), set(13, 15)], 3, 12)).toBe(true);
    expect(rangeTopped([set(12, 15), set(11, 15), set(12, 15)], 3, 12)).toBe(false);
    expect(rangeTopped([set(12, 15), set(12, 15, false), set(12, 15)], 3, 12)).toBe(false);
    expect(rangeTopped([set(12, 15)], 3)).toBe(false);
  });
});

describe('daily', () => {
  const tue = new Date(2026, 11, 15, 9).getTime(); // a Tuesday
  const base = (): AppData => ({ ...emptyData(), settings: { ...emptyData().settings, workoutDays: [0, 2, 4] } });
  it('rings honour the schedule', () => {
    const d = base();
    expect(isWorkoutDay([0, 2, 4], tue)).toBe(true);
    expect(isWorkoutDay([0, 2, 4], tue + 86_400_000)).toBe(false);
    expect(isWorkoutDay([], tue + 86_400_000)).toBe(true);
    d.daily[dayKey(tue)] = { steps: 5200, morningAt: tue };
    const r = todayRings(d, tue);
    expect(r.steps).toEqual({ value: 5200, goal: 5000, done: true });
    expect(r.morning.done).toBe(true);
    expect(r.workout).toEqual({ scheduled: true, done: false, anyDay: false });
    d.sessions = [sess('a', 'x', [], tue)];
    expect(todayRings(d, tue).workout.done).toBe(true);
  });
  it('week strip is Monday–Sunday with planned days', () => {
    const d = base();
    d.sessions = [sess('a', 'x', [], tue)];
    const w = weekStrip(d, tue);
    expect(w).toHaveLength(7);
    expect(new Date(w[0].t).getDay()).toBe(1);
    expect(w.filter((x) => x.scheduled).map((x) => new Date(x.t).getDay())).toEqual([2, 4, 0]);
    expect(w[1]).toMatchObject({ today: true, workedOut: true });
    expect(w[2].future).toBe(true);
  });
  it('step history and mornings', () => {
    const d = base();
    d.daily[dayKey(tue)] = { steps: 3000, morningAt: tue };
    d.daily[dayKey(tue - 86_400_000)] = { morningAt: tue - 86_400_000 };
    const h = stepHistory(d.daily, 30, tue);
    expect(h).toHaveLength(30);
    expect(h[29].steps).toBe(3000);
    expect(morningsThisWeek(d.daily, tue)).toBe(2);
  });
});

describe('achievements', () => {
  it('collects goals, bests, steps and mornings', () => {
    const d = emptyData();
    const t0 = new Date(2026, 10, 1, 12).getTime();
    for (let i = 0; i < 7; i++) d.daily[dayKey(t0 + i * 86_400_000)] = { steps: i === 3 ? 10_500 : 5_100, morningAt: t0 + i * 86_400_000 };
    d.goals = [goal({ achievedAt: t0 })];
    d.sessions = [sess('a', 'chest-press', [set(10, 15)], t0), sess('b', 'chest-press', [set(12, 15, true, t0 + 5)], t0 + 10)];
    const ids = achievements(d).map((a) => a.id);
    for (const id of ['goal:g', 'first-workout', 'steps-first', 'steps-10k', 'steps-7', 'morning-first', 'morning-week']) expect(ids).toContain(id);
    expect(ids.filter((i) => i.startsWith('pb:'))).toHaveLength(1);
  });
});

describe('store', () => {
  it('start fresh wipes data, keeps style, and can be undone', () => {
    const st = () => useStore.getState();
    st().saveRoutine({ id: 'r1', name: 'Old', exercises: [] });
    st().updateSettings({ theme: 'ember' });
    st().addGoal({ exerciseId: 'squat', name: 'Squat', reps: 15, weight: 5, load: 'kg' });
    st().startFresh();
    expect(st().data.routines).toEqual([]);
    expect(st().data.goals).toEqual([]);
    expect(st().data.settings.theme).toBe('ember');
    expect(st().data.freshStartOffered).toBe(true);
    st().undo();
    expect(st().data.routines).toHaveLength(1);
    st().startFresh();
  });
  it('steps, morning, schedule, goals through a workout', () => {
    const st = () => useStore.getState();
    st().setSteps(4000);
    st().setSteps(5200);
    expect(st().data.daily[dayKey(Date.now())].steps).toBe(5200);
    st().saveMorning([{ id: 'm', name: 'Arm Swings', seconds: 45, tips: [] }]);
    st().completeMorning();
    expect(st().data.daily[dayKey(Date.now())].morningAt).toBeTruthy();
    st().setWorkoutDays([4, 0, 2, 2]);
    expect(st().data.settings.workoutDays).toEqual([0, 2, 4]);
    expect(st().data.settings.weeklyGoal).toBe(3);

    st().saveRoutine({ id: 'r', name: 'Mine', exercises: [{ id: 'e', exerciseId: 'chest-press', name: 'Chest Press Machine', tips: [], sets: 3, reps: 8, repsMax: 12, weight: 10, load: 'level' }] });
    const gid = st().addGoal({ exerciseId: 'chest-press', name: 'Chest Press', reps: 15, weight: 15, load: 'level' });
    st().startWorkout('r');
    expect(st().data.active!.exercises[0]).toMatchObject({ targetRepsMax: 12, load: 'level' });
    st().logSet(0, set(15, 15, true, Date.now()));
    st().finishWorkout();
    expect(st().coachResult!.goalsReached).toEqual([gid]);
    expect(st().data.goals.find((g) => g.id === gid)!.achievedAt).toBeTruthy();

    const pid = st().addGoal({ exerciseId: 'push-up', name: 'Push-up', reps: 1, weight: 0, load: 'kg' });
    expect(st().logAttempt('push-up', set(0, 0, true, Date.now()))).toEqual([]);
    expect(st().logAttempt('push-up', set(1, 0, true, Date.now())).map((g) => g.id)).toEqual([pid]);
    expect(st().goalFlash?.goalId).toBe(pid);
  });
});

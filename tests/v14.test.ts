import { describe, expect, it, vi, beforeEach } from 'vitest';

const store = new Map<string, unknown>();
vi.mock('idb-keyval', () => ({
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown) => void store.set(k, v),
}));

import { migrate, emptyData, SCHEMA_VERSION } from '../src/store/migrations';
import { load, saveSoon, flush } from '../src/store/persist';
import { ageFrom, currentWeight, fromDisplayWeight, hrZones, maxHr, morningCalories, stepCalories, toDisplayWeight, weeklyCalories, weightSeries, weightTrend, workoutCalories } from '../src/domain/body';
import { useStore } from '../src/store/store';
import { dayKey } from '../src/domain/week';
import type { AppData, Session } from '../src/domain/types';

const DAY = 86_400_000;

describe('schema v5', () => {
  it('keeps everything and moves the old coach bodyweight into the weight log', () => {
    const v4 = { ...emptyData(), schemaVersion: 4, body: undefined, profile: { gear: [], goals: [], paths: { pull: 0, push: 0, legs: 0, core: 0 }, sessionMinutes: 25, bodyweight: 72, coach: true }, sessions: [{ id: 's' }], routines: [{ id: 'r', name: 'R', exercises: [] }] } as any;
    const d = migrate(v4);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(5);
    expect(d.sessions).toHaveLength(1);
    expect(d.routines).toHaveLength(1);
    expect(d.body.weights.map((w) => w.kg)).toEqual([72]);
  });
  it('starts with an empty body for new installs', () => {
    expect(emptyData().body).toEqual({ weights: [] });
    expect(migrate({ ...emptyData(), schemaVersion: 4, body: undefined } as any).body.weights).toEqual([]);
  });
});

describe('body estimates', () => {
  it('heart-rate zones use 208 − 0.7 × age', () => {
    expect(maxHr(30)).toBe(187);
    const z = hrZones(30);
    expect(z).toHaveLength(5);
    expect(z[1]).toMatchObject({ zone: 2, name: 'Steady', lo: 112, hi: 131 });
    expect(z[4].hi).toBe(187);
  });
  it('age from birth year', () => {
    const now = new Date(2026, 5, 1).getTime();
    expect(ageFrom(1996, now)).toBe(30);
    expect(ageFrom(undefined, now)).toBeUndefined();
  });
  it('calories: MET × kg × hours', () => {
    const s: Session = { id: 'a', routineId: 'r', routineName: 'A', startedAt: 0, finishedAt: 60 * 60000, cursor: 0, exercises: [{ exerciseId: 'x', name: 'x', targetSets: 3, targetReps: 10, targetWeight: 0, sets: Array.from({ length: 11 }, (_, i) => ({ reps: 10, weight: 0, goodForm: true, at: (i + 1) * 5 * 60000 })) }] };
    expect(workoutCalories(s, 70)).toBe(350); // MET 5, 70 kg, 1 h
    expect(morningCalories(6, 70)).toBe(18); // 2.5 × 70 × 0.1
    expect(stepCalories(10_000, 70)).toBe(350);
  });
  it('caps very long sessions', () => {
    const s: Session = { id: 'a', routineId: 'r', routineName: 'A', startedAt: 0, finishedAt: 10 * 3600_000, cursor: 0, exercises: [{ exerciseId: 'x', name: 'x', targetSets: 3, targetReps: 10, targetWeight: 0, sets: Array.from({ length: 74 }, (_, i) => ({ reps: 10, weight: 0, goodForm: true, at: (i + 1) * 8 * 60000 })) }] };
    expect(workoutCalories(s, 60)).toBe(Math.round(5 * 60 * 2.5));
  });
  it('weekly calories add workouts, mornings and steps', () => {
    const now = new Date(2026, 11, 16, 12).getTime(); // Wed
    const d = { ...emptyData(), morning: [{ id: 'm', name: 'M', seconds: 360, tips: [] }], daily: { [dayKey(now)]: { steps: 5000, morningAt: now } }, sessions: [] } as AppData;
    const w = weeklyCalories(d, 70, 4, now);
    expect(w).toHaveLength(4);
    expect(w[3]).toMatchObject({ steps: 175, morning: 18, workouts: 0, total: 193 });
    expect(w[0].total).toBe(0);
  });
  it('weight series, trend and unit conversion', () => {
    const body = { weights: [{ at: Date.UTC(2026, 9, 1), kg: 80 }, { at: Date.UTC(2026, 10, 1), kg: 78.8 }] };
    expect(currentWeight(body)).toBe(78.8);
    expect(weightSeries(body).map((p) => p.y)).toEqual([80, 78.8]);
    expect(weightTrend(body, 'kg')).toMatch(/^Down 1\.2 kg since/);
    expect(weightTrend({ weights: [{ at: 1, kg: 80 }, { at: 2, kg: 80.2 }] }, 'kg')).toMatch(/^About the same/);
    expect(toDisplayWeight(100, 'lb')).toBe(220.5);
    expect(fromDisplayWeight(220.462, 'lb')).toBe(100);
  });
});

describe('store: rest and weight', () => {
  beforeEach(() => {
    useStore.setState({ data: emptyData(), past: [], ready: true });
  });
  it('copies per-exercise rest into the workout and can save a new one', () => {
    const { saveRoutine, startWorkout, setExerciseRest } = useStore.getState();
    saveRoutine({ id: 'r1', name: 'A', exercises: [{ id: 'e1', exerciseId: 'squat', name: 'Squat', tips: [], sets: 3, reps: 10, weight: 0, restSeconds: 45 }, { id: 'e2', exerciseId: 'plank', name: 'Plank', tips: [], sets: 3, reps: 30, weight: 0 }] });
    startWorkout('r1');
    let a = useStore.getState().data.active!;
    expect(a.exercises[0].restSeconds).toBe(45);
    expect(a.exercises[1].restSeconds).toBeUndefined(); // uses settings.restSeconds
    setExerciseRest('r1', 'plank', 20);
    a = useStore.getState().data.active!;
    expect(a.exercises[1].restSeconds).toBe(20);
    expect(useStore.getState().data.routines[0].exercises[1].restSeconds).toBe(20);
  });
  it('allows rest settings below a minute', () => {
    useStore.getState().updateSettings({ restSeconds: 15 });
    expect(useStore.getState().data.settings.restSeconds).toBe(15);
  });
  it('logs one weight per day and keeps the coach bodyweight in sync', () => {
    const { logWeight } = useStore.getState();
    useStore.setState({ data: { ...emptyData(), profile: { gear: [], goals: [], paths: { pull: 0, push: 0, legs: 0, core: 0 }, sessionMinutes: 25, coach: false } } });
    const t = new Date(2026, 11, 1, 9).getTime();
    logWeight(80, t);
    logWeight(79.5, t + 3600_000);
    logWeight(79, t + 2 * DAY);
    const d = useStore.getState().data;
    expect(d.body.weights.map((w) => w.kg)).toEqual([79.5, 79]);
    expect(d.profile!.bodyweight).toBe(79);
  });
});

describe('persistence', () => {
  it('falls back to the backup copy when the main record is broken', async () => {
    store.clear();
    const d = { ...emptyData(), routines: [{ id: 'r', name: 'Kept', exercises: [] }] };
    saveSoon(d);
    await flush();
    expect(store.get('steady-data-backup')).toBeTruthy();
    store.set('steady-data', 'garbage');
    const back = await load();
    expect(back.ok && back.data.routines[0].name).toBe('Kept');
  });
});

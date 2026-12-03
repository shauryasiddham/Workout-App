import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {} }));
import { LIBRARY, EQUIPMENT, MUSCLES } from '../src/domain/library';
import { parseNumber } from '../src/domain/number';
import { estimatedMax, exerciseSeries } from '../src/domain/records';
import { weeklyVolume, trainingDays } from '../src/domain/week';
import { migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { useStore } from '../src/store/store';
import type { Session } from '../src/domain/types';

const NOW = new Date(2026, 11, 2, 12).getTime();
const DAY = 86_400_000;
const sess = (at: number, sets: { reps: number; weight: number; goodForm?: boolean }[], kind?: 'time'): Session => ({
  id: String(at), routineId: 'r', routineName: 'A', startedAt: at - 3600_000, finishedAt: at, cursor: 0,
  exercises: [{ exerciseId: 'squat', name: 'Squat', targetSets: 3, targetReps: 10, targetWeight: 0, kind, sets: sets.map((s) => ({ goodForm: true, at, ...s })) }],
});

describe('library', () => {
  it('has 100+ exercises with unique ids, tips, equipment and muscle', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(100);
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    for (const e of LIBRARY) {
      expect(e.tips.length, e.id).toBeGreaterThanOrEqual(2);
      expect(EQUIPMENT.some((x) => x.id === e.equipment), e.id).toBe(true);
      expect(MUSCLES.some((x) => x.id === e.muscle), e.id).toBe(true);
    }
    expect(LIBRARY.filter((e) => e.equipment === 'none').length).toBeGreaterThanOrEqual(30);
  });
  it('keeps every v1.0 exercise id so history still matches', () => {
    const old = 'squat goblet-squat deadlift rdl lunge split-squat hip-thrust glute-bridge calf-raise leg-press bench-press db-bench incline-db push-up ohp db-shoulder lateral-raise pull-up lat-pulldown barbell-row db-row cable-row face-pull bicep-curl hammer-curl triceps-pushdown dips plank dead-bug kb-swing'.split(' ');
    for (const id of old) expect(LIBRARY.some((e) => e.id === id), id).toBe(true);
  });
});

describe('number entry', () => {
  it('parses commas, dots and empties', () => {
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber(' 20 ')).toBe(20);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('.')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });
});

describe('charts data', () => {
  it('estimated max (Epley)', () => {
    expect(estimatedMax(1, 100)).toBe(100);
    expect(estimatedMax(10, 60)).toBe(80);
    expect(estimatedMax(10, 0)).toBe(0);
  });
  it('exercise series uses good-form sets only', () => {
    const data = [sess(NOW - 2 * DAY, [{ reps: 10, weight: 20 }, { reps: 15, weight: 30, goodForm: false }]), sess(NOW, [{ reps: 8, weight: 25 }])];
    const s = exerciseSeries(data, 'squat');
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ heaviest: 20, bestReps: 10 });
    expect(s[1].heaviest).toBe(25);
  });
  it('weekly volume ignores timed exercises, counts sets', () => {
    const v = weeklyVolume([sess(NOW, [{ reps: 10, weight: 20 }]), sess(NOW - DAY, [{ reps: 30, weight: 10 }], 'time')], 2, NOW);
    expect(v[1]).toMatchObject({ volume: 200, sets: 2 });
    expect(v[0].volume).toBe(0);
  });
  it('training days', () => {
    const m = trainingDays([sess(NOW, []), sess(NOW + 1000, []), sess(NOW - DAY, [])]);
    expect([...m.values()].sort()).toEqual([1, 2]);
  });
});

describe('schema v2', () => {
  it('migrates v1 data, keeping history', () => {
    const d = migrate({ schemaVersion: 1, routines: [{ id: 'x', name: 'A', exercises: [] }], sessions: [sess(NOW, [])], settings: { theme: 'ocean' } });
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(2);
    expect(d.customExercises).toEqual([]);
    expect(d.drafts).toEqual({});
    expect(d.sessions).toHaveLength(1);
    expect(d.settings.theme).toBe('ocean');
  });
});

describe('live routine editing', () => {
  it('autosaves edits, merges rapid typing into one undo step', () => {
    const st = useStore.getState();
    st.ensureRoutine({ id: 'e1', name: 'Workout A', exercises: [] });
    for (const name of ['L', 'Le', 'Leg', 'Legs']) useStore.getState().editRoutine('e1', (r) => ({ ...r, name }), 'Renamed routine');
    expect(useStore.getState().data.routines.find((r) => r.id === 'e1')!.name).toBe('Legs');
    useStore.getState().undo();
    expect(useStore.getState().data.routines.find((r) => r.id === 'e1')!.name).toBe('Workout A');
  });
  it('drafts survive and undo does not wipe them', () => {
    useStore.getState().setDraft('custom:e1', { name: 'Sled push' });
    useStore.getState().editRoutine('e1', (r) => ({ ...r, name: 'X' }), 'Other');
    useStore.getState().undo();
    expect(useStore.getState().data.drafts['custom:e1'].name).toBe('Sled push');
  });
});

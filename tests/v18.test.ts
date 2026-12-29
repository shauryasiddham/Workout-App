import { beforeEach, describe, expect, it } from 'vitest';
import { badgesOf } from '../src/prepare';
import { plannedOn, todayRings, weekStrip } from '../src/domain/daily';
import { changedTargets, otherDays, realRest, usualMeal } from '../src/domain/habits';
import { findExercise } from '../src/domain/library';
import { isStretch, stretchOf } from '../src/domain/muscles';
import { achievements } from '../src/domain/achievements';
import { bestsByExercise } from '../src/domain/records';
import { restKey, restOffer, trainedLately } from '../src/domain/restDay';
import { weekStreak } from '../src/domain/streak';
import { forgotten, leftovers, missed, suggestion } from '../src/domain/tidy';
import { dayKey, thisWeekCount } from '../src/domain/week';
import { emptyData, migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { readyRoutines, useStore } from '../src/store/store';
import type { AppData, Meal, Session } from '../src/domain/types';
import { NOW, sample } from './helperData';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const s = () => useStore.getState();
const fresh = (d: AppData) => useStore.setState({ data: d, past: [], toast: null, ready: true });
/** A finished workout on a day, with sets `gap` seconds apart. */
const did = (d: AppData, routine: string, at: number, o: { sets?: number; weight?: number; gap?: number } = {}): Session => {
  const r = d.routines.find((x) => x.id === routine)!;
  return {
    id: `w${at}`, routineId: r.id, routineName: r.name, startedAt: at, finishedAt: at + HOUR, cursor: 0,
    exercises: r.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, targetSets: e.sets, targetReps: e.reps, targetWeight: e.weight, kind: e.kind, sets: Array.from({ length: o.sets ?? 3 }, (_, i) => ({ reps: 8, weight: o.weight ?? 0, goodForm: true, at: at + i * (o.gap ?? 114) * 1000 })) })),
  };
};

describe('rest days', () => {
  beforeEach(() => fresh({ ...sample(), sessions: [] }));

  it('a finished stretch changes nothing that counts workouts', () => {
    const d = { ...sample(), settings: { ...sample().settings, workoutDays: [] } };
    fresh(d);
    const count = (x: AppData) => JSON.stringify([thisWeekCount(x.sessions), weekStreak(x.sessions, 3), badgesOf(x), bestsByExercise(x.sessions), x.nextRoutineIndex, x.goals, x.levelLog, achievements(x)]);
    const before = count(s().data);
    s().startRest({ id: 'x', name: 'Easy stretch', rest: true, exercises: [{ id: 'a', exerciseId: 'st-pigeon', name: 'Pigeon', tips: [], sets: 1, reps: 30, weight: 0, kind: 'time' }] });
    expect(s().data.active!.rest).toBe(true);
    s().logSet(0, { reps: 30, weight: 0, goodForm: true, at: Date.now() });
    const done = s().finishWorkout()!;
    expect(done.rest).toBe(true);
    expect(s().data.active).toBeNull();
    expect(s().data.restLog).toHaveLength(1);
    expect(s().data.sessions).toHaveLength(d.sessions.length);
    expect(count(s().data)).toBe(before);
    expect(weekStrip(s().data).find((x) => x.today)!.stretched).toBe(true);
  });

  it('rest routines stay out of the rotation and are offered instead of the automatic one', () => {
    const d = sample();
    d.routines[1] = { ...d.routines[1], rest: true };
    expect(readyRoutines(d.routines).map((r) => r.id)).toEqual(['push', 'legs', 'fa', 'fb']);
    const thursday = NOW + DAY;
    expect(restOffer(d, NOW)).toBeNull(); // Wednesday is a workout day
    expect(restOffer(d, thursday)!.routine.id).toBe('pull');
    expect(restOffer(d, thursday)!.own).toBe(true);
  });

  it('puts together a stretch for what you trained, about 10 minutes', () => {
    const d = sample();
    d.sessions = [did(d, 'legs', NOW)];
    const offer = restOffer(d, NOW + DAY)!;
    expect(offer.own).toBe(false);
    expect(trainedLately(d, NOW + DAY)).toContain('quads');
    const hit = new Set(offer.routine.exercises.flatMap((e) => stretchOf(e.exerciseId)));
    for (const m of ['quads', 'hams', 'calves'] as const) expect(hit.has(m), m).toBe(true);
    const seconds = offer.routine.exercises.reduce((n, e) => n + e.sets * (e.reps + 10), 0);
    expect(seconds / 60).toBeGreaterThan(5);
    expect(seconds / 60).toBeLessThan(13);
    expect(offer.routine.exercises.every((e) => isStretch(e.exerciseId))).toBe(true);
  });

  it('without fixed days it comes the day after training, and "not today" is respected', () => {
    const d = sample();
    d.settings = { ...d.settings, workoutDays: [] };
    d.sessions = [did(d, 'push', NOW)];
    expect(restOffer(d, NOW + DAY)).not.toBeNull();
    expect(restOffer(d, NOW + 3 * DAY)).toBeNull();
    expect(restOffer({ ...d, quiet: [restKey(NOW + DAY)] }, NOW + DAY)).toBeNull();
  });

  it('a one-off move changes just those days', () => {
    const d = { ...sample(), moved: { [dayKey(NOW)]: 'off', [dayKey(NOW + DAY)]: 'on' } } as AppData;
    expect(plannedOn(d, NOW)).toBe(false);
    expect(plannedOn(d, NOW + DAY)).toBe(true);
    expect(plannedOn(d, NOW + 7 * DAY)).toBe(true);
    expect(plannedOn(d, NOW + 8 * DAY)).toBe(false);
    expect(todayRings(d, NOW).workout.scheduled).toBe(false);
  });
});

describe('data from earlier versions', () => {
  it('opens unchanged, with the new parts empty', () => {
    const { restLog: _a, moved: _b, asked: _c, quiet: _d, ...old } = sample();
    const { suggest: _e, ...settings } = old.settings;
    const v8 = { ...old, settings, schemaVersion: 8 };
    const now = migrate(JSON.parse(JSON.stringify(v8)));
    expect(now.schemaVersion).toBe(SCHEMA_VERSION);
    expect(now).toMatchObject(JSON.parse(JSON.stringify({ ...v8, schemaVersion: SCHEMA_VERSION })));
    expect([now.restLog, now.moved, now.asked, now.quiet, now.settings.suggest]).toEqual([[], {}, [], [], true]);
  });
});

describe('habits', () => {
  const meal = (ago: number, text: string, hour = 10): Meal => {
    const at = new Date(NOW - ago * DAY).setHours(hour, 0, 0, 0);
    return { id: `${ago}${text}`, day: dayKey(at), at, slot: 'breakfast', text, amount: 2, groups: ['grains'] };
  };

  it('offers your usual meal only when it is usual, at the usual time, and not logged yet', () => {
    const three = [meal(5, 'Poha'), meal(3, 'poha'), meal(1, 'Poha'), meal(2, 'Eggs')];
    expect(usualMeal({ meals: three }, NOW)!.text).toBe('Poha');
    expect(usualMeal({ meals: three.slice(1) }, NOW)).toBeNull();
    expect(usualMeal({ meals: [...three, meal(0, 'Toast')] }, NOW)).toBeNull();
    expect(usualMeal({ meals: [5, 3, 1].map((x) => meal(x, 'Poha', 5)) }, NOW)).toBeNull();
    expect(usualMeal({ meals: [50, 45, 40].map((x) => meal(x, 'Poha')) }, NOW)).toBeNull();
  });

  it('notices when your days have shifted for 4 weeks, and only then', () => {
    const d = sample(); // plans Mon, Wed, Fri; trains Tue, Thu, Sat
    const monday = NOW - 2 * DAY;
    const weeks = (n: number, days: number[]) => Array.from({ length: n }, (_, w) => days.map((x) => did(d, 'push', monday - (n - w) * 7 * DAY + x * DAY))).flat();
    const moved = otherDays({ ...d, sessions: weeks(4, [1, 3, 5]) }, NOW)!;
    expect(moved.does).toEqual({ kind: 'days', days: [2, 4, 6] });
    expect(otherDays({ ...d, sessions: weeks(3, [1, 3, 5]) }, NOW)).toBeNull();
    expect(otherDays({ ...d, sessions: weeks(4, [0, 2, 4]) }, NOW)).toBeNull();
    expect(otherDays({ ...d, sessions: weeks(4, [0, 2, 4, 5]) }, NOW)).toBeNull(); // an extra day is just an extra day
  });

  it('offers your real rest time after 3 workouts of the same pattern', () => {
    const d = sample(); // timer 90 s; sets 8 reps ≈ 24 s
    const at = (n: number, gap: number) => Array.from({ length: n }, (_, i) => did(d, 'push', NOW - (9 - i) * DAY, { gap }));
    expect(realRest({ ...d, sessions: at(3, 24 + 180) })!.does).toMatchObject({ kind: 'rest', seconds: 180 });
    expect(realRest({ ...d, sessions: at(2, 24 + 180) })).toBeNull();
    expect(realRest({ ...d, sessions: at(4, 24 + 100) })).toBeNull();
  });

  it('offers to save a change you make every time, but leaves the coach’s work alone', () => {
    const d = sample();
    const four = [3, 2, 1].map((x) => did(d, 'pull', NOW - x * DAY, { sets: 4 }));
    expect(changedTargets({ ...d, sessions: four })!.does).toMatchObject({ kind: 'target', routineId: 'pull', patch: { sets: 4 } });
    expect(changedTargets({ ...d, sessions: four.slice(1) })).toBeNull();
    expect(changedTargets({ ...d, routines: d.routines.map((r) => ({ ...r, coach: true })), sessions: four })).toBeNull();
    const heavier = [3, 2, 1].map((x) => did(d, 'pull', NOW - x * DAY, { weight: 20 }));
    expect(changedTargets({ ...d, sessions: heavier })!.does).toMatchObject({ patch: { weight: 20 } });
  });
});

describe('housekeeping', () => {
  it('offers a missed workout a free day this week, once', () => {
    const d = sample(); // Monday planned; last workout before it
    d.sessions = [did(d, 'push', NOW - 6 * DAY)];
    const m = missed(d, NOW)!;
    expect(m.does).toEqual({ kind: 'move', from: dayKey(NOW - 2 * DAY), to: dayKey(NOW + DAY) });
    expect(missed({ ...d, sessions: [...d.sessions, did(d, 'pull', NOW - DAY)] }, NOW)).toBeNull(); // made up on Tuesday
    expect(missed({ ...d, sessions: [...d.sessions, did(d, 'pull', NOW - 2 * DAY)] }, NOW)).toBeNull();
    expect(missed({ ...d, settings: { ...d.settings, workoutDays: [] } }, NOW)).toBeNull();
  });

  it('notices a workout left open for 3 hours', () => {
    const d = sample();
    const w = { ...did(d, 'push', NOW - 5 * HOUR), finishedAt: undefined };
    expect(forgotten({ ...d, active: w }, NOW)!.sets).toBe(12);
    expect(forgotten({ ...d, active: w }, NOW - 4 * HOUR)).toBeNull();
  });

  it('finds twins and empty routines, but not ones you just made', () => {
    const d = sample();
    const twin = { ...d.routines[0], id: 'p2', name: 'Push again' };
    expect(leftovers(d, NOW)).toBeNull();
    expect(leftovers({ ...d, routines: [...d.routines, twin] }, NOW)!.does).toEqual({ kind: 'remove', routineId: 'p2' });
    expect(leftovers({ ...d, routines: [...d.routines, { ...twin, createdAt: NOW - HOUR }] }, NOW)).toBeNull();
    expect(leftovers({ ...d, routines: [...d.routines, { ...twin, rest: true }] }, NOW)).toBeNull();
    expect(leftovers({ ...d, routines: [...d.routines, { id: 'e', name: 'Workout F', exercises: [] }] }, NOW)!.key).toBe('empty:e');
  });

  it('shows one at a time, never in a workout, never again after a no', () => {
    const d = sample();
    d.routines.push({ id: 'e', name: 'Workout F', exercises: [] }, { id: 'e2', name: 'Workout G', exercises: [] });
    d.settings = { ...d.settings, workoutDays: [] };
    d.freshStartOffered = true;
    fresh(d);
    const now = Date.now();
    expect(suggestion(s().data, now)!.key).toBe('empty:e');
    expect(suggestion({ ...s().data, active: d.sessions[0] }, now)).toBeNull();
    expect(suggestion({ ...s().data, settings: { ...d.settings, suggest: false } }, now)).toBeNull();
    s().hush('empty:e');
    expect(suggestion(s().data, now)).toBeNull(); // enough for today
    const tomorrow = { ...s().data, quiet: s().data.quiet.filter((k) => !k.startsWith('answered:')) };
    expect(suggestion(tomorrow, now)!.key).toBe('empty:e2');
    fresh(tomorrow);
    s().accept(suggestion(tomorrow, now)!);
    expect(s().data.routines.some((r) => r.id === 'e2')).toBe(false);
    s().undo();
    expect(s().data.routines.some((r) => r.id === 'e2')).toBe(true);
    expect(s().data.quiet).toContain('empty:e2'); // undone, but not asked again
  });
});

describe('one undo for a whole request', () => {
  it('puts everything back', async () => {
    const { understand } = await import('../src/domain/helper/understand');
    fresh(sample());
    const before = JSON.stringify(s().data);
    const r = understand('make a full body stretch for my rest days, set rest to 60 seconds and delete legs and I weigh 70 kg', s().data);
    expect(r.kind).toBe('do');
    if (r.kind !== 'do') return;
    expect(r.confirm).toMatch(/Delete Legs/);
    s().runAsk('Ask', () => r.data, r.guard);
    expect(s().data.routines.find((x) => x.id === 'legs')).toBeUndefined();
    expect(s().data.settings.restSeconds).toBe(60);
    s().undo();
    expect(JSON.stringify(s().data)).toBe(before);
    expect(findExercise('st-pigeon')).toBeTruthy();
  });
});

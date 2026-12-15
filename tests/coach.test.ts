import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {} }));
import { canDo, needsText, type Gear } from '../src/domain/gear';
import { findExercise, LIBRARY } from '../src/domain/library';
import { PATHS, pathById, pathStatus, passes, struggled, resolveLevel, nextLevelIndex } from '../src/domain/paths';
import { checkLevelUps, editedByHand, placement, planSessions } from '../src/domain/coach';
import { playerLevel, totalXp } from '../src/domain/xp';
import { computeBadges } from '../src/domain/badges';
import { migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { useStore } from '../src/store/store';
import type { Profile, Session, SessionExercise } from '../src/domain/types';

const MINE: Gear[] = ['floor', 'chairs', 'lat-pulldown'];
const profile = (p: Partial<Profile> = {}): Profile => ({
  gear: MINE,
  goals: ['pull', 'push', 'legs', 'core'],
  paths: { pull: 0, push: 0, legs: 0, core: 0 },
  sessionMinutes: 25,
  coach: true,
  ...p,
});

describe('equipment', () => {
  it('no bar + lat pulldown: no pull-ups, but pulldowns', () => {
    for (const id of ['pull-up', 'chin-up', 'dead-hang', 'negative-pull-up', 'band-pull-up', 'scap-pull']) expect(canDo(findExercise(id)!, MINE)).toBe(false);
    for (const id of ['lat-pulldown', 'negative-pulldown', 'single-arm-pulldown', 'push-up', 'dips', 'tuck-l-sit']) expect(canDo(findExercise(id)!, MINE)).toBe(true);
    expect(needsText(findExercise('pull-up')!, MINE)).toBe('Pull-up bar or Gymnastic rings');
  });
  it('any one option is enough', () => {
    expect(canDo(findExercise('inverted-row')!, ['table'])).toBe(true);
    expect(canDo(findExercise('inverted-row')!, ['rings'])).toBe(true);
    expect(canDo(findExercise('band-pull-up')!, ['bar'])).toBe(false);
    expect(canDo(findExercise('band-pull-up')!, ['bar', 'bands'])).toBe(true);
    expect(canDo(findExercise('db-bench')!, ['dumbbells'])).toBe(false);
  });
  it('every path level points at real exercises', () => {
    for (const p of PATHS) for (const l of p.levels) for (const id of l.exercises) expect(findExercise(id), id).toBeTruthy();
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
  });
});

describe('paths', () => {
  const pull = pathById('pull');
  it('skips levels your gear cannot do and stops at pull-up ready', () => {
    // No table or door: level 0/1 need table/door/bands, so start at the pulldown.
    expect(pathStatus(pull, 0, MINE)).toEqual({ kind: 'active', index: 2 });
    expect(nextLevelIndex(pull, 5, MINE)).toBe(6);
    expect(pathStatus(pull, 6, MINE)).toEqual({ kind: 'ready', index: 6 });
    expect(pathStatus(pull, 6, [...MINE, 'bar'])).toEqual({ kind: 'active', index: 6 });
    expect(pathStatus(pull, pull.levels.length, MINE)).toEqual({ kind: 'done' });
  });
  it('the last level of a path finishes it', () => {
    const push = pathById('push');
    expect(nextLevelIndex(push, push.levels.length - 1, MINE)).toBe(push.levels.length);
  });
  const se = (sets: [number, boolean, number?][], targetSets = 3): SessionExercise => ({
    exerciseId: 'push-up', name: 'Push-up', targetSets, targetReps: 10, targetWeight: 0,
    sets: sets.map(([reps, goodForm, weight]) => ({ reps, goodForm, weight: weight ?? 0, at: 1 })),
  });
  it('passes when every target set is done with good form', () => {
    const lvl = pathById('push').levels[3];
    expect(passes(se([[10, true], [10, true], [11, true]]), lvl)).toBe(true);
    expect(passes(se([[10, true], [10, false], [10, true]]), lvl)).toBe(false);
    expect(passes(se([[10, true], [9, true], [10, true]]), lvl)).toBe(false);
    // 15-minute sessions plan 2 sets
    expect(passes(se([[10, true], [10, true]], 2), lvl)).toBe(true);
  });
  it('heavy pulldown needs ~85% bodyweight when known', () => {
    const lvl = pull.levels[5];
    const s = se([[6, true, 50], [6, true, 50], [6, true, 50]]);
    expect(passes(s, lvl, 80)).toBe(false);
    expect(passes(se([[6, true, 67.5], [6, true, 67.5], [6, true, 67.5]]), lvl, 80)).toBe(true);
    expect(passes(s, lvl)).toBe(true);
  });
  it('struggled = best set under half the target', () => {
    const lvl = pathById('push').levels[3];
    expect(struggled(se([[4, true]]), lvl)).toBe(true);
    expect(struggled(se([[5, true]]), lvl)).toBe(false);
  });
});

describe('coach', () => {
  it('placement maps answers to levels', () => {
    expect(placement({})).toEqual({ pull: 0, push: 0, legs: 0, core: 0 });
    expect(placement({ push: 2, core: 3 })).toMatchObject({ push: 3, core: 5 });
  });
  it('plan respects gear, length and is deterministic', () => {
    const p = profile();
    const a = planSessions(p, 3);
    expect(a).toHaveLength(2);
    expect(planSessions(p, 4)).toHaveLength(3);
    expect(JSON.stringify(planSessions(p, 3))).toBe(JSON.stringify(a));
    for (const s of a) {
      for (const it of s) expect(canDo(findExercise(it.exerciseId)!, MINE), it.exerciseId).toBe(true);
      expect(s.some((it) => it.exerciseId === 'lat-pulldown')).toBe(true);
      expect(s.some((it) => /pull-up/.test(it.exerciseId))).toBe(false);
      expect(s.filter((i) => i.path)).toHaveLength(4);
      expect(s).toHaveLength(5); // 4 paths + 1 extra at 25 min
    }
    const short = planSessions({ ...p, sessionMinutes: 15 }, 3);
    expect(short[0]).toHaveLength(4);
    expect(short[0].every((i) => i.sets === 2)).toBe(true);
    expect(planSessions({ ...p, sessionMinutes: 40 }, 3)[0]).toHaveLength(6);
  });
  it('why-line explains the level', () => {
    const push = planSessions(profile(), 3)[0].find((i) => i.path === 'push')!;
    expect(push.exerciseId).toBe('wall-push-up');
    expect(push.why).toMatch(/Level 1 of 7 .*Pass: 3 × 12 with good form/);
  });
  it('levels up on a passing session and flags too-hard after two rough ones', () => {
    const p = profile({ paths: { pull: 2, push: 3, legs: 0, core: 0 } });
    const mk = (id: string, reps: number[]): Session => ({
      id, routineId: 'r', routineName: 'A', startedAt: 1, finishedAt: 2, cursor: 0,
      exercises: [
        { exerciseId: 'push-up', path: 'push', name: 'Push-up', targetSets: 3, targetReps: 10, targetWeight: 0, sets: reps.map((r) => ({ reps: r, weight: 0, goodForm: true, at: 1 })) },
      ],
    });
    expect(checkLevelUps(mk('a', [10, 10, 10]), p, [])).toEqual({ ups: [{ path: 'push', from: 3, to: 4 }], tooHard: [] });
    expect(checkLevelUps(mk('b', [3, 2]), p, []).tooHard).toEqual([]);
    expect(checkLevelUps(mk('c', [3, 2]), p, [mk('b', [4])]).tooHard).toEqual(['push']);
  });
});

describe('xp & badges', () => {
  it('xp comes from history', () => {
    const s: Session = { id: 's', routineId: 'r', routineName: 'A', startedAt: 1, finishedAt: Date.now(), cursor: 0, goal: 3,
      exercises: [{ exerciseId: 'push-up', name: 'P', targetSets: 3, targetReps: 10, targetWeight: 0, sets: [1, 2, 3].map(() => ({ reps: 10, weight: 0, goodForm: true, at: 1 })) }] };
    expect(totalXp([s], [], 3)).toBe(50 + 30);
    expect(totalXp([s], [{ path: 'push', from: 0, to: 1, at: 1 }, { path: 'push', from: 1, to: 0, at: 2 }], 3)).toBe(180);
    expect(playerLevel(0)).toEqual({ level: 1, into: 0, need: 200 });
    expect(playerLevel(250)).toEqual({ level: 2, into: 50, need: 300 });
  });
  it('coach badges', () => {
    const b = (p: Profile, log = [{ path: 'pull' as const, from: 2, to: 6, at: 1 }]) =>
      Object.fromEntries(computeBadges([], 3, Date.now(), { profile: p, levelLog: log }).map((x) => [x.id, x.earned]));
    const r = b(profile({ paths: { pull: 6, push: 7, legs: 0, core: 0 } }));
    expect(r.levelup).toBe(true);
    expect(r.pullready).toBe(true);
    expect(r.pushmaster).toBe(true);
    expect(r.pullup).toBe(false);
    expect(b(profile(), []).pullready).toBe(false);
  });
});

describe('schema v3', () => {
  it('migrates v2 data, keeping everything', () => {
    const d = migrate({ schemaVersion: 2, routines: [{ id: 'x', name: 'X', exercises: [] }], sessions: [], active: null, settings: {}, nextRoutineIndex: 0, customExercises: [], drafts: {} });
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(3);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.profile).toBeNull();
    expect(d.levelLog).toEqual([]);
    expect(d.routines[0].id).toBe('x');
  });
});

describe('store: coach flow', () => {
  it('sets up, levels up, holds updates over hand edits, steps back', () => {
    const st = () => useStore.getState();
    st().saveRoutine({ id: 'mine', name: 'Mine', exercises: [{ id: 'e', exerciseId: 'squat', name: 'Squat', tips: [], sets: 3, reps: 5, weight: 60 }] });
    st().setupCoach(profile({ paths: { pull: 2, push: 3, legs: 0, core: 0 } }), 3);
    const coachRs = st().data.routines.filter((r) => r.coach);
    expect(coachRs.map((r) => r.name)).toEqual(['Session A', 'Session B']);
    expect(st().data.routines.some((r) => r.id === 'mine')).toBe(true);
    expect(st().data.settings.weeklyGoal).toBe(3);

    // Do Session A, passing push-ups.
    st().startWorkout(coachRs[0].id);
    expect(st().data.active!.warmup).toBe(true);
    st().endWarmup();
    const idx = st().data.active!.exercises.findIndex((e) => e.path === 'push');
    expect(st().data.active!.exercises[idx].why).toMatch(/Level/);
    for (let k = 0; k < 3; k++) st().logSet(idx, { reps: 10, weight: 0, goodForm: true, at: k });
    st().finishWorkout();
    expect(st().coachResult!.ups).toEqual([{ path: 'push', from: 3, to: 4 }]);
    expect(st().data.profile!.paths.push).toBe(4);
    expect(st().data.levelLog).toHaveLength(1);
    const a = st().data.routines.find((r) => r.name === 'Session A')!;
    expect(a.exercises.some((e) => e.exerciseId === 'diamond-push-up')).toBe(true);
    expect(a.id).toBe(coachRs[0].id);

    // Hand-edit a coach session, then level up again: coach waits for your say.
    st().editRoutine(a.id, (r) => ({ ...r, exercises: r.exercises.map((e) => (e.path === 'push' ? { ...e, reps: 7 } : e)) }));
    expect(editedByHand(st().data.routines.find((r) => r.id === a.id)!)).toBe(true);
    const b = st().data.routines.find((r) => r.name === 'Session B')!;
    st().startWorkout(b.id);
    st().endWarmup();
    const j = st().data.active!.exercises.findIndex((e) => e.path === 'push');
    for (let k = 0; k < 3; k++) st().logSet(j, { reps: 10, weight: 0, goodForm: true, at: k });
    st().finishWorkout();
    expect(st().data.profile!.paths.push).toBe(5);
    expect(st().data.coachUpdatePending).toBe(true);
    expect(st().data.routines.find((r) => r.id === a.id)!.exercises.find((e) => e.path === 'push')!.reps).toBe(7);
    st().resolveCoachUpdate(true);
    expect(st().data.coachUpdatePending).toBe(false);
    expect(st().data.routines.find((r) => r.id === a.id)!.exercises.find((e) => e.path === 'push')!.exerciseId).toBe('archer-push-up');

    st().stepBack('push');
    expect(st().data.profile!.paths.push).toBe(4);
    st().undo();
    expect(st().data.profile!.paths.push).toBe(5);

    // Coach off keeps the routines as your own.
    st().updateCoach({ coach: false });
    expect(st().data.routines.filter((r) => r.coach)).toHaveLength(0);
    expect(st().data.routines.length).toBeGreaterThanOrEqual(3);
  });
});

describe('resolveLevel', () => {
  it('uses alternatives', () => {
    expect(resolveLevel(pathById('pull').levels[0], ['door'])!.id).toBe('towel-door-row');
    expect(resolveLevel(pathById('pull').levels[0], ['table'])!.id).toBe('table-row-knees');
  });
});

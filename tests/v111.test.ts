import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

import { aimFor, aimHit, aimWhy, setAim, startReps, type AimContext, type Plan } from '../src/domain/aim';
import { nextStep } from '../src/domain/review';
import { stuckOnes } from '../src/domain/stuck';
import { emptyData } from '../src/store/migrations';
import type { Aim, AppData, Session, SessionExercise } from '../src/domain/types';

const DAY = 86_400_000;
const NOW = new Date(2027, 0, 4, 12).getTime();
const ID = 'chest-press';
const plan = (level: number, p: Partial<Plan> = {}): Plan => ({ exerciseId: ID, reps: 10, repsMax: 12, weight: level * 5, sets: 3, load: 'level', ...p });
const did = (level: number, reps: number[], p: Partial<SessionExercise> = {}): SessionExercise => ({
  exerciseId: ID, name: 'Chest Press Machine', targetSets: 3, targetReps: 10, targetRepsMax: 12, targetWeight: level * 5, load: 'level',
  sets: reps.map((r) => ({ reps: r, weight: level * 5, goodForm: true, at: NOW })), ...p,
});
const sess = (e: SessionExercise, ago = 2, p: Partial<Session> = {}): Session => ({ id: `s${ago}`, routineId: 'r', routineName: 'R', startedAt: NOW - ago * DAY, finishedAt: NOW - ago * DAY, cursor: 0, exercises: [e], ...p });
const ctx = (sessions: Session[], p: Partial<AimContext> = {}): AimContext => ({ sessions, levelKg: 5, units: 'kg', gear: [], now: NOW, ...p });
const TEST: Aim = { reps: 5, weight: 25, kind: 'newweight', test: true };

describe('a first guess at a heavier weight', () => {
  const from = (a: number, b: number, reps = 12, p: Partial<Plan> = {}) => startReps({ reps, weight: a }, { ...plan(0, p), weight: b });
  it('drops more for a bigger jump', () => {
    expect(from(20, 25)).toBe(5);
    expect(from(30, 35)).toBe(6);
    expect(from(40, 45)).toBe(7);
    expect(from(50, 55)).toBe(8);
    expect(from(40, 42.5)).toBe(10);
  });
  it('works the same in pounds', () => expect(from(100, 105, 12)).toBe(10));
  it('never goes above the plan, or below 5 unless the plan does', () => {
    expect(from(100, 101, 30)).toBe(10);
    expect(from(5, 50)).toBe(5);
    expect(from(20, 25, 5, { reps: 3, repsMax: 5 })).toBe(3);
  });
  it('has nothing to go on after no weight', () => expect(from(0, 20)).toBe(10));
  it('shortens weighted holds in steps of 5 s, without a test', () => {
    const p = { exerciseId: 'plank', kind: 'time' as const, reps: 40, repsMax: undefined, load: 'kg' as const };
    expect(from(20, 25, 40, p)).toBe(30);
    const last = did(0, [40, 40, 40], { ...p, targetReps: 40, targetRepsMax: undefined, targetWeight: 20 });
    last.sets.forEach((s) => (s.weight = 20));
    expect(aimFor({ ...plan(5), ...p }, ctx([sess(last)]))).toEqual({ reps: 30, weight: 25, kind: 'newweight' });
  });
});

describe('the test set', () => {
  const top = [sess(did(4, [12, 12, 12]))];
  it('12 clean reps at Level 4, then Level 5: test, about 5', () => {
    const a = aimFor(plan(5), ctx(top));
    expect(a).toEqual(TEST);
    expect(aimWhy(a, false)).toMatch(/around 5\. Stop when you could do just one more/);
  });
  it('is skipped on a tired day and in a lighter week, and still waiting afterwards', () => {
    const tired = aimFor(plan(5), ctx(top, { readiness: 'tired' }));
    expect(tired).toEqual({ reps: 4, weight: 25, kind: 'tired' });
    const light = aimFor(plan(5), ctx(top, { easing: { [ID]: NOW + DAY } }));
    expect(light.test).toBeUndefined();
    expect(light.kind).toBe('light');
    expect(aimFor(plan(5), ctx([...top, sess(did(5, [4, 4, 4]), 1, { readiness: 'tired' })]))).toEqual(TEST);
  });
  it('sets the target of the others', () => {
    for (const [got, then] of [[1, 1], [4, 3], [5, 4], [7, 6], [9, 7], [10, 8], [20, 12]]) expect(setAim(did(5, [got]), TEST, 1).reps).toBe(then);
    expect(aimWhy(setAim(did(5, [7]), TEST, 2), false)).toBe('Based on your first set of 7.');
  });
  it('follows a changed, undone or messy first set', () => {
    expect(setAim(did(5, [7, 6]), TEST, 2).reps).toBe(6);
    expect(setAim(did(5, [9, 6]), TEST, 2).reps).toBe(7);
    expect(setAim(did(5, []), TEST, 0)).toEqual(TEST);
    const messy = did(5, [7]);
    messy.sets[0].goodForm = false;
    expect(setAim(messy, TEST, 1).reps).toBe(5);
  });
  it('leaves every other target alone', () => {
    const a: Aim = { reps: 9, weight: 20, kind: 'up' };
    expect(setAim(did(4, [7]), a, 1)).toBe(a);
  });
  it('counts as hit when the later sets follow through', () => {
    expect(aimHit(did(5, [7, 6, 6], { aim: TEST }))).toBe(true);
    expect(aimHit(did(5, [3, 2, 2], { aim: TEST }))).toBe(true);
    expect(aimHit(did(5, [7, 6, 4], { aim: TEST }))).toBe(false);
    expect(aimHit(did(5, [7, 6], { aim: TEST }))).toBe(false);
  });
});

describe('afterwards', () => {
  const d: AppData = { ...emptyData(), sessions: [sess(did(4, [12, 12, 12]))] };
  d.settings = { ...d.settings, levelKg: 5 };
  it('climbs back to 12, then offers the next level', () => {
    const sessions = [sess(did(4, [12, 12, 12]), 60)];
    let reps = [7, 6, 6];
    const seen: number[] = [];
    for (let ago = 58; ago > 30; ago -= 2) {
      sessions.push(sess(did(5, reps), ago));
      const a = aimFor(plan(5), ctx(sessions, { now: NOW - (ago - 1) * DAY }));
      expect(a.test).toBeUndefined();
      if (a.kind === 'top') break;
      seen.push(a.reps);
      reps = [a.reps, a.reps, a.reps];
    }
    expect(seen).toEqual([7, 8, 9, 10, 11, 12]);
    const step = nextStep(did(5, [12, 12, 12]), 0, { ...d, sessions }, false, NOW)!;
    expect(step.action?.label).toBe('Go up to Level 6');
    expect(step.text).toContain('Your first set there will show how many reps to do');
  });
  it('a hard test set isn’t a reason to go back down', () => {
    const s = nextStep(did(5, [7, 6, 6], { aim: TEST, feel: 'hard' }), 0, d, false, NOW)!;
    expect(s.tone).toBe('keep');
    expect(s.text).toBe('A new weight is meant to feel hard. Next time’s target: 6 reps @ Level 5.');
    expect(nextStep(did(5, [2, 1, 1], { aim: TEST, feel: 'hard' }), 0, d, false, NOW)!.action?.label).toBe('Use Level 4');
  });
  it('stuck below the range: lighter, never heavier', () => {
    const sessions = [1, 5, 9, 13, 17, 21].map((ago) => sess(did(5, [6, 6, 6]), ago));
    const routine = { id: 'r', name: 'R', exercises: [{ id: 'e', name: 'Chest Press Machine', tips: [], ...plan(5), path: undefined }] };
    const [s] = stuckOnes({ ...d, sessions, routines: [routine] }, NOW);
    expect(s.fixes.reps?.label).toBe('Lighter, more reps: 10–12 @ Level 4');
  });
});

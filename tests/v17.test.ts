import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

import { EQUIPMENT, findExercise, LIBRARY, MUSCLES } from '../src/domain/library';
import { MISTAKES } from '../src/domain/mistakes';
import { isStretch, MUSCLE_IDS, muscleLoads, stretchOf, workOf } from '../src/domain/muscles';
import { bodyWeeks, muscleInfo } from '../src/domain/bodyWeeks';
import { findGaps, reviewWorkout } from '../src/domain/review';
import { recovery } from '../src/domain/recovery';
import { stuckOnes } from '../src/domain/stuck';
import { aimFor, aimHit } from '../src/domain/aim';
import { alternatives } from '../src/domain/ladders';
import { emptyData, migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { BACK, FRONT } from '../src/components/body/shapes';
import type { AppData, Session, SessionExercise } from '../src/domain/types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 16, 12).getTime(); // Wednesday
const ex = (id: string, reps: number[]): SessionExercise => ({ exerciseId: id, name: findExercise(id)!.name, targetSets: reps.length, targetReps: 8, targetWeight: 0, kind: findExercise(id)!.kind, sets: reps.map((r) => ({ reps: r, weight: 0, goodForm: true, at: NOW })) });
const sess = (at: number, ...exercises: SessionExercise[]): Session => ({ id: `s${at}`, routineId: 'r', routineName: 'R', startedAt: at - 1000, finishedAt: at, cursor: 0, exercises });
const data = (p: Partial<AppData> = {}): AppData => ({ ...emptyData(), ...p });
const stretch = LIBRARY.find((e) => isStretch(e.id))!;

describe('exercise library', () => {
  it('every exercise is complete', () => {
    expect(LIBRARY.length).toBeGreaterThan(250);
    for (const e of LIBRARY) {
      expect(EQUIPMENT.map((x) => x.id), e.id).toContain(e.equipment);
      expect(MUSCLES.map((x) => x.id), e.id).toContain(e.muscle);
      expect(e.tips, e.id).toHaveLength(3);
      expect(MISTAKES[e.id]?.length, e.id).toBeGreaterThanOrEqual(1);
      expect(MISTAKES[e.id].length, e.id).toBeLessThanOrEqual(2);
      const muscles = isStretch(e.id) ? stretchOf(e.id) : workOf(e.id).main;
      expect(muscles.length, e.id).toBeGreaterThan(0);
      for (const m of muscles) expect(MUSCLE_IDS, e.id).toContain(m);
      expect(isStretch(e.id), e.id).toBe(e.muscle === 'stretch');
    }
  });
  it('has no duplicates', () => {
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length);
    expect(new Set(LIBRARY.map((e) => e.name.toLowerCase())).size).toBe(LIBRARY.length);
  });
  it('every muscle is drawn and has something that trains it', () => {
    const drawn = new Set([...FRONT, ...BACK].map(([m]) => m));
    for (const m of MUSCLE_IDS) {
      expect(drawn.has(m), m).toBe(true);
      expect(LIBRARY.some((e) => workOf(e.id).main.includes(m)), m).toBe(true);
    }
  });
});

describe('stretches stay out of the training numbers', () => {
  const at = NOW - DAY;
  const s = sess(at, ex(stretch.id, [30, 30]));
  it('no muscle work, recovery, missing-out or stuck messages', () => {
    for (const l of muscleLoads([s]).values()) expect(l.sets).toBe(0);
    for (const r of recovery([s], [], NOW).values()) expect(r.state).toBe('ready');
    const many = Array.from({ length: 6 }, (_, i) => sess(NOW - i * 2 * DAY, ex(stretch.id, [30, 30])));
    expect(stuckOnes(data({ sessions: many }), NOW)).toEqual([]);
    const base = [sess(at, ex('push-up', [8, 8]))];
    const ids = (x: Session[]) => findGaps(data({ sessions: x }), x, NOW).map((g) => g.muscle);
    expect(ids([...base, s])).toEqual(ids(base));
  });
  it('keep a fixed time', () => {
    const p = { exerciseId: stretch.id, reps: 30, weight: 0, sets: 2, kind: 'time' as const };
    const a = aimFor(p, { sessions: [s], levelKg: 5, units: 'kg', gear: [], now: NOW });
    expect([a.reps, a.kind]).toEqual([30, 'stretch']);
    expect(aimHit(ex(stretch.id, [30]))).toBeNull();
    expect(() => reviewWorkout(s, data({ sessions: [s] }))).not.toThrow();
  });
  it('swap for other stretches only', () => {
    const alt = alternatives(stretch.id, []);
    expect(alt.length).toBeGreaterThan(3);
    expect(alt.every((e) => isStretch(e.id))).toBe(true);
  });
  it('new small muscles never cause “you’re missing this”', () => {
    const only = [sess(at, ex('push-up', [8]))];
    const found = findGaps(data({ sessions: only }), only, NOW, 99).map((g) => g.muscle);
    for (const m of ['upchest', 'traps', 'lowabs', 'adductors', 'abductors', 'shins']) expect(found).not.toContain(m);
  });
});

describe('muscle page and weeks', () => {
  const d = data({ sessions: [sess(NOW - DAY, ex('push-up', [10, 9, 8])), sess(NOW - 7 * DAY, ex('push-up', [8, 8])), sess(NOW - 200 * DAY, ex('push-up', [5]))] });
  it('counts sets per week, oldest first', () => {
    const w = bodyWeeks(d.sessions, [], 12, NOW);
    expect(w).toHaveLength(12);
    expect(w.map((x) => x.sets.chest).slice(-3)).toEqual([0, 2, 3]);
    expect(w[11].workouts).toBe(1);
    expect(w[11].shades.chest).toBeGreaterThan(0);
    expect(new Set(w.map((x) => x.start)).size).toBe(12);
  });
  it('shows what you did, your record, and what else fits your equipment', () => {
    const i = muscleInfo(d, 'chest', NOW);
    expect(i.done[0]).toMatchObject({ id: 'push-up', sets: 6, main: true });
    expect(i.done[0].best?.reps).toBe(10);
    expect(i.rest.state).not.toBe('ready');
    expect(i.more.length).toBeGreaterThan(3);
    expect(i.more.some((e) => e.id === 'push-up')).toBe(false);
    expect(i.stretches.every((e) => stretchOf(e.id).includes('chest'))).toBe(true);
    for (const m of MUSCLE_IDS) expect(() => muscleInfo(data(), m, NOW)).not.toThrow();
  });
});

describe('format 8', () => {
  it('keeps everything and adds the two settings', () => {
    const now = data({ sessions: [sess(NOW, ex('push-up', [8]))], meals: [], daily: { '2026-12-16': { steps: 5000 } } });
    const { font: _f, keepAwake: _k, ...old } = { ...now.settings, theme: 'ember' as const, levelKg: 7 };
    const v7 = JSON.parse(JSON.stringify({ ...now, schemaVersion: 7, settings: old }));
    const up = migrate(v7);
    expect(up.schemaVersion).toBe(SCHEMA_VERSION);
    expect(up.settings).toMatchObject({ theme: 'ember', levelKg: 7, font: 'figtree', keepAwake: 'always' });
    expect(up.sessions).toEqual(now.sessions);
    expect(up.daily).toEqual(now.daily);
  });
});

it('no emojis in the app itself', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
  for (const f of files('src')) expect(readFileSync(f, 'utf8').match(/\p{Extended_Pictographic}/u)?.[0], f).toBeUndefined();
});

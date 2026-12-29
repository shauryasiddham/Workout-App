import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const db = new Map<string, unknown>();
let readFails = false;
let writeFails = false;
vi.mock('idb-keyval', () => ({
  get: async (k: string) => {
    if (readFails) throw new Error('read');
    return db.get(k);
  },
  set: async (k: string, v: unknown) => {
    if (writeFails) throw new Error('quota');
    db.set(k, structuredClone(v));
  },
  del: async (k: string) => void db.delete(k),
}));

import { LIBRARY, findExercise } from '../src/domain/library';
import { canDo, type Gear } from '../src/domain/gear';
import { PATHS } from '../src/domain/paths';
import { alternatives, differentFrom, easierThan, harderThan, LADDERS, starterFor, usableGear } from '../src/domain/ladders';
import { hasOwnWork, MUSCLE_IDS, muscleLoads, shadeOf, workOf } from '../src/domain/muscles';
import { findGaps, nextStep, reviewWorkout, toughOnes } from '../src/domain/review';
import { emptyData, migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { backupDue, parseBackup } from '../src/store/backup';
import { useStore } from '../src/store/store';
import { flush } from '../src/store/persist';
import { trainingTime, workoutCalories } from '../src/domain/body';
import { shiftEnd } from '../src/components/RestPanel';
import type { AppData, Feel, Session, SessionExercise } from '../src/domain/types';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 15, 12).getTime();
const ex = (id: string, reps: number[], p: Partial<SessionExercise> & { good?: boolean; w?: number } = {}): SessionExercise => {
  const { good = true, w = 0, ...rest } = p;
  return { exerciseId: id, name: findExercise(id)?.name ?? id, targetSets: 3, targetReps: 10, targetWeight: w, kind: findExercise(id)?.kind, sets: reps.map((r) => ({ reps: r, weight: w, goodForm: good, at: NOW })), ...rest };
};
const sess = (exercises: SessionExercise[], at = NOW, id = String(at)): Session => ({ id, routineId: 'r', routineName: 'R', startedAt: at - 30 * 60000, finishedAt: at, cursor: 0, exercises });
const data = (p: Partial<AppData> = {}): AppData => ({ ...emptyData(), ...p });

describe('muscles and ladders', () => {
  it('knows the muscles of every library exercise', () => {
    for (const e of LIBRARY) {
      expect(hasOwnWork(e.id), e.id).toBe(true);
      if (e.muscle === 'stretch') continue;
      const w = workOf(e.id);
      expect(w.main.length, e.id).toBeGreaterThan(0);
      for (const m of [...w.main, ...w.helper]) expect(MUSCLE_IDS, `${e.id}: ${m}`).toContain(m);
      expect(new Set([...w.main, ...w.helper]).size, e.id).toBe(w.main.length + w.helper.length);
    }
  });
  it('ladders only use real exercises and never loop', () => {
    for (const l of LADDERS) {
      for (const id of l) expect(findExercise(id), id).toBeTruthy();
      expect(new Set(l).size).toBe(l.length);
    }
    const pos = (l: string[], a: string, b: string) => (l.includes(a) && l.includes(b) ? Math.sign(l.indexOf(b) - l.indexOf(a)) : 0);
    // no two ladders, and no skill path, disagree about which of two exercises is harder
    const paths = PATHS.map((p) => [...new Set(p.levels.map((x) => x.exercises[0]))]);
    const all = [...LADDERS, ...paths];
    for (const l of LADDERS) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) for (const o of all) expect(pos(o, l[i], l[j]), `${l[i]} vs ${l[j]}`).not.toBe(-1);
  });
  it('steps up and down, only to things your equipment allows', () => {
    expect(easierThan('push-up', [])!.id).toBe('knee-push-up');
    expect(harderThan('push-up', [])!.id).toBe('diamond-push-up'); // decline needs something to raise your feet
    expect(harderThan('push-up', ['bench'])!.id).toBe('decline-push-up');
    expect(easierThan('pull-up', ['bar'])!.id).toBe('chin-up');
    const gear: Gear[] = ['machines', 'lat-pulldown'];
    for (const e of LIBRARY) for (const o of [easierThan(e.id, gear), harderThan(e.id, gear), differentFrom(e.id, gear), ...alternatives(e.id, gear)]) if (o) expect(canDo(o, gear), `${e.id} → ${o.id}`).toBe(true);
    expect(starterFor('hams', ['machines'])!.id).toBe('leg-curl');
    expect(starterFor('hams', [])).toBeNull();
  });
  it('works out equipment from what you already train', () => {
    const d = data({ sessions: [sess([ex('chest-press', [10])])] });
    expect(usableGear(d)).toContain('machines');
  });
  it('counts helpers as half and shades by amount', () => {
    const l = muscleLoads([sess([ex('push-up', [10, 10, 10])])]);
    expect(l.get('chest')!.sets).toBe(3);
    expect(l.get('triceps')!.sets).toBe(1.5);
    expect(l.get('quads')!.sets).toBe(0);
    expect([0, 1.5, 3, 6].map((n) => shadeOf(n))).toEqual([0, 1, 2, 3]);
    expect(shadeOf(3, 7)).toBe(1);
    expect(muscleLoads([sess([ex('custom-x', [5])])], [{ id: 'custom-x', muscle: 'chest' }]).get('chest')!.sets).toBe(1);
  });
});

describe('next level', () => {
  const step = (e: SessionExercise, d = data(), coached = false) => nextStep(e, 0, d, coached)!;
  it('machine: one level up when the range is topped', () => {
    const s = step(ex('chest-press', [12, 12, 12], { w: 10, load: 'level', targetReps: 8, targetRepsMax: 12 }));
    expect(s.tone).toBe('up');
    expect(s.action).toEqual({ label: 'Go up to Level 3', change: { kind: 'set', patch: { weight: 15 } } });
  });
  it('bodyweight: harder version once reps are high, otherwise more reps', () => {
    expect(step(ex('push-up', [12, 12, 12], { targetReps: 12 })).action!.label).toBe('Move up to Diamond Push-up');
    // one fixed number climbs by itself; a range is raised with a button
    const climb = step(ex('push-up', [6, 6, 6], { targetReps: 6 }));
    expect(climb).toMatchObject({ tone: 'up', text: expect.stringContaining('target: 7 reps') });
    expect(climb.action).toBeUndefined();
    expect(step(ex('push-up', [8, 8, 8], { targetReps: 6, targetRepsMax: 8 })).action!.change).toMatchObject({ kind: 'set', patch: { reps: 8, repsMax: 10 } });
  });
  it('not there yet: says what to aim for, with nothing to apply', () => {
    const s = step(ex('push-up', [10, 9, 7]));
    expect(s.tone).toBe('keep');
    expect(s.text).toContain('Next time’s target: 10 reps');
    expect(s.action).toBeUndefined();
    expect(step(ex('push-up', [10, 10, 10], { good: false })).text).toMatch(/clean/);
  });
  it('hard or painful never moves up', () => {
    for (const feel of ['hard', 'pain'] as Feel[]) expect(['ease', 'stop']).toContain(step(ex('push-up', [15, 15, 15], { feel })).tone);
    expect(step(ex('push-up', [3], { feel: 'hard' })).action!.label).toBe('Switch to Knee Push-up');
    expect(step(ex('chest-press', [8], { w: 15, load: 'level', feel: 'hard' })).action!.change).toMatchObject({ patch: { weight: 10 } });
    const pain = step(ex('push-up', [3], { feel: 'pain' }));
    expect(pain.text).toMatch(/doctor/);
    expect(pain.action?.change.kind === 'swap' && LADDERS.some((l) => l.includes('push-up') && l.includes((pain.action!.change as any).to.id))).toBeFalsy();
  });
  it('leaves level-ups on coach skills to the coach', () => {
    expect(step(ex('push-up', [10, 10, 10]), data(), true).action).toBeUndefined();
  });
});

describe('review', () => {
  it('spots progress over last time', () => {
    const before = sess([ex('push-up', [8, 8, 8])], NOW - 3 * DAY);
    const s = sess([ex('push-up', [10, 9, 9])]);
    const r = reviewWorkout(s, data({ sessions: [before, s] }));
    expect(r.highlights[0]).toBe('New best on Push-up: 10 reps');
    expect(r.highlights).toContain('Good form on every set');
    expect(r.early).toBe(true);
  });
  it('is kind about a first or rough workout', () => {
    const s = sess([ex('push-up', [2], { good: false })]);
    expect(reviewWorkout(s, data({ sessions: [s] })).highlights).toEqual(['First workout logged. Now there’s something to build on']);
    const empty = sess([ex('push-up', [])]);
    expect(reviewWorkout(empty, data({ sessions: [empty] })).next).toEqual([]);
  });
  it('finds what is missing in the last 14 days', () => {
    const old = sess([ex('lat-pulldown', [10, 10, 10])], NOW - 20 * DAY);
    const s = sess([ex('squat', [5, 5, 5]), ex('chest-press', [8, 8, 8])]);
    const g = findGaps(data({ sessions: [old, s] }), [old, s], NOW, 20);
    const ids = g.map((x) => x.muscle);
    expect(ids).toContain('lats');
    expect(ids).not.toContain('quads');
    expect(ids).not.toContain('chest');
    expect(new Set(g.map((x) => x.suggestion?.id).filter(Boolean)).size).toBe(g.filter((x) => x.suggestion).length);
  });
  it('lists exercises rated hard more than once', () => {
    const s = [1, 2].map((n) => sess([ex('push-up', [3], { feel: 'hard' })], NOW - n * DAY));
    expect(toughOnes(data({ sessions: s }))[0]).toMatchObject({ exerciseId: 'push-up', hard: 2, easier: { id: 'knee-push-up' } });
    expect(toughOnes(data({ sessions: s.slice(0, 1) }))).toEqual([]);
  });
});

describe('ratings and swaps in the store', () => {
  afterAll(flush); // don't let a delayed save land in later tests
  beforeEach(() => {
    db.clear();
    useStore.setState({ data: emptyData(), past: [], ready: true });
    useStore.getState().saveRoutine({ id: 'r', name: 'A', exercises: [{ id: 'e', exerciseId: 'push-up', name: 'Push-up', tips: [], sets: 3, reps: 10, weight: 0, restSeconds: 45 }] });
  });
  it('swap mid-workout keeps logged sets and can be undone', () => {
    const st = () => useStore.getState();
    st().startWorkout('r');
    st().logSet(0, { reps: 4, weight: 0, goodForm: true, at: 1 });
    st().swapInWorkout(0, findExercise('knee-push-up')!, { feel: 'hard', routineToo: true });
    const a = st().data.active!;
    expect(a.exercises.map((e) => [e.exerciseId, e.targetSets, e.sets.length])).toEqual([['push-up', 1, 1], ['knee-push-up', 2, 0]]);
    expect(a.cursor).toBe(1);
    expect(a.exercises[0].feel).toBe('hard');
    expect(st().data.routines[0].exercises[0]).toMatchObject({ id: 'e', exerciseId: 'knee-push-up', sets: 3, reps: 10, restSeconds: 45 });
    st().undo();
    expect(st().data.active!.exercises).toHaveLength(1);
    expect(st().data.routines[0].exercises[0].exerciseId).toBe('push-up');
  });
  it('rates finished workouts and adds missing exercises', () => {
    const st = () => useStore.getState();
    st().startWorkout('r');
    const s = st().finishWorkout()!;
    st().setFeel(s.id, 0, 'right');
    st().setNote(s.id, 'good day');
    expect(st().data.sessions[0]).toMatchObject({ note: 'good day', exercises: [{ feel: 'right' }] });
    st().addToRoutine('r', findExercise('leg-curl')!);
    expect(st().data.routines[0].exercises[1]).toMatchObject({ exerciseId: 'leg-curl', load: 'level' });
  });
});

describe('training time', () => {
  const MIN = 60_000;
  /** a workout with sets at these minutes after the start */
  const at = (mins: number[], finish: number): Session => {
    const e = ex('push-up', mins.map(() => 10));
    e.sets = e.sets.map((s, i) => ({ ...s, at: NOW + mins[i] * MIN }));
    return { ...sess([e], NOW + finish * MIN), startedAt: NOW };
  };
  const every = (n: number, from: number, step: number) => Array.from({ length: n }, (_, i) => from + i * step);
  it('is start to finish for a normal workout', () => {
    expect(trainingTime(at(every(19, 2, 2), 40))).toEqual({ minutes: 40, estimated: false });
  });
  it('leaves out the night when a workout was left open', () => {
    const s = at([...every(9, 2, 2), ...every(9, 1626, 2)], 1646);
    const t = trainingTime(s);
    expect(t.estimated).toBe(true);
    expect(t.minutes).toBe(18 + 2 + 16 + 4);
    expect(workoutCalories(s, 60)).toBe(200);
  });
  it('allows a minute per set when everything is logged at once', () => {
    expect(trainingTime(at(every(18, 0.1, 0.01), 0.5))).toEqual({ minutes: 18, estimated: true });
  });
  it('copes with no sets and odd times', () => {
    expect(trainingTime(at([], 1646)).minutes).toBe(2);
    expect(trainingTime({ ...at([], 0), finishedAt: undefined }).minutes).toBe(1);
    expect(trainingTime(at([6, 3, -500, 9999], 8)).minutes).toBe(8);
  });
  it('finishing the next morning keeps it on the day you trained', () => {
    const st = () => useStore.getState();
    vi.useFakeTimers({ now: NOW });
    try {
      useStore.setState({ data: { ...emptyData(), routines: [{ id: 'r', name: 'A', exercises: [{ id: 'e', exerciseId: 'push-up', name: 'Push-up', tips: [], sets: 3, reps: 10, weight: 0 }] }] }, past: [] });
      const run = (wait: number) => {
        st().startWorkout('r');
        const start = Date.now();
        st().logSet(0, { reps: 10, weight: 0, goodForm: true, at: start + 3 * MIN });
        vi.setSystemTime(start + wait * MIN);
        return { start, end: st().finishWorkout()!.finishedAt! };
      };
      const late = run(16 * 60);
      expect(late.end).toBe(late.start + 3 * MIN);
      const soon = run(20);
      expect(soon.end).toBe(soon.start + 20 * MIN);
      st().startWorkout('r');
      vi.advanceTimersByTime(DAY);
      expect(st().finishWorkout()!.finishedAt).toBe(Date.now());
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('timer', () => {
  it('never leaves less than 5 seconds', () => {
    expect(shiftEnd(60_000, -30, 0)).toBe(30_000);
    expect(shiftEnd(20_000, -30, 0)).toBe(5_000);
    expect(shiftEnd(20_000, 30, 0)).toBe(50_000);
  });
});

describe('schema v6', () => {
  it('keeps everything from v5 and fills in the look', () => {
    const v5: any = { ...emptyData(), schemaVersion: 5, sessions: [sess([ex('push-up', [5])])], settings: { theme: 'ember', restSeconds: 20 }, body: { birthYear: 1996, weights: [{ at: 1, kg: 70 }] } };
    const d = migrate(v5);
    expect(d.schemaVersion).toBe(SCHEMA_VERSION);
    expect(d.sessions).toEqual(v5.sessions);
    expect(d.body).toEqual(v5.body);
    expect(d.settings).toMatchObject({ theme: 'ember', restSeconds: 20, layout: 'dashboard', corners: 'rounded', textSize: 'normal' });
  });
});

describe('data safety', () => {
  const some = (name = 'Kept'): AppData => ({ ...emptyData(), routines: [{ id: 'r', name, exercises: [] }] });
  const fresh = async () => {
    vi.resetModules();
    return import('../src/store/persist');
  };
  beforeEach(() => {
    db.clear();
    readFails = writeFails = false;
  });

  it('never saves over data it could not read', async () => {
    const p = await fresh();
    db.set('steady-data', some());
    readFails = true;
    expect(await p.load()).toEqual({ ok: false });
    readFails = false;
    p.saveSoon(emptyData());
    await p.flush();
    expect((db.get('steady-data') as AppData).routines[0].name).toBe('Kept');
    expect(await p.load()).toMatchObject({ ok: true, data: { routines: [{ name: 'Kept' }] } });
    p.saveSoon(some('Changed'));
    await p.flush();
    expect((db.get('steady-data') as AppData).routines[0].name).toBe('Changed');
  });
  it('leaves a damaged record alone when there is no copy', async () => {
    const p = await fresh();
    db.set('steady-data', 'garbage');
    expect(await p.load()).toEqual({ ok: false });
    p.saveSoon(emptyData());
    await p.flush();
    expect(db.get('steady-data')).toBe('garbage');
  });
  it('uses a restore point when the record is damaged', async () => {
    const p = await fresh();
    await p.addPoint('Daily', some(), true, NOW);
    db.set('steady-data', 'garbage');
    expect(await p.load()).toMatchObject({ ok: true, data: { routines: [{ name: 'Kept' }] } });
  });
  it('starts empty on a new phone', async () => {
    const p = await fresh();
    expect(await p.load()).toMatchObject({ ok: true, data: { sessions: [] } });
  });
  it('keeps the change and retries when saving fails', async () => {
    const p = await fresh();
    const states: boolean[] = [];
    p.onSaveState((ok) => states.push(ok));
    writeFails = true;
    p.saveSoon(some());
    await p.flush();
    expect(p.hasPendingSave()).toBe(true);
    writeFails = false;
    await p.flush();
    expect((db.get('steady-data') as AppData).routines[0].name).toBe('Kept');
    expect(states).toEqual([false, true]);
  });
  it('keeps 7 daily points and 5 others, and cleans up the rest', async () => {
    const p = await fresh();
    for (let i = 0; i < 10; i++) await p.addPoint('Daily', some(`d${i}`), true, NOW + i * DAY);
    expect(await p.addPoint('Daily', some(), true, NOW + 9 * DAY)).toBe(false); // one a day
    for (let i = 0; i < 7; i++) await p.addPoint('Before import', some(`b${i}`), false, NOW + i);
    const list = await p.listPoints();
    expect(list.filter((x) => x.daily)).toHaveLength(7);
    expect(list.filter((x) => !x.daily)).toHaveLength(5);
    expect([...db.keys()].filter((k) => k.startsWith('steady-point-'))).toHaveLength(12);
    expect((await p.readPoint(list[0].id))!.routines[0].name).toBe('d9');
    expect(await p.addPoint('Daily', emptyData())).toBe(false);
  });
  it('keeps a copy before the data format changes', async () => {
    const p = await fresh();
    db.set('steady-data', { ...some(), schemaVersion: 5 });
    await p.load();
    expect((await p.listPoints())[0].reason).toBe('Before app update');
  });
  it('checks backup files before replacing anything', () => {
    for (const bad of ['hello', '{}', '[]', 'null', '{"sessions":[1],"routines":[]}', '{"sessions":[{}],"routines":[]}']) expect(parseBackup(bad).ok, bad).toBe(false);
    expect(parseBackup(JSON.stringify({ ...some(), schemaVersion: 99 }))).toMatchObject({ ok: false, reason: expect.stringContaining('newer version') });
    const d = { ...some(), sessions: [sess([ex('push-up', [5])])] };
    expect(parseBackup(JSON.stringify(d))).toMatchObject({ ok: true, summary: '1 workout, 1 routine' });
  });
  it('reminds about backups after 5 workouts or 14 days, and can be snoozed', () => {
    const many = (n: number, at = NOW) => Array.from({ length: n }, (_, i) => sess([], at - i * 1000, `${i}`));
    expect(backupDue(data(), NOW)).toBe(false);
    expect(backupDue(data({ sessions: many(4) }), NOW)).toBe(false);
    expect(backupDue(data({ sessions: many(5) }), NOW)).toBe(true);
    expect(backupDue(data({ sessions: many(1, NOW - 15 * DAY) }), NOW)).toBe(true);
    expect(backupDue(data({ sessions: many(5), backupSnoozedAt: NOW - DAY }), NOW)).toBe(false);
    expect(backupDue(data({ sessions: many(5), lastExportAt: NOW + 1 }), NOW)).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = new Map<string, unknown>();
let failSet: (k: string) => boolean = () => false;
let failGet: (k: string) => boolean = () => false;
let slow = 0;
const nap = () => new Promise((r) => setTimeout(r, slow));
vi.mock('idb-keyval', () => ({
  get: async (k: string) => {
    if (slow) await nap();
    if (failGet(k)) throw new Error('read');
    return structuredClone(db.get(k));
  },
  set: async (k: string, v: unknown) => {
    if (slow) await nap();
    if (failSet(k)) throw new Error('write');
    db.set(k, structuredClone(v));
  },
  del: async (k: string) => void db.delete(k),
}));

import { emptyData } from '../src/store/migrations';
import { parseFile } from '../src/store/backup';
import { readCopy } from '../src/domain/claude/pack';
import type { AppData, Session } from '../src/domain/types';

const DAY = 86_400_000;
const mine = (): AppData => ({
  ...emptyData(),
  routines: [{ id: 'r', name: 'Push', coach: true, coachStamp: 'x', exercises: [{ id: 'e', exerciseId: 'chest-press', name: 'Chest Press Machine', tips: ['t'], sets: 3, reps: 10, repsMax: 12, weight: 25, load: 'level', why: 'yours', restSeconds: 90 }] }],
  sessions: [{ id: 's1', routineId: 'r', routineName: 'Push', startedAt: 1, finishedAt: 2, cursor: 0, exercises: [] } as Session],
  body: { weights: [{ at: 1, kg: 70 }], birthYear: 2000 },
});
const at = (k: string) => db.get(k) as AppData;
const named = (d: AppData, name: string): AppData => ({ ...d, routines: [{ id: name, name, exercises: [] }] });

async function fresh() {
  vi.resetModules();
  const P = await import('../src/store/people');
  const persist = await import('../src/store/persist');
  const { useStore } = await import('../src/store/store');
  const r = await P.start();
  if (r.ok) useStore.getState().hydrate(r.data);
  return { P, persist, st: () => useStore.getState(), people: () => P.usePeople.getState() };
}
const edit = (x: Awaited<ReturnType<typeof fresh>>, name: string) => x.st().commit(name, (d) => named(d, name));

beforeEach(() => {
  db.clear();
  failSet = failGet = () => false;
  slow = 0;
});

describe('before and after the second person', () => {
  it('opens what you already had, where it always was', async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    expect(x.st().data.routines[0].name).toBe('Push');
    expect(x.P.shared(x.people())).toBe(false);
    expect(db.has('steady-people')).toBe(false);
    edit(x, 'Changed');
    await x.persist.flush();
    expect(at('steady-data').routines[0].name).toBe('Changed');
  });
  it('keeps two people apart, and remembers who was open', async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    const id = (await x.P.addPerson(' Amma  ji ', x.P.COLORS[1], 'empty', 'Sam'))!;
    expect(x.people().list.map((p) => p.name)).toEqual(['Sam', 'Amma ji']);
    expect(await x.P.switchTo(id)).toBe('open');
    expect(x.st().data.sessions).toEqual([]);
    edit(x, 'Hers');
    await x.persist.flush();
    expect(at(`steady-data@${id}`).routines[0].name).toBe('Hers');
    expect(at('steady-data').routines[0].name).toBe('Push');
    expect(at('steady-data').sessions).toHaveLength(1);
    const again = await fresh();
    expect(again.people().current).toBe(id);
    expect(again.st().data.routines[0].name).toBe('Hers');
  });
  it('copies workouts without weights, history, coach notes or body info', async () => {
    db.set('steady-data', { ...mine(), settings: { ...mine().settings, levelKg: 7, theme: 'ember' } });
    const x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'copy'))!;
    const d = at(`steady-data@${id}`);
    expect(d.routines[0]).toMatchObject({ name: 'Push', exercises: [{ exerciseId: 'chest-press', sets: 3, reps: 10, repsMax: 12, weight: 0, restSeconds: 90 }] });
    expect(d.routines[0].coach ?? d.routines[0].coachStamp ?? d.routines[0].exercises[0].why).toBeUndefined();
    expect(d.routines[0].id).not.toBe('r');
    expect([d.sessions, d.goals, d.body, d.meals]).toEqual([[], [], { weights: [] }, []]);
    expect(d.settings.levelKg).toBe(7);
    expect(d.settings.theme).not.toBe('ember');
  });
});

describe('switching', () => {
  const two = async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'empty', 'A'))!;
    return { x, id };
  };
  it('saves what was waiting under the right name, even when switching fast', async () => {
    const { x, id } = await two();
    slow = 5;
    edit(x, 'A1');
    const go = x.P.switchTo(id);
    await nap();
    edit(x, 'A2'); // still A: the switch hasn't happened yet
    await go;
    edit(x, 'B1');
    const back = x.P.switchTo('me');
    const forth = x.P.switchTo(id);
    await Promise.all([back, forth]);
    edit(x, 'B2');
    await x.persist.flush();
    expect(at('steady-data').routines[0].name).toBe('A2');
    expect(at(`steady-data@${id}`).routines[0].name).toBe('B2');
  });
  it('stays put when the last change can’t be saved', async () => {
    const { x, id } = await two();
    failSet = (k) => k === 'steady-data';
    edit(x, 'A1');
    expect(await x.P.switchTo(id)).toBe('unsaved');
    expect(x.people().current).toBe('me');
    expect(x.st().data.routines[0].name).toBe('A1');
    failSet = () => false;
    expect(await x.P.switchTo(id)).toBe('open');
    expect(at('steady-data').routines[0].name).toBe('A1');
    expect(at(`steady-data@${id}`).routines).toEqual([]);
  });
  it('a save that fails while you switch never lands with the other person', async () => {
    const { x, id } = await two();
    slow = 10;
    failSet = (k) => k === 'steady-data';
    edit(x, 'A1');
    void x.persist.flush();
    expect(await x.P.switchTo(id)).toBe('unsaved');
    expect(at(`steady-data@${id}`).routines).toEqual([]);
  });
  it('stays put when the other person can’t be read, and never saves over them', async () => {
    const { x, id } = await two();
    db.set(`steady-data@${id}`, 'garbage');
    expect(await x.P.switchTo(id)).toBe('unreadable');
    expect(x.people().current).toBe('me');
    expect(await x.P.switchTo(id, undefined, true)).toBe('open');
    expect(x.st().loadFailed).toBe(true);
    edit(x, 'Oops');
    await x.persist.flush();
    expect(db.get(`steady-data@${id}`)).toBe('garbage');
    expect(await x.P.switchTo('me')).toBe('open');
    expect(x.st().loadFailed).toBe(false);
    expect(x.st().data.routines[0].name).toBe('Push');
  });
  it('undo can’t reach the other person', async () => {
    const { x, id } = await two();
    edit(x, 'A1');
    await x.P.switchTo(id);
    x.st().undo();
    expect(x.st().data.routines).toEqual([]);
    expect(x.st().past).toEqual([]);
  });
  it('keeps a running workout for when you come back', async () => {
    const { x, id } = await two();
    x.st().startWorkout('r');
    x.st().logSet(0, { reps: 8, weight: 25, goodForm: true, at: 1 });
    await x.P.switchTo(id);
    expect(x.st().data.active).toBeNull();
    await x.P.switchTo('me');
    expect(x.st().data.active!.exercises[0].sets).toHaveLength(1);
  });
  it('restore points stay with their person', async () => {
    const { x, id } = await two();
    await x.persist.addPoint('Mine', mine());
    await x.P.switchTo(id);
    expect(await x.persist.listPoints()).toEqual([]);
    await x.persist.addPoint('Hers', named(emptyData(), 'H'));
    expect((await x.persist.listPoints()).map((p) => p.reason)).toEqual(['Hers']);
    expect((await x.persist.listPoints('me')).map((p) => p.reason)).toEqual(['Mine']);
  });
});

describe('the phone’s steps', () => {
  it('always go to the phone’s owner', async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'empty'))!;
    await x.P.switchTo(id);
    await x.P.phoneSteps({ at: 5000, days: { '2027-01-02': 8123 } });
    expect(x.st().data.daily).toEqual({});
    expect(at('steady-data').daily['2027-01-02'].steps).toBe(8123);
    await x.P.switchTo('me');
    await x.P.phoneSteps({ at: 6000, days: { '2027-01-02': 9000 } });
    expect(x.st().data.daily['2027-01-02'].steps).toBe(9000);
  });
});

describe('removing', () => {
  it('keeps someone for 30 days, brings them back, and then clears everything', async () => {
    db.set('steady-data', mine());
    let x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'empty'))!;
    await x.P.switchTo(id);
    edit(x, 'Hers');
    expect(await x.P.removePerson(id)).toBe(true);
    expect(x.people().current).toBe('me');
    expect(x.P.here(x.people().list)).toHaveLength(1);
    expect(await x.P.bringBack(id)).toBe(true);
    await x.P.switchTo(id);
    expect(x.st().data.routines[0].name).toBe('Hers');
    await x.P.removePerson(id);
    await x.P.start(Date.now() + 29 * DAY);
    await new Promise((r) => setTimeout(r, 20));
    expect(db.has(`steady-data@${id}`)).toBe(true);
    await x.P.start(Date.now() + 31 * DAY);
    await new Promise((r) => setTimeout(r, 20));
    expect([...db.keys()].filter((k) => k.includes(id))).toEqual([]);
    expect(x.people().list).toHaveLength(1);
    expect(at('steady-data').sessions).toHaveLength(1);
  });
  it('never the first person, or someone who’s still on the list', async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'empty'))!;
    expect(await x.P.removePerson('me')).toBe(false);
    expect(await x.P.forget('me')).toBe(false);
    expect(await x.P.forget(id)).toBe(false);
    expect(db.has(`steady-data@${id}`)).toBe(true);
  });
});

describe('when the list can’t be read', () => {
  it('opens yours and leaves the list alone', async () => {
    db.set('steady-data', mine());
    db.set('steady-people', { current: 'b', list: 'broken' });
    const x = await fresh();
    expect(x.st().data.routines[0].name).toBe('Push');
    expect(await x.P.addPerson('B', x.P.COLORS[1], 'empty')).toBeNull();
    expect(db.get('steady-people')).toEqual({ current: 'b', list: 'broken' });
  });
  it('adds nobody when their data can’t be stored', async () => {
    const x = await fresh();
    failSet = (k) => k.startsWith('steady-data@');
    expect(await x.P.addPerson('B', x.P.COLORS[1], 'empty')).toBeNull();
    expect(x.people().list).toHaveLength(1);
  });
});

describe('backups', () => {
  const file = (people: unknown[]) => JSON.stringify({ steadyFamily: 1, people });
  it('reads one person, everyone, and turns away the rest', () => {
    expect(parseFile(JSON.stringify(mine()))).toMatchObject({ ok: true, summary: '1 workout, 1 routine' });
    expect(parseFile(file([{ id: 'me', name: 'A', color: '#fff', data: mine() }]))).toMatchObject({ ok: true, people: [{ id: 'me', name: 'A' }] });
    for (const bad of ['nope', file([]), file([{ id: '../x', data: mine() }]), file([{ id: 'a', data: mine() }, { id: 'a', data: mine() }]), file([{ id: 'a', data: { sessions: 1 } }]), JSON.stringify({ steadyFamily: 2, people: [] })]) expect(parseFile(bad).ok).toBe(false);
  });
  it('puts everyone on a new phone', async () => {
    const x = await fresh();
    expect(await x.P.importPeople([{ id: 'me', name: 'A', color: x.P.COLORS[2], data: mine() }, { id: 'bb1', name: 'B', color: 'url(x)', data: named(emptyData(), 'Hers') }])).toEqual([]);
    expect(x.people().list).toEqual([{ id: 'me', name: 'A', color: x.P.COLORS[2] }, { id: 'bb1', name: 'B', color: x.P.COLORS[0] }]);
    expect(x.st().data.routines[0].name).toBe('Push');
    expect(at('steady-data@bb1').routines[0].name).toBe('Hers');
  });
  it('keeps a restore point of whoever is replaced, and brings a removed person back', async () => {
    db.set('steady-data', mine());
    const x = await fresh();
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'copy'))!;
    await x.P.removePerson(id);
    expect(await x.P.importPeople([{ id, name: 'Other', color: '', data: named(emptyData(), 'New') }])).toEqual([]);
    expect(at(`steady-data@${id}`).routines[0].name).toBe('New');
    expect(await x.persist.listPoints(id)).toHaveLength(1);
    expect(x.P.here(x.people().list).map((p) => p.name)).toContain('B');
  });
  it('tells the coach page’s reader that it wants one person', async () => {
    const r = await readCopy(file([{ id: 'me', data: mine() }]));
    expect(r).toMatchObject({ ok: false, why: expect.stringContaining('one person at a time') });
  });
});

describe('Claude’s changes', () => {
  it('each person has their own mark, short enough to come back whole', async () => {
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
    const x = await fresh();
    const { home, homeOf } = await import('../src/claude');
    const id = (await x.P.addPerson('B', x.P.COLORS[1], 'empty'))!;
    expect(homeOf()).toBe(home());
    await x.P.switchTo(id);
    expect(homeOf()).toBe(`${home()}-${id}`);
    expect(homeOf().length).toBeLessThanOrEqual(40);
    vi.unstubAllGlobals();
  });
});

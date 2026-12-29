import { beforeEach, describe, expect, it } from 'vitest';
import { readSteps, withPhoneSteps, refreshLink } from '../src/domain/phoneSteps';
import { understand } from '../src/domain/helper/understand';
import { addDays, dayKey } from '../src/domain/week';
import { migrate } from '../src/store/migrations';
import { nextRoutine, useStore } from '../src/store/store';
import type { AppData } from '../src/domain/types';
import { NOW, sample } from './helperData';

const s = () => useStore.getState();
const fresh = (d: AppData) => useStore.setState({ data: d, past: [], toast: null, ready: true });
const key = (ago: number, now = NOW) => dayKey(addDays(now, -ago));

describe('choosing a workout', () => {
  beforeEach(() => fresh({ ...sample(), nextRoutineIndex: 0 }));

  it('lasts for today only, and the order goes on from it', () => {
    expect(nextRoutine(s().data)!.id).toBe('push');
    s().pickWorkout('legs');
    expect(nextRoutine(s().data)!.id).toBe('legs');
    expect(nextRoutine(s().data, addDays(Date.now(), 1))!.id).toBe('push');
    s().startWorkout('legs');
    s().logSet(0, { reps: 5, weight: 0, goodForm: true, at: Date.now() });
    s().finishWorkout();
    expect(s().data.picked).toBeUndefined();
    expect(nextRoutine(s().data)!.id).toBe('fa');
  });

  it('can be taken back, and a deleted routine falls back to the usual order', () => {
    s().pickWorkout('legs');
    s().pickWorkout(null);
    expect(nextRoutine(s().data)!.id).toBe('push');
    s().pickWorkout('legs');
    s().deleteRoutine('legs');
    expect(nextRoutine(s().data)!.id).toBe('push');
    expect(nextRoutine({ ...s().data, routines: [] })).toBeNull();
  });

  it('Ask Steady can do it too', () => {
    for (const t of ['do Legs today', 'I want to do legs today', 'make Legs today’s workout', 'let’s do legs today instead', 'switch to Legs for today']) {
      const r = understand(t, sample(), { now: NOW });
      expect(r.kind, t).toBe('do');
      if (r.kind === 'do') {
        expect(r.data.picked, t).toEqual({ day: dayKey(NOW), routineId: 'legs' });
        expect(r.missed, t).toEqual([]);
        expect(r.data.routines, t).toHaveLength(sample().routines.length);
      }
    }
  });
});

describe('steps from the phone', () => {
  const link = (steps: string, at = NOW) => `#steps=${steps}&at=${at}`;

  it('takes today and the last week', () => {
    expect(readSteps(link(`${key(0)}:8123,${key(6)}:4000`), NOW)).toEqual({ at: NOW, days: { [key(0)]: 8123, [key(6)]: 4000 } });
  });

  it('ignores anything that can’t be right', () => {
    const days = (h: string) => readSteps(h, NOW)?.days ?? null;
    expect(days(link(`${key(7)}:5000,${key(-1)}:5000`))).toEqual({});
    expect(days(link(`${key(0)}:0,${key(1)}:100001,${key(2)}:-5,${key(3)}:12.5,${key(4)}:abc,junk`))).toEqual({});
    expect(days(link(`${key(0)}:5000`, addDays(NOW, -1)))).toBeNull(); // an old link
    expect(days(link(`${key(0)}:5000`, NOW + 600_000))).toBeNull(); // from the future
    expect(days(`#steps=${key(0)}:5000`)).toBeNull();
    expect(days('#schedule')).toBeNull();
    expect(days('')).toBeNull();
  });

  it('replaces typed numbers, keeps the rest of the day, and never goes back to an older reading', () => {
    const d = { ...sample(), daily: { [key(0)]: { steps: 3000, water: 4 }, [key(1)]: { steps: 7000 } } } as AppData;
    const a = withPhoneSteps(d, { at: NOW, days: { [key(0)]: 8123 } });
    expect(a.daily[key(0)]).toEqual({ steps: 8123, water: 4, phoneAt: NOW });
    expect(a.daily[key(1)]).toEqual({ steps: 7000 });
    expect(withPhoneSteps(a, { at: NOW, days: { [key(0)]: 5 } })).toBe(a);
    expect(withPhoneSteps(a, { at: NOW - 1, days: { [key(0)]: 5 } })).toBe(a);
  });

  it('typing still works, and undoing something else keeps your steps', () => {
    fresh(sample());
    const at = Date.now();
    const k = dayKey(at);
    s().addWater(k, 1);
    s().takePhoneSteps({ at, days: { [k]: 6000 } });
    s().undo();
    expect(s().data.daily[k]?.water ?? 0).toBe(0);
    expect(s().data.daily[k].steps).toBe(6000);
    s().setSteps(6500, k);
    expect(s().data.daily[k]).toMatchObject({ steps: 6500 });
    expect(s().data.daily[k].phoneAt).toBeUndefined();
  });

  it('survives a backup, and old data opens without it', () => {
    const d = withPhoneSteps(sample(), { at: NOW, days: { [key(0)]: 8123 } });
    expect(migrate(JSON.parse(JSON.stringify(d)))).toEqual(JSON.parse(JSON.stringify(d)));
    expect(migrate(JSON.parse(JSON.stringify(sample()))).phoneStepsAt).toBeUndefined();
  });

  it('the refresh link only wakes the helper, with help as the fallback', () => {
    expect(refreshLink('https://x.test/a#b')).toBe('intent://read#Intent;scheme=steady-steps;package=app.steady.steps;S.browser_fallback_url=https%3A%2F%2Fx.test%2Fa%23b;end');
  });
});

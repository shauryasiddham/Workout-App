import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { examples, understand } from '../src/domain/helper/understand';
import { buildRoutine, FOCUS_NAMES, minutesOf, type Focus } from '../src/domain/helper/build';
import { canDo, GEAR, type Gear } from '../src/domain/gear';
import { findExercise } from '../src/domain/library';
import { isStretch, MUSCLE_IDS } from '../src/domain/muscles';
import { emptyData } from '../src/store/migrations';
import type { AppData } from '../src/domain/types';
import { NOW, sample } from './helperData';

const FILE = 'tests/helperPhrases.json';
const ask = (t: string, d = sample(), more = {}) => understand(t, d, { now: NOW, ...more });
/** What a request does, in one short line. */
function outcome(t: string): string {
  const r = ask(t);
  if (r.kind === 'pick') return `PICK ${r.question} ${r.options.map((o) => o.label).join(' | ')}`;
  if (r.kind === 'cannot') return `CANNOT ${r.message}`;
  if (r.kind === 'lost') return 'LOST';
  return [r.lines.join(' / '), r.confirm && `ASKS ${r.confirm}`, r.missed.length && `MISSED ${r.missed.join(',')}`, r.go && `OPEN ${r.go.to.replace(/\/routine\/[a-z0-9]{9,}/, '/routine/NEW')}`, r.start && `START ${r.start.name}`, r.undo && 'UNDO']
    .filter(Boolean)
    .join(' · ');
}

describe('Ask Steady', () => {
  // Every line of this file was read by hand. After changing the rules, run with UPDATE_PHRASES=1 and read the diff.
  it('does exactly what each phrase should', () => {
    const saved = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, string>;
    const now = Object.fromEntries(Object.keys(saved).map((k) => [k, outcome(k)]));
    if (process.env.UPDATE_PHRASES) writeFileSync(FILE, JSON.stringify(now, null, 1) + '\n');
    else expect(now).toEqual(saved);
    expect(Object.keys(saved).length).toBeGreaterThan(300);
    expect(existsSync(FILE)).toBe(true);
  });

  it('understands every example it shows', () => {
    for (const e of examples(sample())) {
      const r = ask(e.text);
      expect(['do', 'pick'], e.text).toContain(r.kind);
      if (r.kind === 'do') expect(r.missed, e.text).toEqual([]);
    }
    for (const e of examples(emptyData())) expect(ask(e.text, emptyData()).kind, e.text).not.toBe('lost');
  });

  it('continues after a question is answered', () => {
    const first = ask('swap squats for something easier and set rest to 60');
    expect(first.kind).toBe('pick');
    if (first.kind !== 'pick') return;
    const r = ask('swap squats for something easier and set rest to 60', sample(), { choices: { [first.key]: 'goblet-squat' } });
    expect(r.kind === 'do' && r.lines).toEqual(['Swapped Goblet Squat for Bodyweight Squat in Full Body A.', 'Rest between sets is 1 minute now.']);
  });

  it('remembers what "it" is', () => {
    const r = ask('make it shorter', sample(), { last: 'legs' });
    expect(r.kind === 'do' && r.lines[0]).toMatch(/^Legs takes about/);
  });

  it('swaps in the running workout only when told to', () => {
    const d = sample();
    const e = d.routines[0].exercises[0];
    d.active = { id: 'a', routineId: 'push', routineName: 'Push', startedAt: NOW, cursor: 0, exercises: [{ exerciseId: e.exerciseId, name: e.name, targetSets: 3, targetReps: 8, targetWeight: 0, sets: [] }] };
    const here = ask('swap this one for push-ups', d);
    expect(here.kind === 'do' && here.data.active!.exercises[0].exerciseId).toBe('push-up');
    expect(here.kind === 'do' && here.data.routines).toBe(d.routines);
    const saved = ask('swap bench press for dumbbell fly', d);
    expect(saved.kind === 'do' && saved.data.active).toBe(d.active);
    expect(saved.kind === 'do' && saved.lines[1]).toMatch(/stays as it is/);
    expect(ask('start legs', d).kind).toBe('cannot');
  });

  it('never loses anything without asking, whatever you type', () => {
    const words = Object.keys(JSON.parse(readFileSync(FILE, 'utf8'))).flatMap((k) => k.split(' '));
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const d = sample();
    d.meals = [{ id: 'm', day: '2026-06-16', at: NOW - 9e7, slot: 'lunch', text: 'Dal', amount: 2, groups: ['protein'] }];
    const before = JSON.stringify(d);
    const size = (x: AppData) => [x.routines.length, x.sessions.length, x.goals.length, x.meals.length, x.body.weights.length, x.restLog.length];
    for (let i = 0; i < 4000; i++) {
      const text = Array.from({ length: 1 + rnd(8) }, () => words[rnd(words.length)]).join(' ');
      const r = ask(text, d);
      if (r.kind !== 'do') continue;
      if (size(r.data).some((n, k) => n < size(d)[k])) expect(r.confirm, text).toBeTruthy();
      if (size(r.data).some((n, k) => n < size(d)[k])) expect(r.guard, text).toBe(true);
      expect(r.data.sessions.length > d.sessions.length, text).toBe(false);
    }
    expect(JSON.stringify(d)).toBe(before);
  }, 60_000);
});

describe('built routines', () => {
  const kits: Gear[][] = [[], ['dumbbells'], ['bands'], ['kettlebell'], ['bar'], ['barbell', 'bench'], ['machines', 'cable', 'lat-pulldown'], ['dumbbells', 'bench', 'step', 'chairs'], GEAR.map((g) => g.id)];
  const areas = [...(Object.keys(FOCUS_NAMES) as Focus[]), ...MUSCLE_IDS];
  const withGear = (gear: Gear[]): AppData => ({ ...emptyData(), profile: { gear, goals: [], paths: { pull: 0, push: 0, legs: 0, core: 0 }, sessionMinutes: 25, coach: false } });

  it('only use what you have, never repeat, and fit the time', () => {
    let built = 0;
    const off: string[] = [];
    for (const gear of kits)
      for (const f of areas)
        for (const minutes of [10, 20, 30, 45, 60]) {
          const r = buildRoutine(withGear(gear), { stretch: false, rest: false, focus: [f], minutes });
          if (!r) continue;
          built++;
          const ids = r.exercises.map((e) => e.exerciseId);
          expect(new Set(ids).size, `${f} ${minutes}`).toBe(ids.length);
          for (const id of ids) {
            expect(canDo(findExercise(id)!, gear), `${id} with ${gear}`).toBe(true);
            expect(isStretch(id)).toBe(false);
          }
          for (const e of r.exercises) expect(e.sets).toBeLessThanOrEqual(5);
          // a small area can run out of exercises (all at 5 sets); anything else has to be close
          if (Math.abs(minutesOf(r) - minutes) > 5 && r.exercises.some((e) => e.sets < 5)) off.push(`${gear}/${f}/${minutes}: ${minutesOf(r)}`);
        }
    expect(built).toBeGreaterThan(1200);
    expect(off).toEqual([]);
  });

  it('stretches fit the time and stay for rest days', () => {
    for (const f of areas.filter((x) => x !== 'cardio'))
      for (const minutes of [5, 10, 15, 20]) {
        const r = buildRoutine(emptyData(), { stretch: true, rest: true, focus: [f], minutes })!;
        if (!r) continue;
        expect(r.rest).toBe(true);
        expect(r.exercises.every((e) => isStretch(e.exerciseId))).toBe(true);
        expect(new Set(r.exercises.map((e) => e.exerciseId)).size).toBe(r.exercises.length);
        expect(minutesOf(r)).toBeLessThanOrEqual(minutes * 1.35 + 1);
      }
    expect(minutesOf(buildRoutine(emptyData(), { stretch: true, rest: true, focus: ['full'] })!)).toBeGreaterThanOrEqual(10);
  });

  it('leaves out what you asked to leave out', () => {
    for (const no of ['machine', 'barbell', 'dumbbell'] as const) {
      const r = buildRoutine(withGear(GEAR.map((g) => g.id)), { stretch: false, rest: false, focus: ['full'], minutes: 60, no: [no] })!;
      expect(r.exercises.some((e) => findExercise(e.exerciseId)!.equipment === no)).toBe(false);
    }
  });
});

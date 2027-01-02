import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

import { aimFor, aimHit, type AimContext, type Plan } from '../src/domain/aim';
import { nextStep, reviewWorkout } from '../src/domain/review';
import { betterToday, readyWhen, recovery } from '../src/domain/recovery';
import { stuckOnes } from '../src/domain/stuck';
import { learn, parseMeal, slotFor } from '../src/domain/foods';
import { eatingWeek, favourites, IDEAS } from '../src/domain/eating';
import { weekReport } from '../src/domain/report';
import { reportDue, reportWeeks } from '../src/domain/weekly';
import { thenVsNow } from '../src/domain/compare';
import { findExercise } from '../src/domain/library';
import { emptyData, migrate, SCHEMA_VERSION } from '../src/store/migrations';
import { parseBackup, summarise } from '../src/store/backup';
import { dayKey, weekKey, weekStart } from '../src/domain/week';
import type { Amount, AppData, Meal, MealSlot, Routine, RoutineExercise, Session, SessionExercise } from '../src/domain/types';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 16, 12).getTime(); // Wednesday
type P = Partial<SessionExercise> & { good?: boolean; w?: number };
const ex = (id: string, reps: number[], p: P = {}): SessionExercise => {
  const { good = true, w = 0, ...rest } = p;
  return { exerciseId: id, name: findExercise(id)?.name ?? id, targetSets: reps.length || 3, targetReps: 8, targetWeight: w, kind: findExercise(id)?.kind, sets: reps.map((r) => ({ reps: r, weight: w, goodForm: good, at: NOW })), ...rest };
};
const sess = (exercises: SessionExercise[], at = NOW - 2 * DAY, extra: Partial<Session> = {}): Session => ({ id: `s${at}`, routineId: 'r', routineName: 'R', startedAt: at - HOUR, finishedAt: at, cursor: 0, exercises, ...extra });
const data = (p: Partial<AppData> = {}): AppData => ({ ...emptyData(), ...p });
const ctx = (sessions: Session[], p: Partial<AimContext> = {}): AimContext => ({ sessions, levelKg: 5, units: 'kg', gear: [], now: NOW, ...p });
const plan = (id: string, p: Partial<Plan> = {}): Plan => ({ exerciseId: id, reps: 8, weight: 0, sets: 3, kind: findExercise(id)?.kind, ...p });
const aim = (p: Plan, e: SessionExercise, c: Partial<AimContext> = {}) => aimFor(p, ctx([sess([e])], c));

describe('today’s target', () => {
  it('did 8 each last time → 9 today', () => {
    expect(aim(plan('push-up'), ex('push-up', [8, 8, 8]))).toEqual({ reps: 9, weight: 0, kind: 'up' });
    expect(aim(plan('push-up', { reps: 12 }), ex('push-up', [8, 8, 7], { targetReps: 12 })).reps).toBe(9);
    expect(aim(plan('push-up', { reps: 6, repsMax: 12 }), ex('push-up', [8, 8, 8], { targetReps: 6, targetRepsMax: 12 })).reps).toBe(9);
  });
  it('starts at the plan the first time', () => {
    expect(aimFor(plan('push-up'), ctx([]))).toEqual({ reps: 8, weight: 0, kind: 'first' });
  });
  it('stops at the top of a range, and says it’s covered', () => {
    const p = plan('chest-press', { reps: 8, repsMax: 12, weight: 10, load: 'level' });
    const last = (r: number[]) => ex('chest-press', r, { w: 10, load: 'level', targetRepsMax: 12 });
    expect(aim(p, last([12, 12, 11]))).toMatchObject({ reps: 12, kind: 'up' });
    expect(aim(p, last([12, 12, 12]))).toMatchObject({ reps: 12, kind: 'top' });
    expect(aim({ ...p, weight: 15 }, last([12, 12, 12]))).toEqual({ reps: 5, weight: 15, kind: 'newweight', test: true });
  });
  it('uses the weight you really lift when the plan never changed', () => {
    const e = ex('bench-press', [8, 8, 8], { w: 0, targetReps: 10, targetWeight: 30 });
    e.sets.forEach((s) => (s.weight = 40));
    expect(aim(plan('bench-press', { reps: 10, weight: 30 }), e)).toEqual({ reps: 9, weight: 40, kind: 'up' });
    e.sets.forEach((s) => (s.weight = 20));
    expect(aim(plan('bench-press', { reps: 10, weight: 30 }), e)).toEqual({ reps: 9, weight: 20, kind: 'up' });
  });
  it('holds go up 5 seconds', () => {
    expect(aim(plan('plank', { reps: 40 }), ex('plank', [30, 30, 30], { targetReps: 40 })).reps).toBe(35);
  });
  it('never adds after hard, painful, messy or unfinished sets', () => {
    const p = plan('push-up', { reps: 12 });
    expect(aim(p, ex('push-up', [8, 8, 8], { feel: 'hard', targetReps: 12 }))).toMatchObject({ reps: 8, kind: 'same' });
    expect(aim(p, ex('push-up', [8, 8, 8], { feel: 'pain', targetReps: 12 }))).toMatchObject({ reps: 8, kind: 'same' });
    expect(aim(p, ex('push-up', [8, 8, 8], { good: false, targetReps: 12 }))).toMatchObject({ reps: 8, kind: 'same' });
    expect(aim(p, ex('push-up', [8, 8], { targetSets: 3, targetReps: 12 }))).toMatchObject({ reps: 8, kind: 'sets' });
  });
  it('eases back in after 3 weeks off', () => {
    expect(aimFor(plan('push-up'), ctx([sess([ex('push-up', [8, 8, 8])], NOW - 30 * DAY)]))).toMatchObject({ reps: 8, kind: 'back' });
  });
  it('tired: a little less, and that day doesn’t count next time', () => {
    const p = plan('push-up', { reps: 12 });
    const good = sess([ex('push-up', [10, 10, 10], { targetReps: 12 })], NOW - 4 * DAY);
    expect(aimFor(p, ctx([good], { readiness: 'tired' }))).toMatchObject({ reps: 9, kind: 'tired' });
    expect(aimFor(p, ctx([good], { readiness: 'fresh' })).reps).toBe(11);
    const tired = sess([ex('push-up', [6, 6, 6], { targetReps: 12 })], NOW - DAY, { readiness: 'tired' });
    expect(aimFor(p, ctx([good, tired])).reps).toBe(11);
  });
  it('lighter week takes about 10% off, then returns by itself', () => {
    const p = plan('bench-press', { reps: 8, weight: 60 });
    const e = ex('bench-press', [7, 7, 7], { w: 60 });
    expect(aim(p, e, { easing: { 'bench-press': NOW + DAY } })).toMatchObject({ weight: 55, kind: 'light' });
    expect(aim(p, e, { easing: { 'bench-press': NOW - 1 } })).toMatchObject({ weight: 60, reps: 8, kind: 'up' });
    expect(aim(plan('lat-pulldown', { weight: 5, load: 'level' }), ex('lat-pulldown', [7, 7, 7], { w: 5, load: 'level' }), { easing: { 'lat-pulldown': NOW + DAY } })).toMatchObject({ weight: 5, reps: 7 });
  });
  it('the review promises exactly what the workout page shows', () => {
    const cases: [string, number[], P][] = [
      ['push-up', [8, 8, 8], {}],
      ['push-up', [8, 8, 7], { targetReps: 12 }],
      ['plank', [20, 25, 20], { targetReps: 40 }],
      ['chest-press', [10, 10, 9], { w: 10, load: 'level', targetRepsMax: 12 }],
      ['bench-press', [6, 6], { w: 40, targetSets: 3 }],
      ['push-up', [8, 8, 8], { good: false, targetReps: 10 }],
    ];
    for (const [id, reps, o] of cases) {
      const e = ex(id, reps, o);
      const a = aim({ exerciseId: id, reps: e.targetReps, repsMax: e.targetRepsMax, weight: e.targetWeight, sets: e.targetSets, kind: e.kind, load: e.load }, e);
      expect(nextStep(e, 0, data(), false, NOW)!.text, `${id} ${reps}`).toMatch(new RegExp(`\\b${a.reps} (reps|s)\\b`));
    }
  });
  it('knows when a target was hit', () => {
    const e = ex('push-up', [9, 9, 9], { aim: { reps: 9, weight: 0, kind: 'up' } });
    expect(aimHit(e)).toBe(true);
    expect(aimHit(ex('push-up', [9, 9, 8], { aim: e.aim }))).toBe(false);
    expect(aimHit(ex('push-up', [9]))).toBeNull();
    const s = sess([e]);
    expect(reviewWorkout(s, data({ sessions: [s] })).highlights).toContain('Target hit: Push-up');
  });
});

describe('recovery', () => {
  const at = (h: number, sets = [8, 8, 8]) => [sess([ex('push-up', sets)], NOW - h * HOUR)];
  it('about 2 days for good work, 1 for a little', () => {
    const chest = (h: number, s?: number[]) => recovery(at(h, s), [], NOW).get('chest')!.state;
    expect([1, 23, 25, 47, 49].map((h) => chest(h))).toEqual(['trained', 'trained', 'recovering', 'recovering', 'ready']);
    expect(chest(5, [8])).toBe('recovering');
    expect(chest(25, [8])).toBe('ready');
    expect(recovery(at(1), [], NOW).get('quads')!.state).toBe('ready');
    expect(readyWhen(recovery(at(1), [], NOW).get('chest')!, NOW)).toMatch(/2 days/);
  });
  const r = (id: string, e: string): Routine => ({ id, name: id, exercises: [{ id: e, exerciseId: e, name: e, tips: [], sets: 3, reps: 8, weight: 0 } as RoutineExercise] });
  it('offers a more rested routine, only when it’s clearly better', () => {
    const push = r('Push', 'push-up');
    const legs = r('Legs', 'bw-squat');
    expect(betterToday(push, [push, legs], at(5), [], NOW)?.id).toBe('Legs');
    expect(betterToday(legs, [push, legs], at(5), [], NOW)).toBeNull();
    expect(betterToday(push, [push, legs], at(60), [], NOW)).toBeNull();
    expect(betterToday(push, [push], at(5), [], NOW)).toBeNull();
  });
});

describe('stuck detector', () => {
  const routine = (p: Partial<RoutineExercise> = {}): Routine => ({ id: 'r', name: 'R', exercises: [{ id: 'e', exerciseId: 'bench-press', name: 'Bench Press', tips: [], sets: 3, reps: 8, repsMax: 12, weight: 40, ...p }] });
  const run = (reps: number[][], step = 5, extra: (i: number) => { s?: Partial<Session>; e?: P } = () => ({})) =>
    reps.map((r, i) => sess([ex('bench-press', r, { w: 40, targetRepsMax: 12, ...extra(i).e })], NOW - (reps.length - 1 - i) * step * DAY - DAY, extra(i).s));
  const same = [9, 9, 9];
  it('4 workouts and 2 weeks without progress', () => {
    const [s] = stuckOnes(data({ routines: [routine()], sessions: run([same, same, same, same]) }), NOW);
    expect(s).toMatchObject({ name: findExercise('bench-press')!.name, times: 4, best: '9 reps @ 40 kg' });
    expect(s.fixes.reps!.change).toEqual({ kind: 'set', patch: { reps: 6, repsMax: 8, weight: 42.5 } });
    expect(s.fixes.swap).toBeTruthy();
  });
  it('no false alarms', () => {
    const none = (sessions: Session[], p: Partial<AppData> = {}) => expect(stuckOnes(data({ routines: [routine()], sessions, ...p }), NOW)).toEqual([]);
    none(run([same, same, same])); // too few
    none(run([same, same, same, same], 2)); // too soon
    none(run([same, same, same, [10, 9, 9]])); // one more rep
    none(run([same, same, same, same], 5, (i) => (i === 1 ? { s: { readiness: 'tired' } } : {}))); // a tired day
    none(run([same, same, same, same], 5, (i) => (i === 3 ? { e: { eased: true } } : {}))); // lighter week
    none(run([same, same, same, same]), { easing: { 'bench-press': NOW + DAY } });
    none(run([same, same, same, same]), { routines: [routine({ reps: 6, repsMax: 8 })] }); // plan just changed
    none(run([[12, 12, 12], [12, 12, 12], [12, 12, 12], [12, 12, 12]])); // ready to go up
  });
});

describe('food words', () => {
  // prettier-ignore
  const MEALS: [string, string][] = [
    ['chicken rice and salad', 'protein,grains,veg'], ['dal rice', 'protein,grains'], ['Daal, chawal', 'protein,grains'], ['2 rotis with sabzi', 'grains,veg'], ['chapathi and dhal', 'protein,grains'],
    ['paneer butter masala with naan', 'protein,grains,dairy'], ['palak paneer', 'protein,veg,dairy'], ['chicken biriyani', 'protein,grains'], ['biryani and raita', 'protein,grains,veg,dairy'], ['masala dosa', 'protein,grains'],
    ['idli sambhar', 'protein,grains,veg'], ['poha', 'grains,veg'], ['upma and chai', 'grains,veg'], ['aloo paratha with curd', 'grains,veg,dairy'], ['rajma chawal', 'protein,grains'], ['chole bhature', 'protein,grains,fried'],
    ['samosas', 'fried'], ['pani puri', 'veg,fried'], ['gulab jamun', 'sweets'], ['mango lassi', 'dairy,drink'], ['lassi', 'dairy,drink'], ['chai', ''], ['black coffee', ''], ['curd rice', 'grains,dairy'], ['egg bhurji and toast', 'protein,grains'],
    ['bhindi fry', 'veg'], ['fish fry', 'protein,fried'], ['fried chicken', 'protein,fried'], ['chicken curry & rice', 'protein,grains'], ['mutton curry', 'protein'], ['keema paratha', 'protein,grains'], ['kheer', 'sweets'], ['vada pav', 'fried'],
    ['pav bhaji', 'grains,veg'], ['dhokla', 'protein,grains'], ['khichdi', 'protein,grains'], ['banana', 'fruit'], ['bananas and milk', 'fruit,dairy'], ['oats with banana', 'grains,fruit'], ['eggs on toast', 'protein,grains'],
    ['3 boiled eggs', 'protein'], ['burger and fries', 'protein,grains,fried'], ['burger fries coke', 'protein,grains,fried,drink'], ['pizza', 'grains,dairy'], ['pasta', 'grains'], ['maggi', 'grains'], ['cheese sandwich', 'grains,dairy'],
    ['ice cream', 'sweets'], ['chocolate cake', 'sweets'], ['orange juice', 'drink'], ['diet coke', ''], ['apple', 'fruit'], ['green salad', 'veg'], ['tomato soup', 'veg'], ['protein shake', 'protein'], ['chicken without rice', 'protein'],
    ['rice, no curry', 'grains'], ['sabji roti dahi', 'grains,veg,dairy'], ['chiken rice', 'protein,grains'], ['panner tikka', 'protein,dairy'], ['strawbery smoothie', 'fruit,dairy'], ['French Fries!!', 'fried'], ['momos', 'protein,grains'], ['nimbu pani', ''],
  ];
  it(`recognises ${MEALS.length} typed meals`, () => {
    const wrong = MEALS.map(([t, want]) => [t, parseMeal(t).groups.join(','), want]).filter(([, a, b]) => a !== b);
    expect(wrong).toEqual([]);
    for (const [t] of MEALS) expect(parseMeal(t).none, t).toBe(false);
  });
  it('says so when it doesn’t know', () => {
    expect(parseMeal('zorblax')).toEqual({ groups: [], unknown: ['zorblax'], none: true });
    expect(parseMeal('')).toMatchObject({ none: true });
    expect(parseMeal('constructor').none).toBe(true);
    expect(parseMeal('rice and zorblax')).toEqual({ groups: ['grains'], unknown: ['zorblax'], none: false });
  });
  it('remembers what you teach it', () => {
    let mem = learn('mum’s special', ['protein', 'veg'], {});
    expect(parseMeal('Mum’s Special', mem).groups).toEqual(['protein', 'veg']);
    mem = learn('rice and zorblax', ['grains', 'protein'], mem);
    expect(parseMeal('zorblax with roti', mem).groups).toEqual(['protein', 'grains']);
    mem = learn('chai', ['drink'], mem);
    expect(parseMeal('samosa and chai', mem).groups).toEqual(['fried', 'drink']);
    expect(learn('dal rice', ['protein', 'grains'], mem)).toBe(mem); // already right
    expect(parseMeal('plain water', learn('zzz', [], {})).none).toBe(false);
    expect(parseMeal('zzz', learn('zzz', [], {})).none).toBe(false); // "nothing to note" is an answer too
  });
  it('guesses the meal from the time', () => {
    expect([7, 13, 17, 20, 1].map((h) => slotFor(new Date(2026, 11, 16, h).getTime()))).toEqual(['breakfast', 'lunch', 'snack', 'dinner', 'snack']);
  });
});

const MON = weekStart(NOW) - 7 * DAY;
const meal = (dayN: number, slot: MealSlot, text: string, amount: Amount = 3): Meal => {
  const at = MON + dayN * DAY + 12 * HOUR;
  return { id: `${dayN}${slot}${text}`, day: dayKey(at), at, slot, text, amount, groups: parseMeal(text).groups };
};
const look = (meals: Meal[], p: Partial<AppData> = {}) => eatingWeek(data({ meals, ...p }), MON, NOW);

describe('weekly look-back', () => {
  it('waits for 3 days', () => {
    expect(look([meal(0, 'lunch', 'dal rice')])).toMatchObject({ days: 1, noticed: null, tryThis: null, good: [] });
    expect(look([])).toMatchObject({ days: 0, meals: 0, water: null });
  });
  it('finds the meal that misses out', () => {
    const m = [0, 1, 2, 3].flatMap((d) => [meal(d, 'breakfast', 'toast'), meal(d, 'lunch', 'roti sabzi'), meal(d, 'dinner', d ? 'maggi' : 'dal rice salad')]);
    const l = look(m);
    expect(l.protein).toEqual({ hit: 1, of: 12 });
    expect(l.noticed).toMatch(/Protein is often missing, mostly at/);
    const veg = look([0, 1, 2, 3].flatMap((d) => [meal(d, 'breakfast', 'eggs and apple'), meal(d, 'lunch', 'chicken rice'), meal(d, 'dinner', 'dal rice')]));
    expect(veg.tryThis).toBe(IDEAS.plants.lunch);
    expect(veg.good[0]).toBe('Protein in 12 of 12 meals');
  });
  it('small amounts on workout days: eat more, never praise', () => {
    const trained = [0, 1].map((d) => sess([ex('push-up', [8])], MON + d * DAY + 18 * HOUR));
    const l = look([meal(0, 'lunch', 'salad', 0), meal(1, 'lunch', 'salad', 1), meal(2, 'lunch', 'dal rice', 3)], { sessions: trained });
    expect(l.fuel).toEqual({ hit: 0, of: 2 });
    expect(l.noticed).toMatch(/Training needs fuel/);
    expect(l.tryThis).toBe(IDEAS.more);
    expect(l.good.join(' ')).not.toMatch(/less|light|small/i);
  });
  it('a workout day without food logged is not judged', () => {
    const l = look([0, 1, 2].map((d) => meal(d, 'lunch', 'dal rice salad')), { sessions: [sess([ex('push-up', [8])], MON + 5 * DAY)] });
    expect(l.fuel.of).toBe(0);
    expect(l.noticed).toBe('A nicely balanced week.');
  });
  it('counts treats and water without judging', () => {
    const daily = Object.fromEntries([0, 1, 2].map((d) => [dayKey(MON + d * DAY), { water: 8 }]));
    const l = look([0, 1, 2].flatMap((d) => [meal(d, 'lunch', 'dal rice salad'), meal(d, 'snack', 'coke'), meal(d, 'snack', 'samosa and jalebi')]), { daily });
    expect(l.counts).toEqual({ sweets: 3, fried: 3, drink: 3 });
    expect(l.water).toEqual({ days: 3, goalDays: 3, average: 8 });
    expect(l.noticed).not.toMatch(/bad|too many|unhealthy|cheat/i);
    expect(look([meal(0, 'lunch', 'dal')], { daily, settings: { ...emptyData().settings, waterGoal: 0 } }).water).toBeNull();
  });
  it('never suggests beef or pork, calories or losing weight', () => {
    expect(JSON.stringify(IDEAS)).not.toMatch(/beef|pork|ham\b|bacon|steak|mutton|calorie|weight|diet/i);
  });
  it('offers the meals you have most', () => {
    const f = favourites([meal(0, 'breakfast', 'Oats'), meal(1, 'breakfast', 'oats'), meal(1, 'lunch', 'dal rice')], 'breakfast');
    expect(f.map((m) => m.text)).toEqual(['oats', 'dal rice']);
  });
});

describe('Sunday report', () => {
  const sunday = MON + 6 * DAY + 10 * HOUR;
  it('comes on Sunday, stays until opened, then waits a week', () => {
    const d = data({ sessions: [sess([ex('push-up', [8])], MON + DAY)] });
    expect(reportDue(d, MON + 5 * DAY)).toBeNull();
    expect(reportDue(d, sunday)?.key).toBe(weekKey(MON));
    expect(reportDue(d, NOW)?.key).toBe(weekKey(MON));
    expect(reportDue({ ...d, reportSeen: weekKey(MON) }, NOW)).toBeNull();
    expect(reportDue(d, NOW + 7 * DAY)).toBeNull(); // nothing in the week since
    expect(reportWeeks(d, NOW)).toEqual([MON]);
  });
  it('leads with the biggest win and one focus', () => {
    const before = sess([ex('push-up', [8, 8, 8])], MON - 3 * DAY);
    const s = sess([ex('push-up', [9, 9, 9], { aim: { reps: 9, weight: 0, kind: 'up' } })], MON + DAY);
    const r = weekReport(data({ sessions: [before, s] }), MON, NOW);
    expect(r).toMatchObject({ workouts: 1, sets: 3, targets: { hit: 1, of: 1 }, win: 'New best on Push-up: 9 reps', steps: null, mornings: null, eating: null });
    expect(r.focus).toMatch(/Fit in 3 workouts/);
  });
  it('copes with an empty or food-only week', () => {
    expect(weekReport(data(), MON, NOW)).toMatchObject({ workouts: 0, minutes: 0, eating: null });
    const r = weekReport(data({ meals: [0, 1, 2].map((d) => meal(d, 'lunch', 'dal rice salad')), settings: { ...emptyData().settings, weeklyGoal: 0 } }), MON, NOW);
    expect(r.eating!.days).toBe(3);
    expect(r.win).toBeTruthy();
  });
});

describe('then vs now', () => {
  const s = (daysAgo: number, reps: number, w = 0) => sess([ex('push-up', [reps, reps]), ex('bench-press', [8], { w: w || 20 })], NOW - daysAgo * DAY);
  it('says when it’ll be ready', () => {
    expect(thenVsNow([], 1, 5, 'kg', NOW)).toEqual({ ready: false, readyAt: null });
    expect(thenVsNow([s(10, 8)], 1, 5, 'kg', NOW)).toEqual({ ready: false, readyAt: NOW + 27 * DAY });
  });
  it('compares the same exercises', () => {
    const c = thenVsNow([s(100, 5, 20), s(95, 6, 20), s(40, 8, 25), s(2, 12, 30)], 3, 5, 'kg', NOW);
    expect(c).toMatchObject({ ready: true, empty: false, improved: 2 });
    if (c.ready) expect(c.exercises.find((e) => e.exerciseId === 'push-up')).toMatchObject({ then: '6 reps', now: '12 reps', better: true });
  });
  it('is fine with a gap', () => {
    expect(thenVsNow([s(200, 5), s(2, 6)], 3, 5, 'kg', NOW)).toMatchObject({ ready: true, empty: true, exercises: [] });
  });
});

describe('schema v7', () => {
  it('keeps everything from v6 and adds food', () => {
    const { meals, foodMemory, easing, ...old } = emptyData() as any;
    const v6 = { ...old, schemaVersion: 6, sessions: [sess([ex('push-up', [8])])], daily: { '2026-12-15': { steps: 6000 } }, lastExportAt: 5, settings: { ...old.settings, theme: 'rose', waterGoal: undefined } };
    const d = migrate(JSON.parse(JSON.stringify(v6)));
    expect(d).toMatchObject({ schemaVersion: SCHEMA_VERSION, sessions: v6.sessions, daily: v6.daily, lastExportAt: 5, meals: [], foodMemory: {}, easing: {}, settings: { theme: 'rose', waterGoal: 8 } });
  });
  it('backups carry food', () => {
    const d = data({ meals: [meal(0, 'lunch', 'dal rice')], foodMemory: { x: ['veg'] } });
    const r = parseBackup(JSON.stringify(d));
    expect(r.ok && r.data.meals).toEqual(d.meals);
    expect(r.ok && r.data.foodMemory).toEqual(d.foodMemory);
    expect(summarise(d)).toBe('0 workouts, 0 routines, 1 meal');
  });
});

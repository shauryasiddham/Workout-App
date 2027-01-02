import { describe, expect, it } from 'vitest';
import { emptyData } from '../src/store/migrations';
import { newEntry } from '../src/store/store';
import { parseFile } from '../src/store/backup';
import { findExercise, LIBRARY } from '../src/domain/library';
import { buildRoutine } from '../src/domain/helper/build';
import { canDo, type Gear } from '../src/domain/gear';
import { usableGear } from '../src/domain/ladders';
import { AIM_LIST, scoreOf, scoreRoutine } from '../src/domain/score';
import { workoutsOnly } from '../src/store/people';
import type { AppData, Routine, RoutineAim, Session } from '../src/domain/types';

const GYM: Gear[] = ['machines', 'lat-pulldown', 'cable', 'dumbbells', 'bench', 'barbell', 'bar'];
const person = (gear: Gear[], p: Partial<AppData> = {}): AppData => ({ ...emptyData(), profile: { gear, goals: [], paths: {} as never, sessionMinutes: 40, coach: false }, ...p });
/** "squat:4 plank" */
const make = (s: string, p: Partial<Routine> = {}): Routine => ({
  id: 'r',
  name: 'Full',
  exercises: s.split(' ').map((x, i) => {
    const [id, n] = x.split(':');
    return { ...newEntry(findExercise(id)!, []), id: `e${i}`, sets: Number(n ?? 3) };
  }),
  ...p,
});
const of = (s: string, d = person(GYM), p: Partial<Routine> = {}) => scoreRoutine(d, make(s, p))!;
const BALANCED = 'squat bench-press barbell-row rdl db-shoulder plank';

describe('the number', () => {
  it('a balanced workout scores well, and 100 can be reached', () => {
    expect(of(BALANCED).score).toBeGreaterThanOrEqual(90);
    expect(of(BALANCED).verdict).toBe('right');
    const all = of('leg-press leg-curl:2 chest-press machine-row machine-shoulder dead-bug calf-raise:2 bicep-curl:2 face-pull:2 triceps-pushdown:2');
    expect(all.score).toBe(100);
    expect(all.tips).toEqual([]);
  });
  it('chest only is low, and the first advice is for something else', () => {
    const s = of('push-up');
    expect(s.score).toBeLessThan(30);
    expect(s.verdict).toBe('missing');
    expect(s.tips[0].why).toMatch(/front thighs|back/);
  });
  it('more of the same never raises it', () => {
    const three = make(`${BALANCED} pec-deck`).exercises;
    for (const more of ['cable-fly', 'db-fly', 'pec-deck']) expect(scoreOf([...three, ...make(more).exercises], 'full')).toBeLessThanOrEqual(scoreOf(three, 'full'));
  });
  it('stays between 0 and 100, whatever is in it', () => {
    for (let i = 0; i < LIBRARY.length - 12; i += 7) {
      const s = scoreRoutine(person(GYM), make(LIBRARY.slice(i, i + 12).map((e) => `${e.id}:${(i % 6) + 1}`).join(' ')));
      if (s) expect(s.score >= 0 && s.score <= 100 && Number.isInteger(s.score)).toBe(true);
    }
  });
  it('the workouts Steady makes itself score well', () => {
    for (const gear of [GYM, ['dumbbells', 'bench'] as Gear[], [] as Gear[]]) {
      const d = person(gear);
      expect(scoreRoutine(d, buildRoutine(d, { stretch: false, rest: false, focus: ['full'], minutes: 45 })!)!.score).toBeGreaterThanOrEqual(75);
    }
  });
});

describe('too much', () => {
  it('says to tone it down, and how', () => {
    const s = of('push-up:4 chest-press:4 pec-deck:4 db-bench:3 bw-squat cable-row lat-pulldown');
    expect(s.verdict).toBe('less');
    expect(/^(Take|Leave out)/.test(s.tips[0].todo) && /Chest: 15 sets/.test(s.tips[0].why)).toBe(true);
  });
  it('also when every muscle is fine but the whole is long', () => {
    const s = of('squat:5 bench-press:5 barbell-row:5 rdl:5 ohp:5 plank:5');
    expect(s.verdict).toBe('less');
    expect(s.tips[0].why).toMatch(/30 sets is a lot/);
  });
  it('small helpers never count against you', () => {
    expect(of(`${BALANCED} wrist-curl:5`).score).toBe(of(BALANCED).score);
  });
});

describe('the tips', () => {
  const tries = ['push-up', BALANCED, 'push-up chest-press pec-deck cable-fly', 'bw-squat:2 push-up:2 cable-row:2 plank:2', 'squat:5 bench-press:5 barbell-row:5 rdl:5 ohp:5 plank:5', 'push-up bw-squat glute-bridge lunge plank dead-bug crunch', 'bicep-curl:6 hammer-curl:6'];
  it('keep their promise: doing it gives exactly that score', () => {
    for (const gear of [GYM, [] as Gear[]])
      for (const t of tries) {
        const d = person(gear);
        const r = make(t);
        const s = scoreRoutine(d, r)!;
        for (const tip of s.tips) {
          const after = { ...r, exercises: tip.after.map((i) => ('name' in i ? (i as Routine['exercises'][number]) : { ...newEntry(findExercise(i.exerciseId)!, []), sets: i.sets })) };
          expect(scoreRoutine(d, after)!.score, `${t}: ${tip.todo}`).toBe(tip.score);
          expect(tip.score).toBeGreaterThan(s.score);
        }
        expect(new Set(s.tips.map((x) => x.todo)).size).toBe(s.tips.length);
      }
  });
  it('following the first one again and again always ends well', () => {
    for (const t of tries) {
      const d = person(GYM);
      let r = make(t);
      for (let i = 0; i < 20; i++) {
        const tip = scoreRoutine(d, r)!.tips[0];
        if (!tip) break;
        r = { ...r, exercises: tip.after.map((x, k) => ({ ...('name' in x ? (x as Routine['exercises'][number]) : { ...newEntry(findExercise(x.exerciseId)!, []), sets: x.sets }), id: `n${k}` })) };
      }
      const end = scoreRoutine(d, r)!;
      expect(end.score, t).toBeGreaterThanOrEqual(90);
      expect(end.verdict).toBe('right');
    }
  });
  it('only use your equipment, and nothing that hurt or is already there', () => {
    const hurt = { id: 's', routineId: 'r', routineName: 'x', startedAt: Date.now() - 9e5, finishedAt: Date.now() - 8e5, cursor: 0, exercises: [{ exerciseId: 'bw-squat', name: 'Bodyweight Squat', targetSets: 1, targetReps: 8, targetWeight: 0, feel: 'pain', sets: [{ reps: 8, weight: 0, goodForm: true, at: Date.now() - 8e5 }] }] } as unknown as Session;
    const d = person([], { sessions: [hurt] });
    const r = make('push-up');
    d.routines = [r];
    const fresh = scoreRoutine(d, r)!.tips.flatMap((t) => t.after.filter((i) => !('name' in i)));
    expect(fresh.length).toBeGreaterThan(0);
    for (const i of fresh) {
      expect(canDo(findExercise(i.exerciseId)!, usableGear(d))).toBe(true);
      expect(['bw-squat', 'push-up']).not.toContain(i.exerciseId);
    }
  });
  it('says so when your equipment can’t train something', () => {
    const d = person([]);
    const s = scoreRoutine(d, make('bw-squat push-up reverse-snow-angel sliding-leg-curl pike-push-up dead-bug calf-raise-bw diamond-push-up'))!;
    expect(s.needsGear).toBeTruthy();
    expect(s.verdict).toBe('right');
  });
});

describe('which ones matter', () => {
  it('of two alike, one is still key', () => {
    const p = of('squat chest-press pec-deck barbell-row').parts;
    expect(p.map((x) => x.part)).toEqual(['key', 'key', 'covered', 'key']);
  });
  it('something outside the score is extra, not useless', () => {
    expect(of('squat wrist-curl').parts[1].part).toBe('extra');
  });
});

describe('what is scored', () => {
  it('not stretches, rest days or an empty workout', () => {
    const d = person(GYM);
    expect(scoreRoutine(d, make('st-quad st-calf'))).toBeNull();
    expect(scoreRoutine(d, make('squat', { rest: true }))).toBeNull();
    expect(scoreRoutine(d, { id: 'r', name: '', exercises: [] })).toBeNull();
  });
  it('your own exercises count by their muscle group', () => {
    const own = { id: 'custom-x', name: 'My press', tips: [], equipment: 'none', muscle: 'chest', kind: 'reps' } as AppData['customExercises'][number];
    const d = person(GYM, { customExercises: [own] });
    expect(scoreRoutine(d, { id: 'r', name: 'x', exercises: [{ ...newEntry(own, []), sets: 3 }] })!.score).toBeGreaterThan(10);
  });
  it('full body unless you turned on part days', () => {
    const legs = make('squat rdl calf-raise hip-adduction', { aim: 'legs' });
    const off = person(GYM);
    const on = person(GYM, { settings: { ...off.settings, partDays: true } });
    expect(scoreRoutine(off, legs)!.aim).toBe('full');
    expect(scoreRoutine(on, legs)!.score).toBe(100);
    expect(scoreRoutine(off, legs)!.score).toBeLessThan(50);
  });
  it('every kind of part day can reach 90 with a gym', () => {
    const d = person(GYM);
    d.settings.partDays = true;
    const good: Record<RoutineAim, string> = { full: BALANCED, upper: 'bench-press barbell-row db-shoulder face-pull bicep-curl triceps-pushdown', legs: 'squat leg-curl calf-raise hip-abduction', push: 'bench-press db-shoulder triceps-pushdown', pull: 'barbell-row lat-pulldown face-pull bicep-curl', core: 'plank side-plank bird-dog' };
    for (const { id } of AIM_LIST) expect(of(good[id], d, { aim: id }).score, id).toBeGreaterThanOrEqual(90);
  });
  it('the choice survives a backup and a copy for someone else', () => {
    const d = person(GYM, { routines: [make('squat', { aim: 'legs' })] });
    d.settings.partDays = true;
    const back = parseFile(JSON.stringify(d)) as { data?: AppData };
    expect(JSON.stringify(back)).toContain('"partDays":true');
    expect(JSON.stringify(back)).toContain('"aim":"legs"');
    expect(workoutsOnly(d).routines[0].aim).toBe('legs');
  });
});

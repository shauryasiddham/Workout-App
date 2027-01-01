import { describe, expect, it } from 'vitest';
import { applyActions, type CoachAction } from '../src/domain/claude/actions';
import { brief, clean, daysBetween, exerciseHistory, findExercises } from '../src/domain/claude/brief';
import { changesLink, looksLikeCopy, packCopy, readChanges, readCopy } from '../src/domain/claude/pack';
import { asActions, CHANGES } from '../coach/changes';
import { pageLink } from '../src/claude';
import { useStore } from '../src/store/store';
import { NOW, sample } from './helperData';

const run = (...a: CoachAction[]) => applyActions(sample(), a, NOW);
const why = (a: unknown) => applyActions(sample(), [a as CoachAction], NOW).lines[0].no;
const r = (d: ReturnType<typeof sample>, id: string) => d.routines.find((x) => x.id === id)!;

describe('changes from Claude', () => {
  it('makes, renames and removes routines', () => {
    const o = run({ do: 'new_routine', name: 'Quick core', exercises: [{ exercise: 'plank', sets: 2, reps: 30 }, { exercise: 'push-up', reps: 8, repsMax: 12, rest: 60 }] }, { do: 'add_exercise', routine: 'Quick core', exercise: 'squat', weight: 40 }, { do: 'rename_routine', routine: 'push', name: 'Chest day' }, { do: 'remove_routine', routine: 'fb' });
    expect(o.lines.map((l) => l.no)).toEqual([undefined, undefined, undefined, undefined]);
    const made = o.data.routines.find((x) => x.name === 'Quick core')!;
    expect(made.exercises.map((e) => [e.exerciseId, e.sets, e.reps, e.repsMax, e.weight, e.restSeconds])).toEqual([['plank', 2, 30, undefined, 0, undefined], ['push-up', 3, 8, 12, 20, 60], ['squat', 3, 8, undefined, 40, undefined]]);
    expect(r(o.data, 'push').name).toBe('Chest day');
    expect(r(o.data, 'fb')).toBeUndefined();
    expect(o.guard).toBe(true);
  });
  it('changes exercises inside a routine', () => {
    const o = run({ do: 'remove_exercise', routine: 'push', exercise: 'ohp' }, { do: 'swap_exercise', routine: 'push', exercise: 'push-up', to: 'incline-push-up' }, { do: 'set_exercise', routine: 'push', exercise: 'bench-press', sets: 4, weight: 32.5, rest: 120 }, { do: 'set_exercise', routine: 'pull', exercise: 'lat-pulldown', weight: 6 }, { do: 'order_exercises', routine: 'legs', exercises: ['calf-raise', 'squat'] });
    expect(o.ok).toBe(5);
    expect(r(o.data, 'push').exercises.map((e) => e.exerciseId)).toEqual(['bench-press', 'incline-push-up', 'triceps-pushdown']);
    expect(r(o.data, 'push').exercises[0]).toMatchObject({ sets: 4, weight: 32.5, restSeconds: 120 });
    // machines count in levels
    expect(r(o.data, 'pull').exercises[0].weight).toBe(30);
    expect(o.lines[3].text).toContain('Level 6');
    expect(r(o.data, 'legs').exercises.map((e) => e.exerciseId)).toEqual(['calf-raise', 'squat', 'leg-press', 'leg-curl']);
    expect(o.guard).toBe(false);
  });
  it('changes the week, goals and the morning', () => {
    const o = run({ do: 'workout_days', days: [2, 4] }, { do: 'one_day', day: '2026-06-19', workout: false }, { do: 'today', routine: 'legs' }, { do: 'goal', exercise: 'pull-up', reps: 8 }, { do: 'goal', exercise: 'push-up', reps: 30 }, { do: 'settings', steps: 7000, water: 6, rest: 75 }, { do: 'morning', moves: [{ name: 'Neck rolls', seconds: 30 }] });
    expect(o.lines.filter((l) => l.no)).toEqual([]);
    expect(o.data.settings).toMatchObject({ workoutDays: [2, 4], weeklyGoal: 2, stepGoal: 7000, waterGoal: 6, restSeconds: 75 });
    expect(o.data.moved['2026-06-19']).toBe('off');
    expect(o.data.picked).toEqual({ day: '2026-06-17', routineId: 'legs' });
    expect(o.data.goals.map((g) => [g.exerciseId, g.reps])).toEqual([['pull-up', 8], ['push-up', 30]]);
    expect(o.data.morning).toHaveLength(1);
  });
  it('skips what doesn’t fit, says why, and does the rest', () => {
    const o = run({ do: 'remove_exercise', routine: 'push', exercise: 'squat' }, { do: 'set_exercise', routine: 'push', exercise: 'push-up', sets: 4 });
    expect(o.lines[0].no).toMatch(/doesn’t have/);
    expect(o.ok).toBe(1);
    for (const bad of [null, {}, { do: 'delete_history' }, { do: 'new_routine', name: 'Push', exercises: [{ exercise: 'squat' }] }, { do: 'new_routine', name: 'X', exercises: [] }, { do: 'new_routine', name: 'X', exercises: [{ exercise: 'made-up-lift' }] }, { do: 'set_exercise', routine: 'push', exercise: 'push-up', sets: 999 }, { do: 'set_exercise', routine: 'push', exercise: 'push-up', reps: 'ten' }, { do: 'set_exercise', routine: 'push', exercise: 'bench-press', weight: NaN }, { do: 'set_exercise', routine: 'nope', exercise: 'push-up', sets: 3 }, { do: 'workout_days', days: [] }, { do: 'workout_days', days: [9] }, { do: 'one_day', day: '2020-01-01', workout: true }, { do: 'settings', weekly: 5 }, { do: 'settings' }, { do: 'goal', exercise: 'pull-up', reps: 5 }, { do: 'add_exercise', routine: 'push', exercise: 'push-up' }, { do: 'rename_routine', routine: 'push', name: 'legs' }, { do: 'rename_routine', routine: 'push', name: 'x'.repeat(90) }])
      expect(why(bad), JSON.stringify(bad)).toBeTruthy();
  });
  it('never touches history, body, food or the workout in progress', () => {
    const d = { ...sample(), active: { ...sample().sessions[0], id: 'now', finishedAt: undefined } };
    const o = applyActions(d, [{ do: 'remove_routine', routine: 'push' }, { do: 'swap_exercise', routine: 'legs', exercise: 'squat', to: 'goblet-squat' }], NOW);
    for (const k of ['sessions', 'body', 'meals', 'active', 'daily', 'restLog'] as const) expect(o.data[k]).toBe(d[k]);
  });
  it('reads changes the way Claude sends them', () => {
    const got = asActions([{ do: 'order_exercises', routine: 'legs', order: 'calf-raise, squat' }, { do: 'new_routine', name: 'Tiny' }, { do: 'add_exercise', routine: 'tiny', exercise: 'plank', sets: 2, reps: 30 }, { do: 'add_exercise', routine: 'push', exercise: 'plank' }, null, 'x', { routine: 'legs' }]);
    expect(got).toEqual([{ do: 'order_exercises', routine: 'legs', exercises: ['calf-raise', 'squat'] }, { do: 'new_routine', name: 'Tiny', exercises: [{ exercise: 'plank', sets: 2, reps: 30 }] }, { do: 'add_exercise', routine: 'push', exercise: 'plank' }]);
    expect(run(...got).ok).toBe(3);
    const week = asActions([{ do: 'workout_days', days: '2, 4' }, { do: 'morning', name: 'Neck rolls', seconds: 30 }, { do: 'morning', name: 'Cat cow', seconds: 40 }]);
    expect(week).toEqual([{ do: 'workout_days', days: [2, 4] }, { do: 'morning', moves: [{ name: 'Neck rolls', seconds: 30 }, { name: 'Cat cow', seconds: 40 }] }]);
    expect(run(...week).ok).toBe(2);
    for (const bad of [{ do: 'workout_days', days: '' }, { do: 'workout_days' }, { do: 'workout_days', days: 'Monday' }, { do: 'new_routine', name: 'Empty' }, { do: 'morning' }]) expect(why(asActions([bad])[0]), JSON.stringify(bad)).toBeTruthy();
    expect(asActions(undefined)).toEqual([]);
    expect(why(asActions([{ do: 'order_exercises', routine: 'legs' }])[0])).toBeTruthy();
    expect(Buffer.byteLength(JSON.stringify(CHANGES))).toBeLessThan(4096);
    // Claude's pages refuse anything deeper than 8; counted the strictest way, this keeps a level spare
    const depth = (x: unknown): number => (x && typeof x === 'object' ? 1 + Math.max(0, ...Object.values(x).map(depth)) : 1);
    expect(depth(CHANGES)).toBeLessThanOrEqual(7);
  });
  it('is one undo step', () => {
    const d = sample();
    useStore.setState({ data: d, ready: true, past: [] });
    const o = applyActions(d, [{ do: 'rename_routine', routine: 'push', name: 'A' }, { do: 'settings', steps: 9000 }], NOW);
    useStore.getState().runAsk('2 changes', () => o.data, o.guard);
    expect(useStore.getState().data.settings.stepGoal).toBe(9000);
    useStore.getState().undo();
    expect(useStore.getState().data.routines).toEqual(d.routines);
    expect(useStore.getState().data.settings).toEqual(d.settings);
  });
});

describe('the copy and the link', () => {
  const site = 'https://example.com/app/';
  it('survives the trip, also with years of training', async () => {
    const d = sample();
    d.sessions = Array.from({ length: 1500 }, (_, i) => ({ ...d.sessions[i % 2], id: `s${i}`, startedAt: NOW - i * 864e5, finishedAt: NOW - i * 864e5 + 3e6, note: `día ${i} 💪` }));
    const t = await packCopy({ at: NOW, home: 'h1', site, question: 'Am I stronger?', data: { ...d, drafts: { a: { b: 'x' } } } });
    expect(looksLikeCopy(t)).toBe(true);
    const back = await readCopy(`  ${t.slice(0, 500)}\n${t.slice(500)} `, NOW + 1);
    expect(back.ok && back.copy).toMatchObject({ at: NOW, home: 'h1', site, question: 'Am I stronger?' });
    expect(back.ok && back.copy.data.sessions).toEqual(d.sessions);
    expect(back.ok && back.copy.data.drafts).toEqual({});
    // small enough to paste
    expect(t.length).toBeLessThan(400_000);
  });
  it('reads a backup file, and refuses anything else', async () => {
    const file = await readCopy(JSON.stringify(sample()), NOW);
    expect(file.ok && file.copy.at).toBe(sample().sessions[1].finishedAt);
    const t = await packCopy({ at: NOW, home: 'h', site, data: sample() });
    for (const bad of ['hello', '{"photos":[]}', '{', 'STEADY1:', 'STEADY1:!!!', t.slice(0, t.length / 2)]) expect((await readCopy(bad)).ok, bad.slice(0, 20)).toBe(false);
    const evil = await readCopy(await packCopy({ at: NOW, home: 'h', site: 'javascript:alert(1)', data: sample() }));
    expect(evil.ok && evil.copy.site).toBe('');
    const newer = await readCopy(JSON.stringify({ ...sample(), schemaVersion: 99 }));
    expect(!newer.ok && newer.why).toMatch(/newer/);
  });
  it('carries changes in a link', async () => {
    const actions: CoachAction[] = [{ do: 'today', routine: 'legs' }];
    const l = (await changesLink(site, { id: 'c1', home: 'h1', actions }))!;
    expect(l.startsWith(`${site}#claude=`)).toBe(true);
    expect(await readChanges(l)).toEqual({ id: 'c1', home: 'h1', actions });
    expect(await readChanges(new URL(l).hash)).toEqual({ id: 'c1', home: 'h1', actions });
    for (const bad of ['', '#claude=', '#claude=abc', '#steps=1', l.slice(0, -9), (await changesLink(site, { id: 'x', home: '', actions: [] }))!, (await changesLink(site, { id: 'x', home: '', actions: Array(41).fill(actions[0]) }))!]) expect(await readChanges(bad), bad).toBeNull();
    const many = Array.from({ length: 40 }, () => ({ do: 'rename_routine', routine: 'push', name: Array.from({ length: 900 }, () => String.fromCharCode(97 + Math.random() * 26)).join('') }) as CoachAction);
    expect(await changesLink(site, { id: 'x', home: '', actions: many })).toBeNull();
    expect(await changesLink('', { id: 'x', home: '', actions })).toBeNull();
  });
  it('only connects to a page in Claude', () => {
    expect(pageLink(' https://claude.ai/artifact/Ab-1?x=1#y ')).toBe('https://claude.ai/artifact/Ab-1');
    expect(pageLink('https://claude.ai/code/artifact/Ab1')).toBe('https://claude.ai/code/artifact/Ab1');
    for (const bad of ['', 'claude.ai/artifact/a', 'http://claude.ai/artifact/a', 'https://claude.ai.evil.com/artifact/a', 'https://x@claude.ai/artifact/a', 'https://claude.ai/chat/1', 'javascript:alert(1)']) expect(pageLink(bad), bad).toBeNull();
  });
});

describe('what Claude can see', () => {
  it('gets a short summary with ids', () => {
    const b = brief(sample(), NOW, NOW);
    for (const s of ['Today is Wed 2026-06-17', 'Push [push]', 'Push-up [push-up]', 'Pull-up [pull-up] 5 reps', 'Workout days: Monday, Wednesday and Friday', 'Fri 2026-06-19 workout', 'weight 71 kg']) expect(b).toContain(s);
    expect(b.length).toBeLessThan(6000);
  });
  it('can look things up', () => {
    const d = { ...sample(), daily: { '2026-06-16': { steps: 6200, water: 5 } }, meals: [{ id: 'm', day: '2026-06-16', at: 1, slot: 'lunch' as const, text: 'dal and rice', amount: 2 as const, groups: [] }] };
    expect(exerciseHistory(d, 'bench press')).toContain('8@20 kg, 8@20 kg, 8@20 kg');
    expect(exerciseHistory(d, 'pull-up')).toContain('never logged');
    expect(() => exerciseHistory(d, 'zzz')).toThrow();
    expect(daysBetween(d, '2026-06-10', '2026-06-17')).toMatch(/workout Push:[\s\S]*6200 steps; 5 glasses of water; lunch: dal and rice/);
    expect(() => daysBetween(d, '2026-06-17', '2026-06-10')).toThrow();
    expect(findExercises(d, 'push', 'chest', true)).toContain('[push-up]');
    expect(() => findExercises(d, '', 'wings', true)).toThrow();
  });
  it('never sends half an emoji', () => {
    const whole = (s: string) => !/\p{Surrogate}/u.test(s);
    for (let pad = 0; pad < 4; pad++) {
      const d = sample();
      d.sessions = d.sessions.map((s) => ({ ...s, note: 'a'.repeat(196 + pad) + '💪💪💪💪' }));
      d.meals = [{ id: 'm', day: '2026-06-16', at: 1, slot: 'lunch', text: 'b'.repeat(77 + pad) + '🍛🍛🍛🍛', amount: 2, groups: [] }];
      expect(whole(brief(d, NOW, NOW))).toBe(true);
      expect(whole(daysBetween(d, '2026-06-01', '2026-06-17'))).toBe(true);
    }
    expect(clean('ok 💪\ud83d!\u0000\nnext')).toBe('ok 💪!\nnext');
  });
  it('stays small with a long history', () => {
    const d = sample();
    d.sessions = Array.from({ length: 1500 }, (_, i) => ({ ...d.sessions[0], id: `s${i}`, startedAt: NOW - i * 864e5, finishedAt: NOW - i * 864e5 }));
    expect(brief(d, NOW, NOW).length).toBeLessThan(8000);
    expect(exerciseHistory(d, 'push-up').length).toBeLessThan(8000);
    expect(daysBetween(d, '2024-01-01', '2026-06-17').length).toBeLessThan(25_000);
  });
});

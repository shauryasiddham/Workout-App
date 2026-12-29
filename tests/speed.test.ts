import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { remember } from '../src/domain/remember';
import { dateText } from '../src/domain/dates';
import { rateOf } from '../src/frames';

afterEach(() => vi.useRealTimers());

describe('remember', () => {
  it('works things out once for the same data, and again when it changes', () => {
    const fn = vi.fn((list: number[], n = 1) => list.length * n);
    const r = remember(fn);
    const a = [1, 2];
    expect([r(a), r(a), r(a, 3), r([...a, 3])]).toEqual([2, 2, 6, 3]);
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('starts afresh on a new day', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 16, 23, 59) });
    const fn = vi.fn((_: object) => new Date().getDate());
    const r = remember(fn);
    const d = {};
    expect(r(d)).toBe(16);
    vi.setSystemTime(new Date(2026, 11, 17, 0, 1));
    expect(r(d)).toBe(17);
  });
  it('forgets old answers instead of growing', () => {
    const fn = vi.fn((n: number) => n);
    const r = remember(fn, 2);
    [1, 2, 3, 1].forEach((n) => r(n));
    expect(fn).toHaveBeenCalledTimes(4);
  });
});

it('shared date formats read the same as before', () => {
  const t = new Date(2026, 11, 5, 14, 5).getTime();
  for (const o of [{ month: 'short', day: 'numeric' }, { weekday: 'long' }, { month: 'numeric', day: 'numeric' }, { weekday: 'narrow' }] as Intl.DateTimeFormatOptions[]) expect(dateText(t, o)).toBe(new Date(t).toLocaleDateString(undefined, o));
});

it('no screen builds its own date formatter', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
  for (const f of files('src')) expect(/toLocale(Date|Time)String/.test(readFileSync(f, 'utf8')), f).toBe(false);
});

it('reads the screen speed from the time between frames', () => {
  expect(rateOf(Array(50).fill(8.33))).toBe(120);
  expect(rateOf([...Array(50).fill(8.3), 40, 60])).toBe(120);
  expect(rateOf(Array(50).fill(16.7))).toBe(60);
  expect(rateOf(Array(50).fill(11.1))).toBe(90);
  expect(rateOf(Array(50).fill(33))).toBe(30);
  expect(rateOf([])).toBe(0);
});

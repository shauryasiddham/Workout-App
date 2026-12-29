import type { AppData } from './types';
import { addDays, dayKey } from './week';

/** The helper app's Android package. It answers the refresh link and nothing else. */
export const HELPER = 'app.steady.steps';
const DAYS = 7;
const MOST = 100_000;

export interface PhoneSteps {
  /** when the phone was read */
  at: number;
  days: Record<string, number>;
}

/**
 * What the helper app hands over, in the part of the link that never leaves the phone:
 * #steps=2026-12-29:8123,2026-12-28:6400&at=1798545600000
 * Anyone can write a link, so only believable numbers for the last week get through.
 */
export function readSteps(hash: string, now = Date.now()): PhoneSteps | null {
  if (!hash.startsWith('#steps=')) return null;
  const q = new URLSearchParams(hash.slice(1));
  const at = Number(q.get('at'));
  if (!Number.isInteger(at) || at > now + 60_000 || dayKey(at) !== dayKey(now)) return null;
  const ok = new Set(Array.from({ length: DAYS }, (_, i) => dayKey(addDays(now, -i))));
  const days: Record<string, number> = {};
  for (const part of (q.get('steps') ?? '').split(',').slice(0, 20)) {
    const m = /^(\d{4}-\d{2}-\d{2}):(\d{1,6})$/.exec(part);
    // nothing counted isn't the same as no steps: leave that day alone
    if (m && ok.has(m[1]) && +m[2] > 0 && +m[2] <= MOST) days[m[1]] = +m[2];
  }
  return { at, days };
}

/** Put the phone's numbers in. An older reading (a link opened again) changes nothing. */
export function withPhoneSteps(d: AppData, s: PhoneSteps): AppData {
  if (s.at <= (d.phoneStepsAt ?? 0)) return d;
  const daily = { ...d.daily };
  for (const [k, steps] of Object.entries(s.days)) daily[k] = { ...daily[k], steps, phoneAt: s.at };
  return { ...d, daily, phoneStepsAt: s.at };
}

/** Asks the helper for a fresh number; without it, Android opens the page that explains how to get it. */
export const refreshLink = (fallback: string) => `intent://read#Intent;scheme=steady-steps;package=${HELPER};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;

import { del, get, set } from 'idb-keyval';
import type { AppData } from '../domain/types';
import { dayKey } from '../domain/week';
import { migrate, SCHEMA_VERSION } from './migrations';

/**
 * Where your data lives (IndexedDB):
 * - steady-data          the live record
 * - steady-data-backup   a recent copy (at most hourly), used if the live record is unreadable
 * - steady-points        list of restore points; each one's data is under steady-point-<id>
 *
 * With more people on one phone, the first one keeps these keys; everyone else has their own, ending
 * in @<person>. Which people there are is in steady-people (see people.ts).
 *
 * Rule: if the live record can't be read, nothing is saved until you choose what to do,
 * so an unreadable record is never overwritten by an empty app.
 */
const KEY = 'steady-data';
const BACKUP_KEY = 'steady-data-backup';
const POINTS_KEY = 'steady-points';
const pointKey = (id: string) => `steady-point-${id}`;
/** The first person: whoever had Steady before there were profiles. */
export const ME = 'me';
let who = ME;
/** Whose data is open in this copy of Steady. */
export const openNow = () => who;
const keyOf = (key: string, person: string) => (person === ME ? key : `${key}@${person}`);
const BACKUP_EVERY = 60 * 60 * 1000;
const KEEP_DAILY = 7;
const KEEP_EVENT = 5;
const RETRY_MS = 5000;

export interface RestorePoint {
  id: string;
  at: number;
  /** "Daily", "Before import", … */
  reason: string;
  daily: boolean;
  workouts: number;
  routines: number;
}

export type LoadResult = { ok: true; data: AppData } | { ok: false };

let timer: ReturnType<typeof setTimeout> | null = null;
let pending: AppData | null = null;
let blocked = false;
/** what the live record holds right now, as far as we know */
let saved: unknown = null;
let lastBackup = 0;
let persistAsked = false;
let onState: (ok: boolean) => void = () => {};

/* Steady can be open twice: the app, and a page in the browser that a link opened. Each save leaves a
   new mark, so the other one takes over what was saved instead of writing its older data over it. */
const MARK_KEY = 'steady-saved';
let mark: string | null = null;
let onOther: ((d: AppData) => void) | null = null;
const readMark = () => {
  try {
    return localStorage.getItem(keyOf(MARK_KEY, who));
  } catch {
    return null;
  }
};
const leaveMark = (person = who) => {
  const m = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (person === who) mark = m;
  try {
    localStorage.setItem(keyOf(MARK_KEY, person), m);
  } catch {
    /* private mode: no second copy to worry about */
  }
};

async function catchUp() {
  const m = readMark();
  if (!onOther || blocked || m === null || m === mark) return;
  const person = who;
  try {
    const raw = await get(keyOf(KEY, person));
    if (person !== who) return;
    // changed here in the meantime: that's what you're looking at, so it stays
    if (pending || !looksValid(raw) || (raw as AppData).schemaVersion !== SCHEMA_VERSION) return;
    mark = m;
    saved = raw;
    onOther(migrate(raw));
  } catch {
    /* next time */
  }
}

/** Told when another open copy of Steady saved something newer. */
export function onOtherCopy(fn: (d: AppData) => void) {
  onOther = fn;
  window.addEventListener('storage', (e) => {
    if (e.key === keyOf(MARK_KEY, who)) void catchUp();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void catchUp();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) void catchUp();
  });
}

/** Told `false` when a save fails and `true` when saving works again. */
export function onSaveState(fn: (ok: boolean) => void) {
  onState = fn;
}

export function looksValid(raw: unknown): boolean {
  return !!raw && typeof raw === 'object' && Array.isArray((raw as any).sessions) && Array.isArray((raw as any).routines);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Read = { ok: true; data: AppData; /** what's stored, unless it had to come from a copy */ raw: unknown } | { ok: false };

/** One person's data, or the newest copy of it. Changes nothing, apart from a restore point before an upgrade. */
async function readPerson(person: string): Promise<Read> {
  let main: unknown;
  for (let attempt = 0; ; attempt++) {
    try {
      main = await get(keyOf(KEY, person));
      break;
    } catch {
      if (attempt >= 2) return { ok: false };
      await wait(200);
    }
  }
  if (looksValid(main)) {
    try {
      const data = migrate(main);
      const from = (main as any).schemaVersion ?? 0;
      if (from < SCHEMA_VERSION) await addPoint('Before app update', main as AppData, false, Date.now(), person);
      return { ok: true, data, raw: main };
    } catch {
      /* try the copies below */
    }
  }
  const copy = await newestCopy(person);
  if (copy) return { ok: true, data: copy, raw: null };
  // Something is stored but it can't be read, and there is no copy: don't touch it.
  if (main !== undefined && main !== null) return { ok: false };
  return { ok: true, data: migrate(null), raw: null };
}

export async function load(person = who): Promise<LoadResult> {
  who = person;
  blocked = true;
  mark = readMark();
  const r = await readPerson(person);
  if (!r.ok) return { ok: false };
  saved = r.raw;
  blocked = false;
  return { ok: true, data: r.data };
}

async function newestCopy(person: string): Promise<AppData | null> {
  try {
    const copy = await get(keyOf(BACKUP_KEY, person));
    if (looksValid(copy)) return migrate(copy);
  } catch {
    /* try restore points */
  }
  for (const p of await listPoints(person)) {
    const d = await readPoint(p.id, person);
    if (d) return d;
  }
  return null;
}

/* ---------------- Several people ---------------- */

// one at a time: opening someone, and writing to someone who isn't open
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = turn.then(fn);
  turn = p.catch(() => {});
  return p;
};

/** Everything here is on the phone. False when the last save didn't work. */
async function settle(): Promise<boolean> {
  while (pending || saving.size) {
    const failures = failed;
    await flush();
    await Promise.all(saving);
    if (failed !== failures) return false;
  }
  return true;
}

export type OpenResult = 'open' | 'unsaved' | 'unreadable';
/**
 * Open someone else's data. `swap` shows it, in the same step as the change of person, so nothing can be
 * saved under the wrong name in between. If anything goes wrong, you stay where you are. With `broken`,
 * someone whose data can't be read is opened anyway, without saving, so it can be repaired.
 */
export const openPerson = (person: string, swap: (d: AppData | null) => void, broken = false): Promise<OpenResult> =>
  inTurn(async () => {
    if (person === who && !blocked) return 'open';
    const r = await readPerson(person);
    if (!r.ok && !broken) return 'unreadable';
    if (!blocked && !(await settle())) return 'unsaved';
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    who = person;
    mark = readMark();
    saved = r.ok ? r.raw : null;
    lastBackup = 0;
    pointDay = '';
    blocked = !r.ok;
    onState(true);
    swap(r.ok ? r.data : null);
    return 'open';
  });

/** Change the data of someone who isn't open. 'here' means they are: change it in the app instead. */
export const changePerson = (person: string, fn: (d: AppData) => AppData, reason?: string): Promise<'done' | 'here' | 'failed'> =>
  inTurn(async () => {
    if (person === who) return 'here';
    const r = await readPerson(person);
    if (!r.ok) return 'failed';
    const next = fn(r.data);
    if (next === r.data) return 'done';
    // no restore point, no replacing
    if (reason && !(await addPoint(reason, r.data, false, Date.now(), person)) && hasContent(r.data)) return 'failed';
    return (await writePerson(person, next)) ? 'done' : 'failed';
  });

/** Store someone's data as it is. Only for people who aren't open. */
export async function writePerson(person: string, d: AppData): Promise<boolean> {
  if (person === who) return false;
  try {
    await set(keyOf(KEY, person), d);
    leaveMark(person);
    return true;
  } catch {
    return false;
  }
}

export async function peekPerson(person: string): Promise<AppData | null> {
  const r = await readPerson(person);
  return r.ok ? r.data : null;
}

/** Remove everything one person had, for good. Never the first person, or whoever is open. */
export async function erasePerson(person: string): Promise<boolean> {
  if (person === ME || person === who) return false;
  try {
    for (const p of await listPoints(person)) await del(keyOf(pointKey(p.id), person));
    for (const k of [POINTS_KEY, BACKUP_KEY, KEY]) await del(keyOf(k, person));
  } catch {
    return false;
  }
  try {
    localStorage.removeItem(keyOf(MARK_KEY, person));
  } catch {
    /* nothing to remove */
  }
  return true;
}

/** Start saving again after a failed load (you chose to restore, or to start empty). */
export function allowSaving() {
  blocked = false;
}

export function saveSoon(data: AppData) {
  if (blocked) return;
  pending = data;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 300);
}

const saving = new Set<Promise<void>>();
let failed = 0;

export function flush(): Promise<void> {
  const p = save();
  saving.add(p);
  return p.finally(() => saving.delete(p));
}

async function save(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!pending || blocked) return;
  const d = pending;
  const before = saved;
  // openPerson waits for this to end, so it stays the same person throughout
  const person = who;
  pending = null;
  try {
    await set(keyOf(KEY, person), d);
  } catch (e) {
    console.warn('Save failed', e);
    failed++;
    onState(false);
    // keep the unsaved data and try again, unless something newer is already waiting
    if (!pending) pending = d;
    if (!timer) timer = setTimeout(flush, RETRY_MS);
    return;
  }
  saved = d;
  leaveMark();
  onState(true);
  try {
    const now = Date.now();
    if (now - lastBackup > BACKUP_EVERY) {
      lastBackup = now;
      await set(keyOf(BACKUP_KEY, person), d);
    }
    await dailyPoint(before, now, person);
  } catch (e) {
    console.warn('Backup copy failed', e);
  }
  askPersist();
}

export function hasPendingSave() {
  return pending !== null;
}

/* ---------------- Restore points ---------------- */

export async function listPoints(person = who): Promise<RestorePoint[]> {
  try {
    const list = (await get(keyOf(POINTS_KEY, person))) as RestorePoint[] | undefined;
    return Array.isArray(list) ? [...list].sort((a, b) => b.at - a.at) : [];
  } catch {
    return [];
  }
}

export async function readPoint(id: string, person = who): Promise<AppData | null> {
  try {
    const raw = await get(keyOf(pointKey(id), person));
    return looksValid(raw) ? migrate(raw) : null;
  } catch {
    return null;
  }
}

// one at a time, so two points made together don't overwrite each other's list entry
let queue: Promise<unknown> = Promise.resolve();

const hasContent = (d: AppData) => !!(d.sessions.length || d.routines.length || d.goals?.length || d.morning?.length || d.meals?.length);

/** Keep a copy of this data. Empty data is skipped: there'd be nothing to go back to. */
export function addPoint(reason: string, data: unknown, daily = false, now = Date.now(), person = who): Promise<boolean> {
  const job = queue.then(async () => {
    if (!looksValid(data)) return false;
    const d = data as AppData;
    if (!hasContent(d)) return false;
    try {
      const list = await listPoints(person);
      if (daily && list.some((p) => p.daily && dayKey(p.at) === dayKey(now))) return false;
      const point: RestorePoint = { id: `${now}-${Math.random().toString(36).slice(2, 6)}`, at: now, reason, daily, workouts: d.sessions.length, routines: d.routines.length };
      await set(keyOf(pointKey(point.id), person), d);
      const all = [point, ...list];
      const keep = new Set([...all.filter((p) => p.daily).slice(0, KEEP_DAILY), ...all.filter((p) => !p.daily).slice(0, KEEP_EVENT)].map((p) => p.id));
      await set(keyOf(POINTS_KEY, person), all.filter((p) => keep.has(p.id)));
      for (const p of all) if (!keep.has(p.id)) await del(keyOf(pointKey(p.id), person));
      return true;
    } catch (e) {
      console.warn('Restore point failed', e);
      return false;
    }
  });
  queue = job;
  return job;
}

let pointDay = '';
/** The first save of a day keeps how things were before it. */
async function dailyPoint(before: unknown, now: number, person: string) {
  if (pointDay === dayKey(now) || !before) return;
  pointDay = dayKey(now);
  await addPoint('Daily', before, true, now, person);
}

/** Ask the browser not to evict our storage (granted automatically for installed PWAs on most phones). */
export function askPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* unsupported */
  }
}

export async function storageProtected(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persisted) return null;
    return await navigator.storage.persisted();
  } catch {
    return null;
  }
}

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
 * Rule: if the live record can't be read, nothing is saved until you choose what to do,
 * so an unreadable record is never overwritten by an empty app.
 */
const KEY = 'steady-data';
const BACKUP_KEY = 'steady-data-backup';
const POINTS_KEY = 'steady-points';
const pointKey = (id: string) => `steady-point-${id}`;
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
    return localStorage.getItem(MARK_KEY);
  } catch {
    return null;
  }
};
const leaveMark = () => {
  mark = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    localStorage.setItem(MARK_KEY, mark);
  } catch {
    /* private mode: no second copy to worry about */
  }
};

async function catchUp() {
  const m = readMark();
  if (!onOther || blocked || m === null || m === mark) return;
  try {
    const raw = await get(KEY);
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
    if (e.key === MARK_KEY) void catchUp();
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

export async function load(): Promise<LoadResult> {
  blocked = true;
  mark = readMark();
  let main: unknown;
  for (let attempt = 0; ; attempt++) {
    try {
      main = await get(KEY);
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
      if (from < SCHEMA_VERSION) await addPoint('Before app update', main as AppData);
      saved = main;
      blocked = false;
      return { ok: true, data };
    } catch {
      /* try the copies below */
    }
  }
  const copy = await newestCopy();
  if (copy) {
    blocked = false;
    return { ok: true, data: copy };
  }
  // Something is stored but it can't be read, and there is no copy: don't touch it.
  if (main !== undefined && main !== null) return { ok: false };
  blocked = false;
  return { ok: true, data: migrate(null) };
}

async function newestCopy(): Promise<AppData | null> {
  try {
    const copy = await get(BACKUP_KEY);
    if (looksValid(copy)) return migrate(copy);
  } catch {
    /* try restore points */
  }
  for (const p of await listPoints()) {
    const d = await readPoint(p.id);
    if (d) return d;
  }
  return null;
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

export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!pending || blocked) return;
  const d = pending;
  const before = saved;
  pending = null;
  try {
    await set(KEY, d);
  } catch (e) {
    console.warn('Save failed', e);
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
      await set(BACKUP_KEY, d);
    }
    await dailyPoint(before, now);
  } catch (e) {
    console.warn('Backup copy failed', e);
  }
  askPersist();
}

export function hasPendingSave() {
  return pending !== null;
}

/* ---------------- Restore points ---------------- */

export async function listPoints(): Promise<RestorePoint[]> {
  try {
    const list = (await get(POINTS_KEY)) as RestorePoint[] | undefined;
    return Array.isArray(list) ? [...list].sort((a, b) => b.at - a.at) : [];
  } catch {
    return [];
  }
}

export async function readPoint(id: string): Promise<AppData | null> {
  try {
    const raw = await get(pointKey(id));
    return looksValid(raw) ? migrate(raw) : null;
  } catch {
    return null;
  }
}

// one at a time, so two points made together don't overwrite each other's list entry
let queue: Promise<unknown> = Promise.resolve();

/** Keep a copy of this data. Empty data is skipped: there'd be nothing to go back to. */
export function addPoint(reason: string, data: unknown, daily = false, now = Date.now()): Promise<boolean> {
  const job = queue.then(async () => {
    if (!looksValid(data)) return false;
    const d = data as AppData;
    if (!d.sessions.length && !d.routines.length && !d.goals?.length && !d.morning?.length && !d.meals?.length) return false;
    try {
      const list = await listPoints();
      if (daily && list.some((p) => p.daily && dayKey(p.at) === dayKey(now))) return false;
      const point: RestorePoint = { id: `${now}-${Math.random().toString(36).slice(2, 6)}`, at: now, reason, daily, workouts: d.sessions.length, routines: d.routines.length };
      await set(pointKey(point.id), d);
      const all = [point, ...list];
      const keep = new Set([...all.filter((p) => p.daily).slice(0, KEEP_DAILY), ...all.filter((p) => !p.daily).slice(0, KEEP_EVENT)].map((p) => p.id));
      await set(POINTS_KEY, all.filter((p) => keep.has(p.id)));
      for (const p of all) if (!keep.has(p.id)) await del(pointKey(p.id));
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
async function dailyPoint(before: unknown, now: number) {
  if (pointDay === dayKey(now) || !before) return;
  pointDay = dayKey(now);
  await addPoint('Daily', before, true, now);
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

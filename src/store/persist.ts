import { get, set } from 'idb-keyval';
import type { AppData } from '../domain/types';
import { migrate } from './migrations';

const KEY = 'steady-data';
const BACKUP_KEY = 'steady-data-backup';
const BACKUP_EVERY = 60 * 60 * 1000;
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: AppData | null = null;
let lastBackup = 0;
let persistAsked = false;

function looksValid(raw: unknown): boolean {
  return !!raw && typeof raw === 'object' && Array.isArray((raw as any).sessions) && Array.isArray((raw as any).routines);
}

/** Load saved data; falls back to the hourly backup copy if the main record is missing or broken. */
export async function load(): Promise<AppData> {
  let main: unknown = null;
  try {
    main = await get(KEY);
  } catch {
    main = null;
  }
  if (looksValid(main)) {
    try {
      return migrate(main);
    } catch {
      /* fall through to backup */
    }
  }
  try {
    const backup = await get(BACKUP_KEY);
    if (looksValid(backup)) return migrate(backup);
  } catch {
    /* ignore */
  }
  return migrate(main);
}

export function saveSoon(data: AppData) {
  pending = data;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 300);
}

export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!pending) return;
  const d = pending;
  pending = null;
  try {
    await set(KEY, d);
    const now = Date.now();
    if (now - lastBackup > BACKUP_EVERY) {
      lastBackup = now;
      await set(BACKUP_KEY, d);
    }
  } catch (e) {
    console.warn('Save failed', e);
  }
  askPersist();
}

export function hasPendingSave() {
  return pending !== null;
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

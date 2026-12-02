import { get, set } from 'idb-keyval';
import type { AppData } from '../domain/types';
import { migrate } from './migrations';

const KEY = 'steady-data';
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: AppData | null = null;

export async function load(): Promise<AppData> {
  try {
    return migrate(await get(KEY));
  } catch {
    return migrate(null);
  }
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
  } catch (e) {
    console.warn('Save failed', e);
  }
}

export function hasPendingSave() {
  return pending !== null;
}

import type { AppData } from '../domain/types';
import { migrate, SCHEMA_VERSION } from './migrations';
import { looksValid } from './persist';

const DAY = 86_400_000;

export type ParsedBackup = { ok: true; data: AppData; summary: string } | { ok: false; reason: string };

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export const summarise = (d: Pick<AppData, 'sessions' | 'routines' | 'goals'> & { meals?: AppData['meals'] }) =>
  [plural(d.sessions.length, 'workout'), plural(d.routines.length, 'routine'), d.goals?.length ? plural(d.goals.length, 'goal') : '', d.meals?.length ? plural(d.meals.length, 'meal') : ''].filter(Boolean).join(', ');

/** Check a file really is a Steady backup before anything is replaced. */
export function parseBackup(text: string): ParsedBackup {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'That file isn’t a Steady backup. Nothing was changed.' };
  }
  const lists = looksValid(raw) && [...raw.sessions, ...raw.routines].every((x: any) => x && typeof x === 'object' && Array.isArray(x.exercises));
  if (!lists) return { ok: false, reason: 'That file isn’t a Steady backup. Nothing was changed.' };
  if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > SCHEMA_VERSION)
    return { ok: false, reason: 'That backup is from a newer version of Steady. Update the app first, then import it.' };
  try {
    const data = { ...migrate(raw), active: null };
    return { ok: true, data, summary: summarise(data) };
  } catch {
    return { ok: false, reason: 'That backup is damaged and couldn’t be read. Nothing was changed.' };
  }
}

const stamp = () => new Date().toISOString().slice(0, 10);

export function downloadBackup(data: AppData) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `steady-backup-${stamp()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Phone share menu when there is one (as .txt, because browsers refuse to share .json), otherwise a download. */
export async function saveBackup(data: AppData): Promise<'shared' | 'downloaded' | 'cancelled'> {
  try {
    const file = new File([JSON.stringify(data)], `steady-backup-${stamp()}.txt`, { type: 'text/plain' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Steady backup' });
      return 'shared';
    }
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
  }
  downloadBackup(data);
  return 'downloaded';
}

/** Time for a gentle nudge: 5 workouts or 14 days since the last backup file, unless snoozed this week. */
export function backupDue(d: AppData, now = Date.now()): boolean {
  if (!d.sessions.length) return false;
  if (d.backupSnoozedAt && now - d.backupSnoozedAt < 7 * DAY) return false;
  const since = d.lastExportAt ?? 0;
  const fresh = d.sessions.filter((s) => (s.finishedAt ?? 0) > since);
  if (!fresh.length) return false;
  if (fresh.length >= 5) return true;
  const start = d.lastExportAt ?? Math.min(...fresh.map((s) => s.finishedAt ?? now));
  return now - start >= 14 * DAY;
}

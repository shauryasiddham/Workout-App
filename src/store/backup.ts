import type { AppData } from '../domain/types';
import { migrate, SCHEMA_VERSION } from './migrations';
import { looksValid } from './persist';

const DAY = 86_400_000;

export type ParsedBackup = { ok: true; data: AppData; summary: string } | { ok: false; reason: string };

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export const summarise = (d: Pick<AppData, 'sessions' | 'routines' | 'goals'> & { meals?: AppData['meals'] }) =>
  [plural(d.sessions.length, 'workout'), plural(d.routines.length, 'routine'), d.goals?.length ? plural(d.goals.length, 'goal') : '', d.meals?.length ? plural(d.meals.length, 'meal') : ''].filter(Boolean).join(', ');

/** One person in a file with everyone in it. */
export interface FamilyPerson {
  id: string;
  name: string;
  color: string;
  data: AppData;
}
export type ParsedFile = ParsedBackup | { ok: true; people: FamilyPerson[] };

/** A file with one person's data (the only kind before profiles), or with everyone's. */
export function parseFile(text: string): ParsedFile {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return parseBackup(text);
  }
  if (!raw || typeof raw !== 'object' || !('steadyFamily' in raw)) return parseBackup(text);
  if (raw.steadyFamily !== 1) return { ok: false, reason: 'That backup is from a newer version of Steady. Update the app first, then import it.' };
  const people: FamilyPerson[] = [];
  for (const p of Array.isArray(raw.people) ? raw.people : []) {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9]{1,20}$/.test(p.id) || people.some((x) => x.id === p.id)) return { ok: false, reason: 'That backup is damaged and couldn’t be read. Nothing was changed.' };
    const r = parseBackup(JSON.stringify(p.data ?? null));
    if (!r.ok) return r;
    people.push({ id: p.id, name: typeof p.name === 'string' ? p.name : '', color: String(p.color ?? ''), data: r.data });
  }
  return people.length ? { ok: true, people } : { ok: false, reason: 'That file isn’t a Steady backup. Nothing was changed.' };
}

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

function download(content: unknown, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' }));
  a.download = `${name}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Phone share menu when there is one (as .txt, because browsers refuse to share .json), otherwise a download. */
async function share(content: unknown, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  try {
    const file = new File([JSON.stringify(content)], `${name}.txt`, { type: 'text/plain' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Steady backup' });
      return 'shared';
    }
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
  }
  download(content, name);
  return 'downloaded';
}

export const saveBackup = (data: AppData) => share(data, `steady-backup-${stamp()}`);
export const saveEveryone = (people: FamilyPerson[]) => share({ steadyFamily: 1, at: Date.now(), people }, `steady-everyone-${stamp()}`);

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

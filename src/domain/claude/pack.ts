import type { AppData } from '../types';
import { migrate, SCHEMA_VERSION } from '../../store/migrations';
import { MAX_ACTIONS, type CoachAction } from './actions';

/** A copy of Steady for the coach, as one piece of text to paste. */
const MARK = 'STEADY1';
/** far more than years of training, far less than what would freeze a phone */
const MAX_TEXT = 8_000_000;
const MAX_JSON = 40_000_000;
/** changes travel in an address */
const MAX_LINK = 24_000;

export interface Copy {
  at: number;
  /** which Steady it came from: a browser can hold a second, empty one */
  home: string;
  /** where that Steady lives */
  site: string;
  question?: string;
  data: AppData;
}
export interface Changes {
  id: string;
  home: string;
  actions: CoachAction[];
}

const toText = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function squeeze(json: string): Promise<string> {
  const s = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return toText(new Uint8Array(await new Response(s).arrayBuffer()));
}
/** Stops as soon as it's too big, so a bad code can't fill the memory. */
async function unsqueeze(text: string, max: number): Promise<unknown> {
  const bytes = toBytes(text);
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      void r.cancel();
      throw new Error('too big');
    }
    out.push(value);
  }
  return JSON.parse(await new Blob(out as BlobPart[]).text());
}

/** Everything but what the coach has no use for. */
const trimmed = (d: AppData): AppData => ({ ...d, active: null, drafts: {}, asked: [], quiet: [], foodMemory: {} });

export const packCopy = async (c: Copy) => `${MARK}:${await squeeze(JSON.stringify({ ...c, data: trimmed(c.data) }))}`;

export const looksLikeCopy = (text: string) => text.trimStart().startsWith(`${MARK}:`);

/** A backup file doesn't say when it was made, but its newest entry does well enough. */
const backup = (data: any, now: number) => ({ at: Math.max(0, ...[data?.lastExportAt, ...(data?.sessions ?? []).map((s: any) => s?.finishedAt)].filter(Number.isFinite)) || now, home: '', site: '', data });

export type ReadCopy = { ok: true; copy: Copy } | { ok: false; why: string };

const listsOk = (d: any) => d && typeof d === 'object' && Array.isArray(d.routines) && Array.isArray(d.sessions) && [...d.routines, ...d.sessions].every((x: any) => x && Array.isArray(x.exercises));

/** Read a pasted copy, or a Steady backup file. */
export async function readCopy(text: string, now = Date.now()): Promise<ReadCopy> {
  const t = text.trim();
  if (t.startsWith('{') && /^\{\s*"steadyFamily"/.test(t)) return { ok: false, why: 'That file has everyone in it, and the coach looks at one person at a time. In Steady, tap Ask, then Ask Claude, then Copy.' };
  const not = { ok: false as const, why: 'That isn’t a copy from Steady. In Steady, tap Ask, then Ask Claude, then Copy.' };
  if (t.length > MAX_TEXT) return { ok: false, why: 'That’s too long to be a copy from Steady.' };
  try {
    const raw: any = looksLikeCopy(t) ? await unsqueeze(t.slice(MARK.length + 1).replace(/\s+/g, ''), MAX_JSON) : t.startsWith('{') ? backup(JSON.parse(t), now) : null;
    if (!raw || !listsOk(raw.data)) return not;
    if (raw.data.schemaVersion > SCHEMA_VERSION) return { ok: false, why: 'Your Steady is newer than this page. Ask for the coach page to be updated.' };
    const text1 = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
    const site = text1(raw.site, 300);
    return {
      ok: true,
      copy: { at: Number.isFinite(raw.at) ? Math.min(raw.at, now) : now, home: text1(raw.home, 40), site: /^https?:\/\/[^\s"'<>]+$/.test(site) ? site : '', question: text1(raw.question, 300) || undefined, data: trimmed(migrate(raw.data)) },
    };
  } catch {
    return looksLikeCopy(t) ? { ok: false, why: 'Only part of the copy arrived. Copy it again in Steady, then paste it again.' } : not;
  }
}

export const packChanges = (c: Changes) => squeeze(JSON.stringify(c));
export const changesLink = async (site: string, c: Changes): Promise<string | null> => {
  const l = `${site.replace(/#.*$/, '')}#claude=${await packChanges(c)}`;
  return site && l.length <= MAX_LINK ? l : null;
};

/** Changes from a link, or pasted. Null when it isn't any. */
export async function readChanges(text: string): Promise<Changes | null> {
  const m = text.trim().match(/(?:^|#)claude=([\w-]+)$/);
  if (!m || m[1].length > MAX_LINK * 2) return null;
  try {
    const c: any = await unsqueeze(m[1], 1_000_000);
    if (!c || typeof c.id !== 'string' || !c.id || !Array.isArray(c.actions) || !c.actions.length || c.actions.length > MAX_ACTIONS) return null;
    if (!c.actions.every((a: any) => a && typeof a === 'object' && typeof a.do === 'string')) return null;
    return { id: c.id.slice(0, 40), home: typeof c.home === 'string' ? c.home.slice(0, 40) : '', actions: c.actions };
  } catch {
    return null;
  }
}

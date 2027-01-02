import { get, set } from 'idb-keyval';
import { create } from 'zustand';
import type { AppData } from '../domain/types';
import { withPhoneSteps, type PhoneSteps } from '../domain/phoneSteps';
import { saveEveryone, type FamilyPerson } from './backup';
import { emptyData } from './migrations';
import { addPoint, changePerson, erasePerson, load, ME, openNow, openPerson, peekPerson, writePerson, type LoadResult, type OpenResult } from './persist';
import { uid, useStore } from './store';

/** Who uses Steady on this phone. Each person's data is stored apart (see persist.ts). */
const KEY = 'steady-people';
/** someone you removed can come back for this long */
const KEEP_REMOVED = 30 * 86_400_000;
export const MAX_NAME = 24;
export const COLORS = ['#C6F432', '#3DDCCB', '#FF9A6B', '#8CC2FF', '#F79ACB', '#FFD34D', '#C0A8FF'];

export interface Person {
  id: string;
  /** empty for the first person, until someone else is added */
  name: string;
  color: string;
  removedAt?: number;
}
interface Saved {
  current: string;
  list: Person[];
}
interface People extends Saved {
  /** the list couldn't be read: it's left alone, and nobody can be added */
  locked: boolean;
}

const only: Saved = { current: ME, list: [{ id: ME, name: '', color: COLORS[0] }] };
export const usePeople = create<People>(() => ({ ...only, locked: false }));

export const nameOf = (p: Person | undefined) => p?.name || 'Me';
export const here = (list: Person[]) => list.filter((p) => !p.removedAt);
export const currentPerson = (s: Saved) => s.list.find((p) => p.id === s.current) ?? s.list[0];
/** More than one person, so it matters whose screen this is. */
export const shared = (s: Saved) => here(s.list).length > 1;
export const cleanName = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();

function tidy(raw: unknown): Saved | null {
  if (raw === undefined || raw === null) return only;
  const r = raw as Saved;
  if (!Array.isArray(r.list)) return null;
  const list = r.list.filter((p) => p && typeof p.id === 'string' && p.id && typeof p.name === 'string').map((p) => ({ ...p, color: COLORS.includes(p.color) ? p.color : COLORS[0] }));
  if (!list.some((p) => p.id === ME)) list.unshift(only.list[0]);
  return { list, current: here(list).some((p) => p.id === r.current) ? r.current : ME };
}

// one change at a time, each starting from what's stored, so two open copies don't undo each other's
let queue: Promise<unknown> = Promise.resolve();
function change(fn: (s: Saved) => Saved): Promise<boolean> {
  const job = queue.then(async () => {
    if (usePeople.getState().locked) return false;
    try {
      const now = tidy(await get(KEY));
      if (!now) return false;
      const next = fn(now);
      await set(KEY, { current: next.current, list: next.list });
      // this copy of Steady stays with whoever is open here
      usePeople.setState({ list: next.list, current: openNow() });
      return true;
    } catch (e) {
      console.warn('People not saved', e);
      return false;
    }
  });
  queue = job;
  return job;
}

/** At startup: whoever was open last. */
export async function start(now = Date.now()): Promise<LoadResult> {
  let s: Saved | null = null;
  for (let i = 0; i < 3 && !s; i++) {
    try {
      s = tidy(await get(KEY));
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  usePeople.setState(s ? { ...s, locked: false } : { ...only, locked: true });
  const r = await load(s?.current ?? ME);
  if (s) void cleanUp(s.list, now);
  return r;
}

async function cleanUp(list: Person[], now: number) {
  for (const p of list) if (p.removedAt && now - p.removedAt > KEEP_REMOVED) await forget(p.id);
}

/** People added or renamed in another open copy. */
export async function refreshPeople() {
  if (usePeople.getState().locked) return;
  try {
    const s = tidy(await get(KEY));
    if (s) usePeople.setState({ list: s.list, current: openNow() });
  } catch {
    /* next time */
  }
}

/** Show someone else's Steady. `after` runs in the same step, to go to the right screen. */
export async function switchTo(id: string, after?: () => void, broken = false): Promise<OpenResult> {
  const r = await openPerson(
    id,
    (d) => {
      usePeople.setState({ current: id });
      useStore.getState().become(d);
      after?.();
    },
    broken,
  );
  if (r === 'open') void change((s) => ({ ...s, current: id }));
  return r;
}

export type StartWith = 'empty' | 'coach' | 'copy';

/** The workouts of one person as a start for another: nothing about how strong they are, or what they've done. */
export function workoutsOnly(d: AppData): Pick<AppData, 'routines' | 'customExercises'> {
  return {
    customExercises: d.customExercises,
    routines: d.routines
      .filter((r) => r.exercises.length)
      .map((r) => ({
        id: uid(),
        name: r.name,
        ...(r.rest ? { rest: true } : {}),
        ...(r.aim ? { aim: r.aim } : {}),
        createdAt: Date.now(),
        exercises: r.exercises.map(({ path: _path, why: _why, ...e }) => ({ ...e, id: uid(), weight: 0 })),
      })),
  };
}

export function firstData(from: AppData, how: StartWith): AppData {
  const d = emptyData();
  // the same gym and the same scales, so units and machine levels carry over
  const settings = { ...d.settings, units: from.settings.units, levelKg: from.settings.levelKg, ...(how === 'copy' && from.settings.partDays ? { partDays: true } : {}) };
  return { ...d, settings, ...(how === 'copy' ? workoutsOnly(from) : {}) };
}

/** Add someone. Their data is stored before they're on the list. Returns their id, or null if it didn't work. */
export async function addPerson(name: string, color: string, how: StartWith, yourName?: string): Promise<string | null> {
  const id = uid();
  if (usePeople.getState().locked || !(await writePerson(id, firstData(useStore.getState().data, how)))) return null;
  const ok = await change((s) => ({
    ...s,
    list: [...s.list.map((p) => (p.id === ME && yourName ? { ...p, name: cleanName(yourName) } : p)), { id, name: cleanName(name), color }],
  }));
  return ok ? id : null;
}

export const editPerson = (id: string, patch: Partial<Pick<Person, 'name' | 'color'>>) => change((s) => ({ ...s, list: s.list.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

/** Take someone off the list. Everything they had stays for 30 days. */
export async function removePerson(id: string, after?: () => void): Promise<boolean> {
  if (id === ME) return false;
  if (openNow() === id && (await switchTo(ME, after)) !== 'open') return false;
  return change((s) => ({ current: s.current === id ? ME : s.current, list: s.list.map((p) => (p.id === id ? { ...p, removedAt: Date.now() } : p)) }));
}

export const bringBack = (id: string) => change((s) => ({ ...s, list: s.list.map(({ removedAt, ...p }) => (p.id === id || !removedAt ? p : { ...p, removedAt })) }));

/** Delete someone you removed, for good. */
export async function forget(id: string): Promise<boolean> {
  // brought back in another copy in the meantime?
  await refreshPeople();
  if (!usePeople.getState().list.some((p) => p.id === id && p.removedAt)) return false;
  return (await erasePerson(id)) && change((s) => ({ ...s, list: s.list.filter((p) => p.id !== id) }));
}

/** The helper app counts this phone, and this phone is the first person's. */
export async function phoneSteps(s: PhoneSteps) {
  if (openNow() === ME || (await changePerson(ME, (d) => withPhoneSteps(d, s))) === 'here') useStore.getState().takePhoneSteps(s);
}

/* ---------------- Backups ---------------- */

/** Everyone, in one file. 'incomplete' when someone's data couldn't be read: better no file than one with a person missing. */
export async function backUpEveryone(): Promise<'shared' | 'downloaded' | 'cancelled' | 'incomplete'> {
  const people: FamilyPerson[] = [];
  for (const p of here(usePeople.getState().list)) {
    const data = p.id === openNow() ? useStore.getState().data : await peekPerson(p.id);
    if (!data) return 'incomplete';
    people.push({ id: p.id, name: p.name, color: p.color, data });
  }
  const how = await saveEveryone(people);
  if (how === 'cancelled') return how;
  const at = Date.now();
  useStore.getState().markExported();
  for (const p of people) if (p.id !== openNow()) await changePerson(p.id, (d) => ({ ...d, lastExportAt: at }));
  return how;
}

/** Put people from a file on this phone. Returns the names that didn't work. */
export async function importPeople(people: FamilyPerson[]): Promise<string[]> {
  const failed: string[] = [];
  for (const p of people) {
    const known = usePeople.getState().list.find((x) => x.id === p.id);
    let ok: boolean;
    if (p.id === openNow()) {
      const now = useStore.getState().data;
      await addPoint('Before: data imported', now);
      useStore.getState().commit('Data imported', () => p.data, { toast: false, undoable: false });
      ok = true;
    } else if (known) ok = (await changePerson(p.id, () => p.data, 'Before: data imported')) === 'done';
    else ok = await writePerson(p.id, p.data);
    if (ok)
      ok = await change((s) => {
        const was = s.list.find((x) => x.id === p.id);
        const next = { id: p.id, name: was?.name || cleanName(p.name), color: was?.name ? was.color : COLORS.includes(p.color) ? p.color : COLORS[0] };
        return { ...s, list: was ? s.list.map((x) => (x.id === p.id ? next : x)) : [...s.list, next] };
      });
    if (!ok) failed.push(p.name || 'Me');
  }
  return failed;
}

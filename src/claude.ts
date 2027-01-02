import { create } from 'zustand';
import type { Changes } from './domain/claude/pack';
import { useStore } from './store/store';
import { flush, ME, openNow } from './store/persist';

/** Only needed when you use the coach, so it stays out of the way at the start. */
const packing = () => import('./domain/claude/pack');

/** The link to your own coach page in Claude, and what has come back from it. Kept on this phone only. */
const PAGE = 'steady-claude-page';
const HOME = 'steady-home';
const DONE = 'steady-claude-done';
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* it just won't be remembered */
  }
};

/** Only a page on claude.ai: this is where a copy of your data gets pasted. */
export function pageLink(text: string): string | null {
  try {
    const u = new URL(text.trim());
    return u.protocol === 'https:' && u.hostname === 'claude.ai' && !u.username && !u.port && /^\/(?:code\/)?artifact\/[\w-]+\/?$/.test(u.pathname) ? `https://claude.ai${u.pathname}` : null;
  } catch {
    return null;
  }
}

/** This copy of Steady. Another browser on the same phone has its own, usually empty one. */
export function home(): string {
  let h = read(HOME);
  if (!h) write(HOME, (h = Math.random().toString(36).slice(2, 12)));
  return h;
}
/** Changes come back with this, so they can't end up with someone else on the same phone. */
export const homeOf = (person = openNow()) => (person === ME ? home() : `${home()}-${person}`);

interface ClaudeState {
  page: string | null;
  /** changes waiting for your yes */
  changes: Changes | null;
  note: string | null;
}
export const useClaude = create<ClaudeState>(() => ({ page: pageLink(read(PAGE) ?? ''), changes: null, note: null }));

export function connect(link: string | null): boolean {
  const page = link === null ? null : pageLink(link);
  if (link !== null && !page) return false;
  write(PAGE, page);
  useClaude.setState({ page });
  return true;
}

export const copyForClaude = async (question?: string) =>
  (await packing()).packCopy({ at: Date.now(), home: homeOf(), site: new URL(import.meta.env.BASE_URL, location.origin).href, question: question?.trim() || undefined, data: useStore.getState().data });

const done = () => (read(DONE) ?? '').split(' ').filter(Boolean);
export const alreadyDone = (id: string) => done().includes(id);

/** Apply was tapped: remember it, and save right away in case you switch apps. */
export function markDone(id: string) {
  write(DONE, [...done().filter((x) => x !== id), id].slice(-30).join(' '));
  void flush();
}

/** Changes that were copied instead of sent by link. */
export async function takeChanges(text: string): Promise<boolean> {
  const changes = await packing().then((m) => m.readChanges(text), () => null);
  if (changes) useClaude.setState({ changes, note: null });
  return !!changes;
}

async function take(hash: string) {
  if (hash.startsWith('#claude-page=')) {
    let link = '';
    try {
      link = decodeURIComponent(hash.slice(13));
    } catch {
      /* not a link */
    }
    useClaude.setState({ note: connect(link) ? 'Your Claude coach is connected. To use it, tap Ask, then Ask Claude.' : 'That link isn’t a page in Claude, so nothing was connected.' });
  } else if (!(await takeChanges(hash))) useClaude.setState({ note: 'Those changes couldn’t be read, so nothing was changed. Try sending them again from the coach.' });
}

/** Pick up what the coach page sends: when Steady starts, and when it's already open. */
export function initClaude() {
  const ours = (h: string) => /^#claude(?:-page)?=/.test(h);
  const fromAddress = () => {
    const hash = location.hash;
    if (!ours(hash)) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    void take(hash);
  };
  fromAddress();
  window.addEventListener('hashchange', fromAddress);
  return (url: string) => {
    const hash = new URL(url).hash;
    if (ours(hash)) void take(hash);
  };
}

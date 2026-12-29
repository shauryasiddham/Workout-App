import { useMemo } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, type Location, type NavigationType } from 'react-router-dom';
import { reduced } from './motion';
import { preload } from './screens';

type Dir = 'forward' | 'back' | 'tab';
interface Transition {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
}
type VTDocument = Document & { startViewTransition?: (cb: () => void) => Transition };

const TABS = ['/', '/goals', '/progress', '/settings'];
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const pathNow = () => location.pathname.slice(base.length) || '/';
const plain = (to: string) => to.split(/[?#]/)[0];
export const isTab = (p: string) => TABS.includes(p);
/** Screens that keep the tab bar. */
export const hasTabs = (p: string) => isTab(p) || p.startsWith('/settings/');
const depth = (p: string) => (isTab(p) ? 0 : /^\/(muscle|progress\/exercise)\//.test(p) ? 2 : 1);

const idxNow = () => (history.state?.idx as number | undefined) ?? 0;
/** which page each step of the back history holds, so "back" buttons and the phone's own Back agree */
let trail: Record<number, string> = {};
try {
  trail = JSON.parse(sessionStorage.getItem('steady-trail') ?? '{}');
  history.scrollRestoration = 'manual';
} catch {
  /* private mode */
}
const scrolls = new Map<string, number>();
let here = { key: '', idx: idxNow() };
const leave = () => scrolls.set(here.key, window.scrollY);

/** Called as each page appears: remembers it, and puts the scroll where it belongs. */
export function arrive(loc: Location, type: NavigationType) {
  here = { key: loc.key, idx: idxNow() };
  trail[here.idx] = loc.pathname;
  try {
    sessionStorage.setItem('steady-trail', JSON.stringify(trail));
  } catch {
    /* fine without it */
  }
  if (!loc.hash) window.scrollTo(0, type === 'POP' ? scrolls.get(loc.key) ?? 0 : 0);
}

let run = 0;
async function transition(dir: Dir, to: string, update: () => void) {
  const mine = ++run;
  leave();
  // have the next screen's code ready first, so it slides in complete instead of empty
  await Promise.race([preload(to), new Promise((r) => setTimeout(r, 600))]);
  if (mine !== run) return;
  const d = document as VTDocument;
  const root = document.documentElement;
  if (!d.startViewTransition || reduced() || document.hidden) return update();
  root.dataset.nav = dir;
  if (dir !== 'tab' && hasTabs(pathNow()) && hasTabs(to)) root.dataset.bar = '';
  const t = d.startViewTransition(() => flushSync(update));
  t.ready.catch(() => {}); // skipped because another one started: fine
  t.updateCallbackDone.catch(() => {});
  await t.finished.catch(() => {});
  if (mine === run) {
    delete root.dataset.nav;
    delete root.dataset.bar;
  }
}

// The phone's Back (and a browser's Forward): hold the router until the old page has been captured.
let replay = false;
window.addEventListener(
  'popstate',
  (e) => {
    if (replay) return;
    const to = pathNow();
    if (to === trail[here.idx]) return;
    if (reduced() || !(document as VTDocument).startViewTransition || (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return void leave();
    e.stopImmediatePropagation();
    void transition(idxNow() < here.idx ? 'back' : 'forward', to, () => {
      replay = true;
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
      replay = false;
    });
  },
  true,
);

export interface Nav {
  (to: string, opts?: { replace?: boolean }): void;
  /** Back to where you came from, or to `to` when there's nothing behind this page (or it's a different one). */
  back(to: string, exact?: boolean): void;
}

/** Like useNavigate, but pages slide in, slide back out, and tabs cross-fade. */
export function useNav(): Nav {
  const navigate = useNavigate();
  return useMemo(() => {
    const go = (to: string, opts: { replace?: boolean } = {}, dir?: Dir) => {
      const from = pathNow();
      const next = plain(to);
      if (from === next) return navigate(to, opts);
      void transition(dir ?? (isTab(from) && isTab(next) ? 'tab' : depth(next) < depth(from) ? 'back' : 'forward'), next, () => navigate(to, opts));
    };
    const nav = ((to, opts) => go(to, opts)) as Nav;
    nav.back = (to, exact = false) => {
      const behind = trail[idxNow() - 1];
      if (idxNow() > 0 && behind !== undefined && (!exact || behind === to)) history.back();
      else go(to, { replace: true }, 'back');
    };
    return nav;
  }, [navigate]);
}

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

export const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const GLIDE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * Lets something animate away after React has already removed it: a lifeless copy plays the exit
 * and disappears. Taps go straight through it, so nothing ever waits for an animation.
 */
export function useGhost(ref: RefObject<HTMLElement>, play: (ghost: HTMLElement) => Animation[], skip: () => boolean = () => false) {
  const fns = useRef({ play, skip });
  fns.current = { play, skip };
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el || reduced()) return;
      const ghost = el.cloneNode(true) as HTMLElement;
      const from = [el, ...el.querySelectorAll<HTMLElement>('*')];
      const scrolled = from.flatMap((x, i) => (x.scrollTop ? [[i, x.scrollTop] as const] : []));
      queueMicrotask(() => {
        if (el.isConnected || fns.current.skip()) return;
        ghost.inert = true;
        ghost.setAttribute('aria-hidden', 'true');
        for (const x of [ghost, ...ghost.querySelectorAll('[role],[id],[aria-live]')]) for (const a of ['role', 'id', 'aria-live', 'aria-modal']) x.removeAttribute(a);
        ghost.classList.add('leaving');
        document.getElementById('root')!.append(ghost);
        const to = [ghost, ...ghost.querySelectorAll<HTMLElement>('*')];
        for (const [i, y] of scrolled) to[i].scrollTop = y;
        const remove = () => ghost.remove();
        Promise.all(fns.current.play(ghost).map((a) => a.finished)).then(remove, remove);
      });
    };
  }, [ref]);
}

export const fadeAway = (el: Element, ms = 200) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
export const slideAway = (el: HTMLElement, to: string, ms = 260) => el.animate([{ transform: el.style.transform || 'none' }, { transform: to }], { duration: ms, easing: GLIDE, fill: 'forwards' });

let arriving: Promise<unknown> | null = null;
/** Tells rings, numbers and long pages that a page is on its way in, so they wait their turn. */
export function moving(p: Promise<unknown>) {
  arriving = p;
  const end = () => arriving === p && (arriving = null);
  p.then(end, end);
}
/** Resolves once the page has stopped moving. */
export const settled = (): Promise<unknown> => (arriving ? arriving.catch(() => {}) : Promise.resolve());

/** What each ring, bar and number last showed, so it can carry on from there next time you see it. */
const seen = new Map<string, number>();

/** The value to draw: starts from what was last shown under this id, then moves to the new one. */
export function useGrow(value: number, id?: string): number {
  const [v, setV] = useState(() => (id && !reduced() ? seen.get(id) ?? 0 : value));
  useEffect(() => {
    if (!id) return;
    seen.set(id, value);
    let off = false;
    let raf = 0;
    void settled().then(() => {
      if (!off) raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setV(value))));
    });
    return () => {
      off = true;
      cancelAnimationFrame(raf);
    };
  }, [value, id]);
  return id ? v : value;
}

/** Counts a number up (or down) from what was last shown. React keeps the real text; this only animates it. */
export function useCount(ref: RefObject<HTMLElement>, value: number, format: (n: number) => string, id: string) {
  const fmt = useRef(format);
  fmt.current = format;
  useLayoutEffect(() => {
    const el = ref.current;
    const from = seen.get(id) ?? 0;
    seen.set(id, value);
    if (!el || from === value || reduced()) return;
    let start = 0;
    let off = false;
    const whole = Number.isInteger(value) && Number.isInteger(from);
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - start) / 650);
      const n = from + (value - from) * (1 - (1 - t) ** 3);
      el.textContent = fmt.current(t === 1 ? value : whole ? Math.round(n) : Math.round(n * 10) / 10);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    el.textContent = fmt.current(from);
    void settled().then(() => {
      if (off) return;
      start = performance.now();
      raf = requestAnimationFrame(tick);
    });
    return () => {
      off = true;
      cancelAnimationFrame(raf);
      el.textContent = fmt.current(value);
    };
  }, [ref, value, id]);
}

/** When a list changes order, its rows travel to their new places. Rows need data-flip. */
export function useFlip<T extends HTMLElement>(order: string) {
  const ref = useRef<T>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    ref.current?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
      const key = el.dataset.flip!;
      next.set(key, el.offsetTop);
      const old = tops.current.get(key);
      if (reduced() || !tops.current.size) return;
      if (old === undefined) el.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: GLIDE });
      else if (old !== el.offsetTop) el.animate([{ transform: `translateY(${old - el.offsetTop}px)` }, { transform: 'none' }], { duration: 260, easing: GLIDE });
    });
    tops.current = next;
  }, [order]);
  return ref;
}

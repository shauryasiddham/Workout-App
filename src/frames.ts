import { useEffect, useState } from 'react';
import { reduced } from './motion';

/**
 * Phones with a fast screen slow it down when nothing is moving. When you tap, and for a second
 * after you stop scrolling, a dot in the background colour keeps moving, so the screen has a reason to
 * stay at full speed.
 */
const LINGER = 1000;
let dot: Animation | null = null;
let holds = 0;
let stop: ReturnType<typeof setTimeout> | undefined;

function rest(ms: number) {
  clearTimeout(stop);
  stop = setTimeout(() => !holds && dot?.pause(), ms);
}
function wake() {
  if (!dot || reduced()) return;
  if (dot.playState !== 'running') dot.play();
  rest(LINGER);
}

/** A scrolling page already keeps the screen busy. */
function pause() {
  if (!holds && dot?.playState === 'running') dot.pause();
}

export function initFrames(): () => void {
  if (dot || !document.body.animate) return () => {};
  const el = document.createElement('i');
  el.className = 'frame-dot';
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  dot = el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(4px)' }], { duration: 400, iterations: Infinity, direction: 'alternate' });
  dot.pause();
  const on = ['pointerdown', 'touchend', 'scrollend'] as const;
  on.forEach((e) => window.addEventListener(e, wake, { passive: true, capture: true }));
  window.addEventListener('scroll', pause, { passive: true, capture: true });
  return () => {
    on.forEach((e) => window.removeEventListener(e, wake, { capture: true }));
    window.removeEventListener('scroll', pause, { capture: true });
    clearTimeout(stop);
    dot?.cancel();
    dot = null;
    el.remove();
  };
}

const USUAL = [60, 90, 120, 144, 165];
/** Frames a second from the times between frames; the middle value, so one hiccup doesn't count. */
export function rateOf(gaps: number[]): number {
  if (!gaps.length) return 0;
  const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  const hz = 1000 / Math.max(mid, 1);
  return USUAL.find((u) => Math.abs(u - hz) / u < 0.07) ?? Math.round(hz);
}

/** The speed your screen is really running at, or null while it's being measured. */
export function useScreenRate(again: number): number | null {
  const [hz, setHz] = useState<number | null>(null);
  useEffect(() => {
    setHz(null);
    holds++;
    wake();
    let raf = 0;
    let last = 0;
    const gaps: number[] = [];
    const from = performance.now() + 700; // let the page settle first
    const tick = (t: number) => {
      if (t > from && last) gaps.push(t - last);
      last = t;
      if (t < from + 1000) raf = requestAnimationFrame(tick);
      else setHz(rateOf(gaps));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      holds--;
      rest(LINGER);
    };
  }, [again]);
  return hz;
}

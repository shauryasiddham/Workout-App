import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fadeAway, reduced, slideAway, useGhost } from '../motion';

interface CloseWatcherLike {
  onclose: (() => void) | null;
  destroy(): void;
}
const stack: symbol[] = [];

/** Escape and the phone's Back button close the panel that's on top. */
function useDismiss(close: { current: () => void }) {
  useEffect(() => {
    const CW = (window as Window & { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher;
    if (CW) {
      const w = new CW();
      w.onclose = () => close.current();
      return () => {
        w.onclose = null;
        w.destroy();
      };
    }
    const me = Symbol();
    stack.push(me);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && stack[stack.length - 1] === me && close.current();
    window.addEventListener('keydown', k);
    return () => {
      stack.splice(stack.indexOf(me), 1);
      window.removeEventListener('keydown', k);
    };
  }, [close]);
}

/** Pull the panel down to close it: from its top edge any time, or from anywhere once it's scrolled to the top. */
function useDrag(panel: { current: HTMLDivElement | null }, close: { current: () => void }) {
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let s: { x: number; y: number; head: boolean; dy: number; t: number; v: number; on: boolean } | null = null;
    const zoom = () => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      const target = e.target as HTMLElement;
      s = e.touches.length > 1 || target.closest('input[type="range"], textarea') ? null : { x: t.clientX, y: t.clientY, head: !!target.closest('.sheet-head'), dy: 0, t: e.timeStamp, v: 0, on: false };
    };
    const move = (e: TouchEvent) => {
      if (!s) return;
      const t = e.touches[0];
      const dy = t.clientY - s.y;
      if (!s.on) {
        const down = dy > 6 && dy > Math.abs(t.clientX - s.x) * 1.4;
        if (down && (s.head || el.scrollTop <= 0)) {
          s.on = true;
          s.y = t.clientY;
          el.style.transition = 'none';
          el.style.animation = 'none';
        } else if (Math.abs(dy) > 6 || Math.abs(t.clientX - s.x) > 6) {
          s = null;
          return;
        }
      }
      if (!s.on) return;
      if (e.cancelable) e.preventDefault();
      const d = Math.max(0, t.clientY - s.y) / zoom();
      s.v = (d - s.dy) / Math.max(1, e.timeStamp - s.t);
      s.dy = d;
      s.t = e.timeStamp;
      el.style.transform = `translateY(${d}px)`;
      el.parentElement!.style.setProperty('--fade', String(Math.max(0.2, 1 - d / (el.offsetHeight || 1))));
    };
    const end = () => {
      if (!s?.on) return void (s = null);
      const go = s.dy > Math.min(140, el.offsetHeight * 0.3) || (s.v > 0.5 && s.dy > 24);
      s = null;
      if (go) return close.current();
      el.style.transition = '';
      el.style.transform = '';
      el.parentElement!.style.removeProperty('--fade');
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [panel, close]);
}

let lastGone = 0;

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useDismiss(close);
  useDrag(panel, close);
  useGhost(
    wrap,
    (g) => [fadeAway(g.querySelector('.sheet-shade')!, 240), slideAway(g.querySelector<HTMLElement>('.sheet')!, 'translateY(100%)')],
    // one panel replacing another swaps in place
    () => !!document.querySelector('.sheet-backdrop:not(.leaving)'),
  );
  useLayoutEffect(() => {
    if (!reduced() && performance.now() - lastGone < 60) wrap.current?.classList.add('swap');
    const opener = document.activeElement;
    return () => {
      lastGone = performance.now();
      if (opener instanceof HTMLButtonElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      className="sheet-backdrop"
      ref={wrap}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="sheet-shade" />
      <div className="sheet" ref={panel} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <i className="sheet-grip" aria-hidden="true" />
          <div className="row between">
            <h2>{title}</h2>
            <button className="btn small ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.getElementById('root')!,
  );
}

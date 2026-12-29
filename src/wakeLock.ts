import { useEffect, useSyncExternalStore } from 'react';
import { useStore } from './store/store';

/**
 * Keeps the phone's screen on while Steady is in front of you.
 * The phone drops the lock whenever you switch away or battery saver kicks in, so it's asked for again
 * when you come back, and on your next tap if it was refused.
 */
export type Awake = 'on' | 'off' | 'refused' | 'unsupported';

const supported = () => 'wakeLock' in navigator;
let lock: WakeLockSentinel | null = null;
let asking = false;
let training = 0;
let status: Awake = supported() ? 'off' : 'unsupported';
const listeners = new Set<() => void>();
const say = (s: Awake) => {
  if (s === status) return;
  status = s;
  listeners.forEach((l) => l());
};

function wanted(): boolean {
  const { ready, data } = useStore.getState();
  const k = data.settings.keepAwake;
  return ready && (k === 'always' || (k === 'training' && training > 0));
}

async function sync() {
  if (!supported()) return;
  if (!wanted()) {
    const l = lock;
    lock = null;
    say('off');
    await l?.release().catch(() => {});
    return;
  }
  if (lock || asking || document.visibilityState !== 'visible') return;
  asking = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    lock = l;
    say('on');
    l.addEventListener('release', () => {
      if (lock !== l) return;
      lock = null;
      say('off');
      // still looking at the app: ask again in a moment (if it's refused then, the next tap tries again)
      setTimeout(() => void sync(), 1000);
    });
  } catch {
    say('refused');
  }
  asking = false;
  // settings may have changed while the phone was answering
  if (!wanted() && lock) void sync();
}

export function initWakeLock(): () => void {
  const again = () => void sync();
  const tap = () => !lock && void sync();
  document.addEventListener('visibilitychange', again);
  document.addEventListener('pointerup', tap, { passive: true });
  const stop = useStore.subscribe((s, p) => (s.ready !== p.ready || s.data.settings.keepAwake !== p.data.settings.keepAwake) && again());
  again();
  return () => {
    document.removeEventListener('visibilitychange', again);
    document.removeEventListener('pointerup', tap);
    stop();
  };
}

/** Marks this screen as training, for "only while training". */
export function useTraining() {
  useEffect(() => {
    training++;
    void sync();
    return () => {
      training--;
      void sync();
    };
  }, []);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useAwake = (): Awake => useSyncExternalStore(subscribe, () => status);

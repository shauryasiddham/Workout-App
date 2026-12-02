import { registerSW } from 'virtual:pwa-register';
import { flush } from '../store/persist';
import { useStore } from '../store/store';

/**
 * Automatic updates.
 * - Checks for a new version on launch, when the app returns to the foreground, and every 30 min.
 * - Applies it straight away unless a workout screen is open; then it waits for the next safe moment.
 * - Saves everything before reloading, then shows a small "updated" toast.
 */

const CHECK_EVERY = 30 * 60 * 1000;
const FLAG = 'steady-just-updated';

let reg: ServiceWorkerRegistration | undefined;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
let waiting = false;
let isSafe: () => boolean = () => true;

export function setSafeCheck(fn: () => boolean) {
  isSafe = fn;
}

async function apply() {
  if (!reg?.waiting && !updateSW) return;
  waiting = false;
  await flush();
  try {
    sessionStorage.setItem(FLAG, '1');
  } catch {}
  let done = false;
  const reload = () => {
    if (done) return;
    done = true;
    window.location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
  if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
  else await updateSW?.(false);
  setTimeout(reload, 4000); // fallback if controllerchange never arrives
}

/** Call whenever the app reaches a safe point (e.g. route change). */
export function maybeApplyUpdate() {
  if (waiting && isSafe()) void apply();
}

export function updatePending() {
  return waiting;
}

/** Manually check. Resolves to 'updating' | 'waiting' | 'latest' | 'unsupported'. */
export async function checkForUpdates(): Promise<'updating' | 'waiting' | 'latest' | 'unsupported'> {
  if (!reg) return 'unsupported';
  try {
    await reg.update();
  } catch {
    return 'latest';
  }
  // Give the browser a moment to install a found worker.
  await new Promise((r) => setTimeout(r, 1500));
  if (waiting) return isSafe() ? 'updating' : 'waiting';
  return 'latest';
}

export function initUpdater() {
  try {
    if (sessionStorage.getItem(FLAG)) {
      sessionStorage.removeItem(FLAG);
      setTimeout(() => useStore.getState().showToast('App updated — enjoy the latest version'), 600);
    }
  } catch {}

  if (!('serviceWorker' in navigator)) return;

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      waiting = true;
      maybeApplyUpdate();
    },
    onRegisteredSW(_url, r) {
      reg = r;
      if (!r) return;
      setInterval(() => {
        if (navigator.onLine) r.update().catch(() => {});
      }, CHECK_EVERY);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) r.update().catch(() => {});
      });
    },
  });
}

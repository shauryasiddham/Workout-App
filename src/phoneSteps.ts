import { readSteps, type PhoneSteps } from './domain/phoneSteps';
import { useStore } from './store/store';

let waiting: PhoneSteps | null = null;

const give = () => {
  if (!waiting || !useStore.getState().ready) return;
  const s = waiting;
  waiting = null;
  useStore.getState().takePhoneSteps(s);
};

const take = (hash: string) => {
  const s = readSteps(hash);
  if (s && s.at > (waiting?.at ?? 0)) waiting = s;
  give();
};

/** Pick up steps from the helper app: when Steady starts, and when it's already open. */
export function initPhoneSteps() {
  const fromAddress = () => {
    if (!location.hash.startsWith('#steps=')) return;
    const hash = location.hash;
    // out of the address, so going back or reloading doesn't hand it over again
    history.replaceState(history.state, '', location.pathname + location.search);
    take(hash);
  };
  fromAddress();
  window.addEventListener('hashchange', fromAddress);
  const queue = (window as Window & { launchQueue?: { setConsumer(f: (p: { targetURL?: string }) => void): void } }).launchQueue;
  queue?.setConsumer((p) => {
    if (p.targetURL) take(new URL(p.targetURL).hash);
  });
  useStore.subscribe(give);
}

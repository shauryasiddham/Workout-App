import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { flush, onOtherCopy, onSaveState } from './store/persist';
import { refreshPeople, start } from './store/people';
import { useStore } from './store/store';
import { initUpdater } from './pwa/updater';
import { initPhoneSteps } from './phoneSteps';
import { initClaude } from './claude';

// links that bring something: steps from the helper app, changes from the Claude coach
const receivers = [initPhoneSteps(), initClaude()];
(window as Window & { launchQueue?: { setConsumer(f: (p: { targetURL?: string }) => void): void } }).launchQueue?.setConsumer((p) => {
  if (p.targetURL) for (const r of receivers) r(p.targetURL);
});
onSaveState((ok) => {
  if (useStore.getState().saveFailed === ok) useStore.setState({ saveFailed: !ok });
});
onOtherCopy((d) => useStore.getState().adopt(d));
start().then((r) => (r.ok ? useStore.getState().hydrate(r.data) : useStore.setState({ loadFailed: true })));

// Save immediately when the app is hidden or closed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush();
  else void refreshPeople();
});
window.addEventListener('pagehide', () => void flush());
window.addEventListener('beforeunload', () => void flush());

initUpdater();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

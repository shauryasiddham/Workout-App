import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import { flush, load, onSaveState } from './store/persist';
import { useStore } from './store/store';
import { initUpdater } from './pwa/updater';
import { initPhoneSteps } from './phoneSteps';

initPhoneSteps();
onSaveState((ok) => {
  if (useStore.getState().saveFailed === ok) useStore.setState({ saveFailed: !ok });
});
load().then((r) => (r.ok ? useStore.getState().hydrate(r.data) : useStore.setState({ loadFailed: true })));

// Save immediately when the app is hidden or closed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void flush();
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

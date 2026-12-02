import { useEffect } from 'react';
import { THEMES } from './styles/themes';
import { useStore } from './store/store';

/** Applies theme + mode to <html>, follows the system setting when mode is "system". */
export function useApplyTheme() {
  const theme = useStore((s) => s.data.settings.theme);
  const mode = useStore((s) => s.data.settings.mode);
  const ready = useStore((s) => s.ready);

  useEffect(() => {
    if (!ready) return;
    const mq = matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const m = mode === 'system' ? (mq.matches ? 'light' : 'dark') : mode;
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.dataset.mode = m;
      const meta = document.querySelector('meta[name="theme-color"]');
      meta?.setAttribute('content', THEMES[theme][m].bg);
      try {
        localStorage.setItem('steady-theme', JSON.stringify({ theme, mode }));
      } catch {}
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, mode, ready]);
}

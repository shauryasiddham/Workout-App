import { useEffect } from 'react';
import { THEMES } from './styles/themes';
import { useStore } from './store/store';

/** Applies theme + mode to <html>, follows the system setting when mode is "system". */
export function useApplyTheme() {
  const theme = useStore((s) => s.data.settings.theme);
  const mode = useStore((s) => s.data.settings.mode);
  const font = useStore((s) => s.data.settings.font);
  const ready = useStore((s) => s.ready);
  const layout = useStore((s) => s.data.settings.layout);
  const corners = useStore((s) => s.data.settings.corners);
  const textSize = useStore((s) => s.data.settings.textSize);

  useEffect(() => {
    if (!ready) return;
    const mq = matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const m = mode === 'system' ? (mq.matches ? 'light' : 'dark') : mode;
      const root = document.documentElement;
      root.dataset.theme = theme;
      root.dataset.mode = m;
      root.dataset.layout = layout;
      root.dataset.corners = corners;
      root.dataset.text = textSize;
      root.dataset.font = font;
      const meta = document.querySelector('meta[name="theme-color"]');
      meta?.setAttribute('content', THEMES[theme][m].bg);
      try {
        localStorage.setItem('steady-theme', JSON.stringify({ theme, mode, layout, corners, textSize, font }));
      } catch {}
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, mode, layout, corners, textSize, font, ready]);
}

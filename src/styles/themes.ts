import type { ThemeName } from '../domain/types';

export interface Palette {
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  text: string;
  textDim: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  success: string;
}

export const THEMES: Record<ThemeName, { label: string; dark: Palette; light: Palette }> = {
  lime: {
    label: 'Lime Track',
    dark: { bg: '#0F1115', surface: '#181B21', surface2: '#22262E', line: '#2C313A', text: '#F2F4F7', textDim: '#A3AAB6', accent: '#C6F432', onAccent: '#0F1115', accentSoft: 'rgba(198,244,50,0.14)', success: '#C6F432' },
    light: { bg: '#F6F7F2', surface: '#FFFFFF', surface2: '#ECEEE6', line: '#DCDFD3', text: '#14161A', textDim: '#575D66', accent: '#4F6B00', onAccent: '#FFFFFF', accentSoft: 'rgba(79,107,0,0.10)', success: '#4F6B00' },
  },
  ocean: {
    label: 'Ocean Calm',
    dark: { bg: '#0E1726', surface: '#152135', surface2: '#1D2B43', line: '#273752', text: '#EEF3FA', textDim: '#9DADC4', accent: '#3DDCCB', onAccent: '#0B1624', accentSoft: 'rgba(61,220,203,0.14)', success: '#3DDCCB' },
    light: { bg: '#F2F6F9', surface: '#FFFFFF', surface2: '#E5ECF2', line: '#D3DDE6', text: '#0F1A2A', textDim: '#4F5F73', accent: '#0B7A71', onAccent: '#FFFFFF', accentSoft: 'rgba(11,122,113,0.10)', success: '#0B7A71' },
  },
  ember: {
    label: 'Ember',
    dark: { bg: '#141210', surface: '#1E1B18', surface2: '#2A2622', line: '#36302B', text: '#F7F2EC', textDim: '#B5A99C', accent: '#FF7A45', onAccent: '#1A0E07', accentSoft: 'rgba(255,122,69,0.15)', success: '#FF7A45' },
    light: { bg: '#FAF6F1', surface: '#FFFFFF', surface2: '#F0E8DF', line: '#E3D8CB', text: '#1C1713', textDim: '#66594D', accent: '#B0461A', onAccent: '#FFFFFF', accentSoft: 'rgba(176,70,26,0.10)', success: '#B0461A' },
  },
};

export function paletteCss(): string {
  const out: string[] = [];
  for (const [name, t] of Object.entries(THEMES)) {
    for (const mode of ['dark', 'light'] as const) {
      const p = t[mode];
      out.push(
        `:root[data-theme="${name}"][data-mode="${mode}"]{color-scheme:${mode};--bg:${p.bg};--surface:${p.surface};--surface-2:${p.surface2};--line:${p.line};--text:${p.text};--text-dim:${p.textDim};--accent:${p.accent};--on-accent:${p.onAccent};--accent-soft:${p.accentSoft};--success:${p.success};}`,
      );
    }
  }
  return out.join('\n');
}

/** WCAG relative luminance / contrast helpers. */
export function luminance(hex: string): number {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

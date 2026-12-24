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
  midnight: {
    label: 'Midnight',
    dark: { bg: '#000000', surface: '#0E0E11', surface2: '#1B1B20', line: '#2B2B32', text: '#F5F5F7', textDim: '#A1A1AC', accent: '#7AB8FF', onAccent: '#04121F', accentSoft: 'rgba(122,184,255,0.16)', success: '#7AB8FF' },
    light: { bg: '#F4F6FA', surface: '#FFFFFF', surface2: '#E6EAF2', line: '#D3D9E4', text: '#11151C', textDim: '#525C6C', accent: '#1B5FAE', onAccent: '#FFFFFF', accentSoft: 'rgba(27,95,174,0.10)', success: '#1B5FAE' },
  },
  mono: {
    label: 'Mono',
    dark: { bg: '#121212', surface: '#1C1C1C', surface2: '#292929', line: '#373737', text: '#F4F4F4', textDim: '#ABABAB', accent: '#F4F4F4', onAccent: '#121212', accentSoft: 'rgba(244,244,244,0.13)', success: '#F4F4F4' },
    light: { bg: '#F6F6F6', surface: '#FFFFFF', surface2: '#EAEAEA', line: '#D8D8D8', text: '#141414', textDim: '#575757', accent: '#1A1A1A', onAccent: '#FFFFFF', accentSoft: 'rgba(20,20,20,0.08)', success: '#1A1A1A' },
  },
  violet: {
    label: 'Violet',
    dark: { bg: '#13111C', surface: '#1D1A2A', surface2: '#29253A', line: '#363149', text: '#F3F1FA', textDim: '#ADA6C2', accent: '#B9A2FF', onAccent: '#150F29', accentSoft: 'rgba(185,162,255,0.16)', success: '#B9A2FF' },
    light: { bg: '#F7F5FC', surface: '#FFFFFF', surface2: '#ECE8F6', line: '#DCD5EC', text: '#1A1626', textDim: '#5D5670', accent: '#6240C4', onAccent: '#FFFFFF', accentSoft: 'rgba(98,64,196,0.10)', success: '#6240C4' },
  },
  rose: {
    label: 'Rose',
    dark: { bg: '#181114', surface: '#231A1E', surface2: '#31252A', line: '#403138', text: '#FAF1F4', textDim: '#BFA7B0', accent: '#FF9DB8', onAccent: '#2A0D17', accentSoft: 'rgba(255,157,184,0.15)', success: '#FF9DB8' },
    light: { bg: '#FCF5F7', surface: '#FFFFFF', surface2: '#F5E6EB', line: '#EAD3DB', text: '#25161B', textDim: '#6C545D', accent: '#A92E58', onAccent: '#FFFFFF', accentSoft: 'rgba(169,46,88,0.09)', success: '#A92E58' },
  },
  forest: {
    label: 'Forest',
    dark: { bg: '#0F1512', surface: '#18211C', surface2: '#223029', line: '#2F3F36', text: '#EFF5F1', textDim: '#A0B1A7', accent: '#74D99F', onAccent: '#07180F', accentSoft: 'rgba(116,217,159,0.15)', success: '#74D99F' },
    light: { bg: '#F3F7F4', surface: '#FFFFFF', surface2: '#E3ECE6', line: '#D0DDD5', text: '#122019', textDim: '#4E6157', accent: '#1F6B43', onAccent: '#FFFFFF', accentSoft: 'rgba(31,107,67,0.10)', success: '#1F6B43' },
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

import { describe, expect, it } from 'vitest';
import { THEMES, contrast } from '../src/styles/themes';

describe('theme contrast (WCAG AA)', () => {
  for (const [name, t] of Object.entries(THEMES)) {
    for (const mode of ['dark', 'light'] as const) {
      const p = t[mode];
      it(`${name}/${mode}`, () => {
        for (const bg of [p.bg, p.surface, p.surface2]) {
          expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.textDim, bg)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(p.accent, bg)).toBeGreaterThanOrEqual(3); // large text, icons, borders
        }
        expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accent, p.bg)).toBeGreaterThanOrEqual(4.5); // accent used for normal-size text on bg
      });
    }
  }
});

import { readFileSync } from 'node:fs';
import { paletteCss } from '../src/styles/themes';
it('tokens.css is in sync with themes.ts', () => {
  const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
  expect(css).toContain(paletteCss());
});

describe('tinted cards and buttons', () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a: string, b: string, k: number) => '#' + rgb(a).map((v, i) => Math.round(v * k + rgb(b)[i] * (1 - k)).toString(16).padStart(2, '0')).join('');
  for (const [name, t] of Object.entries(THEMES))
    for (const mode of ['dark', 'light'] as const) {
      const p = t[mode];
      it(`${name}/${mode}`, () => {
        const tint = mix(p.accent, p.surface, 0.13);
        expect(contrast(p.text, tint)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.textDim, tint)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accent, tint)).toBeGreaterThanOrEqual(3.5); // numbers in rings, bold labels
        const edge = mode === 'dark' ? mix('#ffffff', p.accent, 0.14) : mix('#000000', p.accent, 0.12);
        expect(contrast(p.onAccent, edge)).toBeGreaterThanOrEqual(4.5);
      });
    }
});

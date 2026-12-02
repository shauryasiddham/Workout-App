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

// Regenerates src/styles/tokens.css from src/styles/themes.ts. Run: npx vite-node scripts/gen-tokens.ts
import { writeFileSync } from 'node:fs';
import { paletteCss } from '../src/styles/themes';
writeFileSync(new URL('../src/styles/tokens.css', import.meta.url), `/* Generated from themes.ts by scripts/gen-tokens.ts. Do not edit by hand. */\n${paletteCss()}\n`);

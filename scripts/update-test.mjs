// Verifies auto-update: v1 running, v2 deployed -> held during workout, applied after, data kept.
// Usage: serve dist on :4173, then: node scripts/update-test.mjs   (script rebuilds dist as v2 midway)
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://localhost:4173';
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };

const pkgPath = new URL('../package.json', import.meta.url);
const pkgRaw = readFileSync(pkgPath, 'utf8');
const build = () => execSync('npx vite build', { stdio: 'ignore' });

try {
  build(); // v1
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  // make data: a routine and an active workout
  await page.getByRole('button', { name: 'Create your first routine' }).click();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('button', { name: /^Squat/ }).click();
  await page.getByRole('button', { name: 'Save routine' }).click();
  await page.getByRole('button', { name: 'Start Workout' }).click();
  await page.getByRole('button', { name: /Log set 1/ }).click();
  await page.waitForTimeout(600);

  // deploy v2
  writeFileSync(pkgPath, pkgRaw.replace('"version": "1.0.0"', '"version": "1.0.1"'));
  build();

  await page.evaluate(() => { window.__v1 = true; });
  // what the app does on focus/interval:
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForTimeout(2500);
  assert(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!r.waiting)), 'v2 downloaded and waiting');
  assert((await page.evaluate(() => window.__v1)) && page.url().endsWith('/workout'), 'no reload during an active workout');

  await page.getByRole('button', { name: 'Save & exit' }).click();
  await page.getByText('App updated').waitFor({ timeout: 8000 });
  assert(true, 'update applied at a safe moment with a friendly toast');
  assert(await page.getByRole('button', { name: 'Resume Workout' }).isVisible(), 'workout data survived the update');
  await page.getByRole('link', { name: 'Settings' }).click();
  assert(await page.getByText('Version 1.0.1').isVisible(), 'now running v2');
  await browser.close();
  console.log('UPDATE TEST PASSED');
} finally {
  writeFileSync(pkgPath, pkgRaw);
  build();
}

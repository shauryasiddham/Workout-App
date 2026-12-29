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
  await page.getByRole('button', { name: /^Create your workout/ }).click();
  await page.getByRole('button', { name: 'Add exercises' }).click();
  await page.getByRole('button', { name: 'Add Bodyweight Squat', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Start Workout' }).click();
  await page.getByRole('button', { name: /Log set 1/ }).click();
  await page.waitForTimeout(600);

  // deploy v2
  const v1 = JSON.parse(pkgRaw).version;
  const v2 = v1.replace(/\d+$/, (n) => String(+n + 1));
  writeFileSync(pkgPath, pkgRaw.replace(`"version": "${v1}"`, `"version": "${v2}"`));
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
  assert(await page.getByRole('button', { name: 'Resume Workout' }).waitFor({ timeout: 4000 }).then(() => true, () => false), 'workout data survived the update');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: /^App/ }).click();
  assert(await page.getByText(`Version ${v2}`).waitFor({ timeout: 4000 }).then(() => true, () => false), `now running v2 (${v2})`);
  await browser.close();
  console.log('UPDATE TEST PASSED');
} finally {
  writeFileSync(pkgPath, pkgRaw);
  build();
}

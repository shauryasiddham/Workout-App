// End-to-end check of the main flow at phone size. Usage: node scripts/e2e.mjs [baseUrl] [shotsDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:4173';
const shots = process.argv[3] || 'shots';
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
await page.getByRole('button', { name: 'Create your first routine' }).click();
await page.getByLabel('Routine name').fill('Full Body A');
for (const ex of ['Goblet Squat', 'Push-up', 'Dumbbell Row']) {
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByLabel('Search exercises').fill(ex.split(' ')[0]);
  await page.getByRole('button', { name: new RegExp('^' + ex) }).first().click();
}
// give the squat a weight
await page.getByRole('button', { name: 'Edit Goblet Squat' }).click();
await page.getByLabel('Weight (kg)').fill('16');
await page.getByRole('button', { name: 'Done' }).click();
await page.getByRole('button', { name: 'Save routine' }).click();
await page.screenshot({ path: `${shots}/today.png` });
assert(await page.getByRole('button', { name: 'Start Workout' }).isVisible(), 'Today shows Start Workout');

// settings: no rest timer so the flow is quick
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
await page.getByRole('link', { name: 'Today' }).click();

await page.getByRole('button', { name: 'Start Workout' }).click();
assert(await page.getByText('Exercise 1 of 3').isVisible(), 'one exercise at a time');
assert(await page.getByText('Form tips').isVisible(), 'form tips shown');
await page.getByRole('button', { name: /Log set 1 — 10 × 16 kg/ }).click(); // one tap
await page.screenshot({ path: `${shots}/workout.png` });
await page.getByRole('button', { name: 'Undo' }).click();
assert(await page.getByRole('button', { name: /Log set 1/ }).isVisible(), 'undo removed the set');

for (let e = 0; e < 3; e++) {
  for (let k = 1; k <= 3; k++) await page.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  if (e < 2) await page.getByRole('button', { name: /Next exercise/ }).click();
}
await page.getByRole('button', { name: /Finish workout/ }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/finish.png` });
assert(await page.locator('.celebrate').isVisible(), 'celebration shown');
await page.getByRole('button', { name: 'Done' }).click();

// autosave survives reload
await page.waitForTimeout(500);
await page.reload();
assert(await page.getByText('1 of 3', { exact: false }).first().isVisible(), 'progress persisted after reload');

// second workout beats reps with good form -> PB
await page.getByRole('button', { name: 'Start Workout' }).click();
await page.getByRole('button', { name: 'Change reps or weight' }).click();
await page.getByRole('button', { name: 'More reps' }).click();
await page.getByRole('button', { name: /Log set 1 — 11 × 16 kg/ }).click();
await page.getByText(/New best: 11 reps/).waitFor({ timeout: 3000 });
await page.screenshot({ path: `${shots}/pb.png` });
assert(true, 'PB celebration');
await page.getByRole('button', { name: 'Save & exit' }).click();
await page.getByRole('button', { name: 'Resume Workout' }).waitFor({ timeout: 3000 });
assert(true, 'resume available');

await page.getByRole('link', { name: 'Progress' }).click();
await page.waitForSelector('.badges');
assert(await page.getByText('First Step').isVisible(), 'badges render');
await page.screenshot({ path: `${shots}/progress.png`, fullPage: true });

// themes
await page.getByRole('link', { name: 'Settings' }).click();
await page.screenshot({ path: `${shots}/settings.png`, fullPage: true });
for (const [label, key] of [['Lime Track', 'lime'], ['Ocean Calm', 'ocean'], ['Ember', 'ember']]) {
  await page.getByRole('button', { name: label }).click();
  for (const mode of ['Dark', 'Light']) {
    await page.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: mode }).click();
    const attrs = await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.mode]);
    assert(attrs[0] === key && attrs[1] === mode.toLowerCase(), `theme ${key}/${mode.toLowerCase()}`);
    await page.getByRole('link', { name: 'Today' }).click();
    await page.screenshot({ path: `${shots}/today-${key}-${mode.toLowerCase()}.png` });
    await page.getByRole('link', { name: 'Settings' }).click();
  }
}
await page.getByRole('button', { name: 'Lime Track' }).click();
await page.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Dark' }).click();

// deep link + refresh works (incl. under a base path)
await page.goto(new URL('progress', base.endsWith('/') ? base : base + '/').href);
await page.waitForSelector('.badges');
assert(true, 'deep link to Progress loads');

// reduced motion: no running animations
const rm = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const p2 = await rm.newPage();
await p2.goto(base);
const dur = await p2.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dur').trim());
assert(dur === '0ms', 'reduced motion sets --dur to 0ms');
const anim = await p2.evaluate(() => getComputedStyle(document.querySelector('.screen') || document.body).animationDuration);
assert(anim === '0s', 'reduced motion disables screen animation');

assert(errors.length === 0, 'no page errors ' + errors.join('; '));
await browser.close();
console.log('ALL PASSED');

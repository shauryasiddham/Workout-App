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
// first launch opens the coach setup; this flow builds its own routine instead
await page.getByRole('heading', { name: 'What equipment do you have?' }).waitFor();
assert(true, 'first launch opens "Let’s set you up"');
for (const b of ['Next', 'Next', 'Next', 'See my plan']) await page.getByRole('button', { name: b, exact: true }).click();
await page.getByRole('button', { name: 'I’ll build my own' }).click();
await page.getByLabel('Routine name').fill('Full Body A');
// picker: filter to no equipment, add 3 in a row without the panel closing
await page.getByRole('button', { name: 'Add exercises' }).click();
const sheet = page.getByRole('dialog');
await sheet.getByRole('group', { name: 'Equipment' }).getByRole('button', { name: 'No equipment' }).click();
for (const ex of ['Push-up', 'Bodyweight Squat', 'Plank (seconds)']) await sheet.getByRole('button', { name: `Add ${ex}`, exact: true }).click();
assert(await sheet.getByText('3 added').isVisible(), 'added 3 no-equipment exercises in a row');
await page.screenshot({ path: `${shots}/picker.png` });
await sheet.getByRole('group', { name: 'Equipment' }).getByRole('button', { name: 'Any equipment' }).click();
await sheet.getByLabel('Search exercises').fill('goblet');
await sheet.getByRole('button', { name: 'Add Goblet Squat', exact: true }).click();
// custom exercise draft survives Escape
await sheet.getByLabel('Search exercises').fill('');
await sheet.getByRole('button', { name: 'Create my own exercise' }).click();
await page.getByLabel('Name', { exact: true }).fill('Sled Push');
await page.keyboard.press('Escape');
assert(await page.getByRole('dialog').count() === 0, 'Escape closes the panel');
await page.getByRole('button', { name: 'Add exercises' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Create my own exercise' }).click();
assert((await page.getByLabel('Name', { exact: true }).inputValue()) === 'Sled Push', 'custom exercise text kept after Escape');
await page.keyboard.press('Escape');
// reorder goblet squat to the top
for (let k = 0; k < 3; k++) await page.getByRole('button', { name: 'Move Goblet Squat up' }).click();
// typing weights: select-all on focus + decimal comma
await page.getByRole('button', { name: 'Edit Goblet Squat' }).click();
await page.getByLabel('Weight (kg)').click();
await page.keyboard.type('12,5');
await page.keyboard.press('Escape');
assert(await page.getByText('3 × 10 @ 12.5 kg').isVisible(), 'typed "12,5" became 12.5 kg (no leading 0)');
await page.getByRole('button', { name: 'Edit Goblet Squat' }).click();
await page.getByLabel('Weight (kg)').fill('16');
await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
// leave with Back: everything is already saved
await page.getByRole('button', { name: 'Back' }).click();
await page.waitForTimeout(400);
await page.reload();
assert(await page.getByText('Full Body A').isVisible(), 'routine kept after Back + reload (autosave)');
await page.screenshot({ path: `${shots}/today.png` });
assert(await page.getByRole('button', { name: 'Start Workout' }).isVisible(), 'Today shows Start Workout');

// settings: no rest timer so the flow is quick
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
await page.getByRole('link', { name: 'Today' }).click();

await page.getByRole('button', { name: 'Start Workout' }).click();
assert(await page.getByText('Exercise 1 of 4').isVisible(), 'one exercise at a time');
assert(await page.getByText('Form tips').isVisible(), 'form tips shown');
await page.getByRole('button', { name: /Log set 1 — 10 × 16 kg/ }).click(); // one tap
await page.screenshot({ path: `${shots}/workout.png` });
await page.getByRole('button', { name: 'Undo' }).click();
assert(await page.getByRole('button', { name: /Log set 1/ }).isVisible(), 'undo removed the set');

for (let e = 0; e < 4; e++) {
  for (let k = 1; k <= 3; k++) await page.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  if (e < 3) await page.getByRole('button', { name: /Next exercise/ }).click();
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
// type a weight with the keypad during a workout
await page.getByRole('group', { name: 'Weight' }).getByRole('textbox').fill('17,5');
await page.getByRole('button', { name: /Log set 2 — 11 × 17.5 kg/ }).waitFor({ timeout: 2000 });
assert(true, 'typed weight during workout');
await page.getByRole('group', { name: 'Weight' }).getByRole('textbox').fill('16');
await page.screenshot({ path: `${shots}/workout-adjust.png` });
// tap a logged set to fix it
await page.getByRole('button', { name: /Set 1: .* Tap to change/ }).click();
assert(await page.getByRole('dialog', { name: 'Set 1' }).isVisible(), 'logged set can be edited');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Save & exit' }).click();
await page.getByRole('button', { name: 'Resume Workout' }).waitFor({ timeout: 3000 });
assert(true, 'resume available');

// finish the second workout so the strength chart has 2 points
await page.getByRole('button', { name: 'Resume Workout' }).click();
for (let guard = 0; guard < 30; guard++) {
  const fin = page.getByRole('button', { name: /Finish workout/ });
  if (await fin.isVisible()) { await fin.click(); break; }
  const next = page.getByRole('button', { name: /Next exercise/ });
  if (await next.isVisible()) { await next.click(); continue; }
  await page.getByRole('button', { name: /^Log set/ }).click();
}
await page.getByRole('button', { name: 'Done' }).click();
await page.getByRole('link', { name: 'Progress' }).click();
await page.waitForSelector('.badges');
assert(await page.locator('.chart svg').count() >= 3, 'weekly, calendar and volume charts render');
await page.getByRole('button', { name: 'Goblet Squat strength chart' }).click();
await page.locator('.chart .line').waitFor();
assert(await page.locator('.chart .dot').count() === 2, 'strength chart shows both workouts');
await page.locator('.chart svg').click({ position: { x: 300, y: 60 } });
assert(await page.locator('.chart .tip').isVisible(), 'tap shows a value');
await page.screenshot({ path: `${shots}/exercise-chart.png` });
await page.getByRole('button', { name: 'Progress' }).click();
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

// ---------- Calisthenics coach ----------
const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p3 = await c3.newPage();
p3.on('pageerror', (e) => errors.push(e.message));
await p3.clock.install();
await p3.goto(base);
await p3.getByRole('heading', { name: 'What equipment do you have?' }).waitFor();
await p3.getByRole('button', { name: /^Two chairs/ }).click();
await p3.getByRole('button', { name: /^Lat pulldown/ }).click();
assert((await p3.getByRole('button', { name: /^Lat pulldown/ }).getAttribute('aria-pressed')) === 'true', 'equipment can be picked');
await p3.screenshot({ path: `${shots}/coach-gear.png` });
await p3.getByRole('button', { name: 'Next', exact: true }).click();
assert((await p3.getByRole('group', { name: 'Your goals' }).locator('[aria-pressed="true"]').count()) === 4, 'all four goals on by default');
await p3.getByRole('button', { name: 'Next', exact: true }).click();
await p3.getByRole('radiogroup', { name: /push-ups/ }).getByRole('radio', { name: '6–15' }).click();
await p3.getByRole('radiogroup', { name: /plank/ }).getByRole('radio', { name: '20–60 s' }).click();
await p3.waitForTimeout(300);
await p3.reload();
await p3.getByRole('heading', { name: 'Quick level check' }).waitFor();
assert((await p3.getByRole('radio', { name: '6–15' }).getAttribute('aria-checked')) === 'true', 'setup answers survive a reload');
await p3.screenshot({ path: `${shots}/coach-level.png`, fullPage: true });
await p3.getByRole('button', { name: 'Next', exact: true }).click();
assert(await p3.getByLabel('Your bodyweight (optional)').isVisible(), 'optional bodyweight offered for the pulldown target');
await p3.getByRole('button', { name: 'See my plan' }).click();
const names = await p3.locator('.plan-list strong').allTextContents();
assert(names.includes('Lat Pulldown'), 'plan uses the lat pulldown');
assert(!names.some((n) => /^(Pull-up|Chin-up|Negative Pull-up|Dead Hang|Scapular Pull-up)/.test(n)), 'plan has no bar exercises without a bar: ' + names.join(', '));
assert(names.includes('Push-up') && names.includes('Hollow Hold'), 'level check placed push-up and hollow hold');
await p3.screenshot({ path: `${shots}/coach-plan.png`, fullPage: true });
await p3.getByRole('button', { name: 'Start my plan' }).click();
await p3.getByText('Session A').first().waitFor();
assert(await p3.getByRole('group', { name: /^Level 1,/ }).isVisible(), 'XP bar on Today');
await p3.screenshot({ path: `${shots}/coach-today.png` });
await p3.getByRole('link', { name: 'Settings' }).click();
await p3.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
await p3.getByRole('link', { name: 'Today' }).click();
await p3.getByRole('button', { name: 'Start Workout' }).click();
await p3.getByRole('heading', { name: 'Quick warm-up' }).waitFor();
await p3.screenshot({ path: `${shots}/coach-warmup.png` });
await p3.getByRole('button', { name: /Warmed up/ }).click();
assert(await p3.locator('.why').first().isVisible(), '"why this" line shown');
let timed = 0;
for (let guard = 0; guard < 40; guard++) {
  const fin = p3.getByRole('button', { name: /Finish workout/ });
  if (await fin.isVisible()) { await fin.click(); break; }
  const next = p3.getByRole('button', { name: /Next exercise/ });
  if (await next.isVisible()) { await next.click(); continue; }
  const timer = p3.getByRole('button', { name: /^Start \d+ s timer/ });
  if (await timer.isVisible()) {
    const before = await p3.locator('.set-chip.done').count();
    await timer.click();
    if (!timed) await p3.screenshot({ path: `${shots}/coach-timer.png` });
    await p3.clock.runFor(21_000);
    await p3.waitForFunction((n) => document.querySelectorAll('.set-chip.done').length > n, before);
    timed++;
    continue;
  }
  await p3.getByRole('button', { name: /^Log set/ }).click();
}
assert(timed === 3, 'hold timer logged 3 sets by itself');
await p3.getByRole('heading', { name: 'Level up!' }).waitFor();
assert((await p3.locator('.level-up').count()) >= 2, 'level-ups celebrated: ' + (await p3.locator('.level-up').allTextContents()).join(' | '));
await p3.screenshot({ path: `${shots}/coach-levelup.png`, fullPage: true });
await p3.getByRole('button', { name: 'Done' }).click();
await p3.getByText('Diamond Push-up').first().waitFor();
assert(true, 'plan updated after level-up (Diamond Push-up next)');
await p3.getByRole('link', { name: 'Progress' }).click();
await p3.getByRole('region', { name: 'Skills' }).waitFor();
await p3.screenshot({ path: `${shots}/coach-progress.png`, fullPage: true });
await p3.getByRole('button', { name: /^First pull-up:/ }).click();
await p3.locator('.skill-path').waitFor();
assert((await p3.locator('.node.done').count()) >= 1 && (await p3.locator('.node.current').count()) === 1, 'skill path shows done and current levels');
assert(await p3.getByText('Needs: Pull-up bar or Gymnastic rings').first().isVisible(), 'bar levels say what they need');
await p3.screenshot({ path: `${shots}/coach-skill.png`, fullPage: true });
// picker filter
await p3.goto(new URL('settings', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('button', { name: /Session A/ }).click();
await p3.getByRole('button', { name: 'Add exercises' }).click();
const dlg = p3.getByRole('dialog');
await dlg.getByLabel('Search exercises').fill('pull-up');
assert((await dlg.getByRole('button', { name: 'Add Pull-up', exact: true }).count()) === 0, 'picker hides exercises you can’t do');
await dlg.getByText('Only exercises I can do').click();
assert(await dlg.getByRole('button', { name: 'Add Pull-up', exact: true }).isVisible(), 'switch off shows them');
assert(await dlg.getByText(/Needs: Pull-up bar/).first().isVisible(), 'with what they need');
await p3.screenshot({ path: `${shots}/coach-picker.png` });
await p3.keyboard.press('Escape');
// light mode screenshots
await p3.goto(new URL('settings', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' }).click();
await p3.screenshot({ path: `${shots}/coach-settings-light.png`, fullPage: true });
await p3.goto(new URL('progress/skill/push', base.endsWith('/') ? base : base + '/').href);
await p3.locator('.skill-path').waitFor();
await p3.screenshot({ path: `${shots}/coach-skill-light.png`, fullPage: true });
await p3.goto(new URL('coach?edit=1&step=4', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('button', { name: 'Update my plan' }).waitFor();
assert(true, 'plan can be edited from Settings');

assert(errors.length === 0, 'no page errors ' + errors.join('; '));
await browser.close();
console.log('ALL PASSED');

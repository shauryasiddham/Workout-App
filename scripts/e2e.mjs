// End-to-end check at phone size. Usage: node scripts/e2e.mjs [baseUrl] [shotsDir] [part]
// Parts are independent and can run side by side: main, coach, daily, stats, review, train, food, v17, helper, v19, claude, speed. Default: all.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:4173';
const shots = process.argv[3] || 'shots';
const part = process.argv[4] || 'all';
const runs = (name) => part === 'all' || part === name;
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };
// screens and panels take a moment to arrive
const seen = (l) => l.waitFor({ timeout: 4000 }).then(() => true, () => false);

const browser = await chromium.launch();
const errors = [];
if (runs('main')) {
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(base);
// first launch: the dashboard's "Get set up" list
await page.getByRole('region', { name: 'Get set up' }).waitFor();
assert(!(await page.getByRole('region', { name: 'Start fresh' }).count()), 'no fresh-start prompt on a new install');
await page.getByRole('button', { name: /^Create your workout/ }).click();
await page.getByLabel('Routine name').fill('Full Body A');
// picker: filter to no equipment, add 3 in a row without the panel closing
await page.getByRole('button', { name: 'Add exercises' }).click();
const sheet = page.getByRole('dialog');
await sheet.getByRole('group', { name: 'Equipment' }).getByRole('button', { name: 'No equipment' }).click();
for (const ex of ['Push-up', 'Bodyweight Squat', 'Plank (seconds)']) await sheet.getByRole('button', { name: `Add ${ex}`, exact: true }).click();
assert(await seen(sheet.getByText('3 added')), 'added 3 no-equipment exercises in a row');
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
assert(await seen(page.getByText('3 × 10 @ 12.5 kg')), 'typed "12,5" became 12.5 kg (no leading 0)');
await page.getByRole('button', { name: 'Edit Goblet Squat' }).click();
await page.getByLabel('Weight (kg)').fill('16');
await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
// leave with Back: everything is already saved
await page.getByRole('button', { name: 'Back' }).click();
await page.waitForTimeout(400);
await page.reload();
assert(await seen(page.getByText('Full Body A')), 'routine kept after Back + reload (autosave)');
await page.screenshot({ path: `${shots}/today.png` });
assert(await seen(page.getByRole('button', { name: 'Start Workout' })), 'Today shows Start Workout');

// settings: no rest timer so the flow is quick
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('button', { name: /^Training/ }).click();
await page.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
await page.getByRole('link', { name: 'Today' }).click();

await page.getByRole('button', { name: 'Start Workout' }).click();

await page.locator('main.screen.full').waitFor();
await page.getByText('Exercise 1 of 4').waitFor();
assert(await seen(page.getByText('Exercise 1 of 4')), 'one exercise at a time');
assert(await seen(page.getByText('Form tips')), 'form tips shown');
await page.getByRole('button', { name: /Log set 1 — 10 × 16 kg/ }).click(); // one tap
await page.screenshot({ path: `${shots}/workout.png` });
await page.getByRole('button', { name: 'Undo' }).click();
assert(await seen(page.getByRole('button', { name: /Log set 1/ })), 'undo removed the set');

for (let e = 0; e < 4; e++) {
  for (let k = 1; k <= 3; k++) await page.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  if (e < 3) await page.getByRole('button', { name: /Next exercise/ }).click();
}
await page.getByRole('button', { name: /Finish workout/ }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${shots}/finish.png` });
assert(await seen(page.locator('.celebrate')), 'celebration shown');
await page.getByRole('button', { name: 'Done' }).click();

// autosave survives reload
await page.waitForTimeout(500);
await page.reload();
assert(await seen(page.getByText('1 of 3', { exact: false }).first()), 'progress persisted after reload');

// second workout beats reps with good form -> PB
assert(await seen(page.getByText('Workout done today')), 'Today shows the workout as done');
await page.getByRole('button', { name: 'Choose workout' }).click();
await page.getByRole('dialog').getByRole('button', { name: /^Full Body A/ }).click();
await page.getByRole('button', { name: 'Start Workout' }).click();
await page.getByRole('button', { name: 'Change reps or weight' }).click();
await page.getByRole('button', { name: 'More reps' }).click();
await page.getByRole('button', { name: /Log set 1 — 11 × 16 kg/ }).click();
await page.getByText(/New best: 11 reps/).waitFor({ timeout: 3000 });
await page.screenshot({ path: `${shots}/pb.png` });
assert(true, 'PB celebration');
// type a weight with the keypad during a workout
await page.getByRole('group', { name: 'Weight' }).getByRole('textbox').fill('17,5');
await page.getByRole('button', { name: /Log set 2 — 10 × 17.5 kg/ }).waitFor({ timeout: 2000 });
assert(true, 'typed weight during workout');
await page.getByRole('group', { name: 'Weight' }).getByRole('textbox').fill('16');
await page.screenshot({ path: `${shots}/workout-adjust.png` });
// tap a logged set to fix it
await page.getByRole('button', { name: /Set 1: .* Tap to change/ }).click();
assert(await seen(page.getByRole('dialog', { name: 'Set 1' })), 'logged set can be edited');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Save & exit' }).click();
await page.getByRole('button', { name: 'Resume Workout' }).waitFor({ timeout: 3000 });
assert(true, 'resume available');

// finish the second workout so the strength chart has 2 points
await page.getByRole('button', { name: 'Resume Workout' }).click();
await page.locator('main.screen.full').waitFor();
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
assert(await seen(page.locator('.chart .tip')), 'tap shows a value');
await page.screenshot({ path: `${shots}/exercise-chart.png` });
await page.getByRole('button', { name: 'Back', exact: true }).click();
await page.waitForSelector('.badges');
assert(await seen(page.getByText('First Step')), 'badges render');
await page.screenshot({ path: `${shots}/progress.png`, fullPage: true });

// themes
await page.getByRole('link', { name: 'Settings' }).click();
await page.getByRole('button', { name: /^Look/ }).click();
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
    await page.getByRole('button', { name: /^Look/ }).click();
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

}

// ---------- Calisthenics coach ----------
if (runs('coach')) {
const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p3 = await c3.newPage();
p3.on('pageerror', (e) => errors.push(e.message));
await p3.clock.install();
await p3.goto(new URL('coach', base.endsWith('/') ? base : base + '/').href);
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
assert(await seen(p3.getByLabel('Your bodyweight (optional)')), 'optional bodyweight offered for the pulldown target');
await p3.getByRole('button', { name: 'See my plan' }).click();
const names = await p3.locator('.plan-list strong').allTextContents();
assert(names.includes('Lat Pulldown'), 'plan uses the lat pulldown');
assert(!names.some((n) => /^(Pull-up|Chin-up|Negative Pull-up|Dead Hang|Scapular Pull-up)/.test(n)), 'plan has no bar exercises without a bar: ' + names.join(', '));
assert(names.includes('Push-up') && names.includes('Hollow Hold'), 'level check placed push-up and hollow hold');
await p3.screenshot({ path: `${shots}/coach-plan.png`, fullPage: true });
await p3.getByRole('button', { name: 'Start my plan' }).click();
await p3.getByText('Session A').first().waitFor();
assert(await seen(p3.getByRole('group', { name: /^Level 1,/ })), 'XP bar on Today');
await p3.screenshot({ path: `${shots}/coach-today.png` });
await p3.getByRole('link', { name: 'Settings' }).click();
await p3.getByRole('button', { name: /^Training/ }).click();
await p3.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
await p3.getByRole('link', { name: 'Today' }).click();
await p3.getByRole('button', { name: 'Start Workout' }).click();
await p3.locator('main.screen.full').waitFor();
await p3.getByRole('heading', { name: 'Quick warm-up' }).waitFor();
await p3.screenshot({ path: `${shots}/coach-warmup.png` });
await p3.getByRole('button', { name: /Warmed up/ }).click();
assert(await seen(p3.locator('.why').first()), '"why this" line shown');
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
await p3.getByRole('button', { name: 'Choose workout' }).click();
await p3.getByRole('dialog').getByRole('button', { name: /^Session A/ }).waitFor();
assert(true, 'coach sessions offered after the day’s workout');
await p3.keyboard.press('Escape');
await p3.waitForTimeout(500);
await p3.getByRole('link', { name: 'Progress' }).click();
await p3.getByRole('region', { name: 'Skills' }).waitFor();
await p3.screenshot({ path: `${shots}/coach-progress.png`, fullPage: true });
await p3.getByRole('button', { name: /^First pull-up:/ }).click();
await p3.locator('.skill-path').waitFor();
assert((await p3.locator('.node.done').count()) >= 1 && (await p3.locator('.node.current').count()) === 1, 'skill path shows done and current levels');
assert(await seen(p3.getByText('Needs: Pull-up bar or Gymnastic rings').first()), 'bar levels say what they need');
await p3.screenshot({ path: `${shots}/coach-skill.png`, fullPage: true });
// picker filter
await p3.goto(new URL('settings/routines', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('button', { name: /Session A/ }).click();
await p3.getByText('Diamond Push-up').first().waitFor();
assert(true, 'plan updated after level-up (Diamond Push-up next)');
await p3.getByRole('button', { name: 'Add exercises' }).click();
const dlg = p3.getByRole('dialog');
await dlg.getByLabel('Search exercises').fill('pull-up');
assert((await dlg.getByRole('button', { name: 'Add Pull-up', exact: true }).count()) === 0, 'picker hides exercises you can’t do');
await dlg.getByText('Only exercises I can do').click();
assert(await seen(dlg.getByRole('button', { name: 'Add Pull-up', exact: true })), 'switch off shows them');
assert(await seen(dlg.getByText(/Needs: Pull-up bar/).first()), 'with what they need');
await p3.screenshot({ path: `${shots}/coach-picker.png` });
await p3.keyboard.press('Escape');
// light mode screenshots
await p3.goto(new URL('settings/look', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' }).click();
await p3.screenshot({ path: `${shots}/coach-settings-light.png`, fullPage: true });
await p3.goto(new URL('progress/skill/push', base.endsWith('/') ? base : base + '/').href);
await p3.locator('.skill-path').waitFor();
await p3.screenshot({ path: `${shots}/coach-skill-light.png`, fullPage: true });
await p3.goto(new URL('coach?edit=1&step=4', base.endsWith('/') ? base : base + '/').href);
await p3.getByRole('button', { name: 'Update my plan' }).waitFor();
assert(true, 'plan can be edited from Settings');

}

// ---------- v1.3: daily dashboard ----------
if (runs('daily')) {
  const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p4 = await c4.newPage();
  p4.on('pageerror', (e) => errors.push(e.message));
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  await p4.clock.install({ time: new Date(2026, 11, 15, 8, 0) }); // a Tuesday morning
  await p4.goto(base);
  await p4.getByRole('region', { name: 'Get set up' }).waitFor();
  // pretend this phone has v1.2 data, then reopen: one-time fresh-start prompt
  await p4.evaluate(
    () =>
      new Promise((res, rej) => {
        const r = indexedDB.open('keyval-store');
        r.onsuccess = () => {
          const tx = r.result.transaction('keyval', 'readwrite');
          tx.objectStore('keyval').put({ schemaVersion: 3, routines: [{ id: 'old', name: 'Old routine', exercises: [{ id: 'e', exerciseId: 'squat', name: 'Squat', tips: [], sets: 3, reps: 5, weight: 60 }] }], sessions: [], active: null, settings: { theme: 'lime', mode: 'dark', weeklyGoal: 3, restSeconds: 0, units: 'kg' }, nextRoutineIndex: 0 }, 'steady-data');
          tx.oncomplete = res;
          tx.onerror = rej;
        };
      }),
  );
  await p4.reload();
  await p4.getByRole('region', { name: 'Start fresh' }).waitFor();
  await p4.screenshot({ path: `${shots}/v13-fresh.png` });
  await p4.getByRole('button', { name: 'Start fresh' }).click();
  assert(await seen(p4.getByRole('button', { name: 'Undo' })), 'start fresh can be undone');
  assert((await p4.getByRole('region', { name: 'Start fresh' }).count()) === 0, 'prompt gone after starting fresh');
  assert((await p4.getByText('Old routine').count()) === 0, 'old data wiped');
  await p4.waitForTimeout(600);
  await p4.reload();
  await p4.getByRole('region', { name: 'Get set up' }).waitFor();
  assert((await p4.getByRole('region', { name: 'Start fresh' }).count()) === 0, 'prompt never comes back');

  // workout days
  await p4.getByRole('button', { name: /^Pick your workout days/ }).click();
  for (const d of ['Tuesday', 'Thursday', 'Sunday']) await p4.getByRole('group', { name: 'Workout days' }).getByRole('button', { name: d }).click();
  assert(await seen(p4.getByText('Follows your workout days: 3 a week')), 'weekly goal follows the schedule');
  await p4.screenshot({ path: `${shots}/v13-settings.png`, fullPage: true });
  await p4.getByRole('link', { name: 'Today' }).click();

  // morning routine
  await p4.getByRole('button', { name: /^Build your morning routine/ }).click();
  for (const m of ['Arm Swings', 'Leg Swings', 'Hip Circles', 'Wrist Turns', 'Ankle Turns', 'Neck Turns', 'Wall Clock Stretch']) await p4.getByRole('button', { name: `Add ${m}` }).click();
  await p4.getByLabel('Your own move').fill('Toe walk');
  await p4.getByRole('button', { name: 'Add', exact: true }).click();
  assert((await p4.getByRole('list', { name: 'Your moves' }).getByRole('listitem').count()) === 8, 'morning moves added from suggestions and typed');
  await p4.screenshot({ path: `${shots}/v13-morning-list.png`, fullPage: true });
  await p4.getByRole('button', { name: 'Start morning routine' }).click();
  await p4.getByRole('heading', { name: 'Arm Swings' }).waitFor();
  await p4.clock.runFor(10_000);
  await p4.screenshot({ path: `${shots}/v13-morning-guided.png` });
  await p4.getByRole('button', { name: /Skip/ }).click();
  await p4.getByRole('heading', { name: 'Leg Swings' }).waitFor();
  assert(true, 'guided routine moves on');
  await p4.clock.runFor(8 * 61_000);
  await p4.getByRole('heading', { name: 'Morning routine done' }).waitFor();
  assert(true, 'guided routine finishes by itself');
  await p4.getByRole('button', { name: 'Done' }).click();
  assert(await seen(p4.getByRole('button', { name: 'Morning routine: done' })), 'Morning ring filled');

  // steps
  await p4.getByRole('button', { name: /^Steps: 0 of 5000/ }).click();
  await p4.getByLabel('Steps today').fill('5200');
  await p4.screenshot({ path: `${shots}/v13-steps.png` });
  await p4.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  assert(await seen(p4.getByRole('button', { name: /^Steps: 5200 of 5000/ })), 'Steps ring complete');

  // routine with a machine level, rep range and a goal
  await p4.getByRole('button', { name: /^Create your workout/ }).click();
  await p4.getByLabel('Routine name').fill('Tue Thu Sun');
  await p4.getByRole('button', { name: 'Add exercises' }).click();
  await p4.getByRole('dialog').getByLabel('Search exercises').fill('chest press machine');
  await p4.getByRole('dialog').getByRole('button', { name: 'Add Chest Press Machine', exact: true }).click();
  await p4.keyboard.press('Escape');
  await p4.getByRole('button', { name: 'Edit Chest Press Machine' }).click();
  await p4.getByLabel('Reps', { exact: true }).fill('8');
  await p4.getByLabel('Up to').fill('12');
  await p4.getByLabel('Level', { exact: true }).fill('2');
  await p4.screenshot({ path: `${shots}/v13-exercise-sheet.png` });
  await p4.getByRole('button', { name: /Set a goal: 15 clean reps @ Level 2/ }).click();
  await p4.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  assert(await seen(p4.getByText('3 × 8–12 @ Level 2')), 'rep range and machine level shown');
  await p4.getByRole('button', { name: 'Back' }).click();
  await p4.getByRole('heading', { name: 'Tue Thu Sun' }).waitFor();
  assert((await p4.getByRole('region', { name: 'Get set up' }).count()) === 0, 'set-up list disappears when done');
  assert(await seen(p4.getByRole('listitem', { name: /^Tuesday, today, workout day/ })), 'week strip marks today as a workout day');
  await p4.screenshot({ path: `${shots}/v13-today.png`, fullPage: true });

  // goals tab
  await p4.getByRole('link', { name: 'Goals' }).click();
  await p4.getByRole('region', { name: 'Goal: Chest Press Machine' }).waitFor();
  // a goal on another exercise, reached by a quick attempt
  await p4.getByRole('button', { name: 'Add a goal' }).click();
  await p4.getByLabel('Goal exercise').fill('push-up');
  await p4.getByRole('button', { name: 'Choose Push-up', exact: true }).click();
  await p4.getByRole('group', { name: 'Clean reps' }).getByRole('textbox').fill('1');
  await p4.getByRole('button', { name: 'Add goal' }).click();
  await p4.getByRole('region', { name: 'Goal: Push-up' }).getByRole('button', { name: 'Log an attempt' }).click();
  await p4.getByRole('dialog').getByRole('group', { name: 'Reps' }).getByRole('textbox').fill('1');
  await p4.getByRole('button', { name: 'Log attempt' }).click();
  await p4.getByRole('dialog', { name: 'Goal reached!' }).waitFor();
  await p4.screenshot({ path: `${shots}/v13-goal-reached.png` });
  await p4.getByRole('button', { name: 'Not now' }).click();
  assert(await seen(p4.getByText('Goal reached: Push-up')), 'achievement recorded');

  // workout reaching the chest press goal
  await p4.getByRole('link', { name: 'Settings' }).click();
  await p4.getByRole('button', { name: /^Training/ }).click();
  await p4.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
  await p4.getByRole('link', { name: 'Today' }).click();
  await p4.getByRole('button', { name: 'Start Workout' }).click();
  await p4.locator('main.screen.full').waitFor();
  assert(await seen(p4.getByText('8 reps × 3 @ Level 2')), 'workout shows range and level');
  await p4.getByRole('button', { name: 'Change reps or weight' }).click();
  await p4.getByRole('group', { name: 'Reps' }).getByRole('textbox').fill('15');
  for (let k = 1; k <= 3; k++) await p4.getByRole('button', { name: new RegExp(`Log set ${k} — 15 × Level 2`) }).click();
  assert(await seen(p4.getByText(/Ready to go up a level next time/)), 'suggests going up a level');
  await p4.screenshot({ path: `${shots}/v13-workout.png` });
  await p4.getByRole('button', { name: /Finish workout/ }).click();
  await p4.getByRole('heading', { name: 'Goal reached!' }).waitFor();
  await p4.screenshot({ path: `${shots}/v13-finish.png`, fullPage: true });
  await p4.getByRole('button', { name: 'Next goal' }).click();
  await p4.getByRole('button', { name: /^Next: 15 clean reps @ Level 3/ }).click();
  await p4.getByRole('region', { name: 'Goal: Chest Press Machine' }).getByText('15 clean reps @ Level 3').waitFor();
  assert(true, 'next goal set one level up');
  await p4.screenshot({ path: `${shots}/v13-goals.png`, fullPage: true });
  await p4.getByRole('link', { name: 'Today' }).click();
  assert(await seen(p4.getByRole('button', { name: 'Workout: Done' })), 'Workout ring done');
  await p4.screenshot({ path: `${shots}/v13-today-done.png`, fullPage: true });
  await p4.getByRole('link', { name: 'Progress' }).click();
  await p4.getByRole('region', { name: 'Steps per day' }).waitFor();
  assert(true, 'steps chart on Progress');

  // rest day
  await p4.clock.setSystemTime(new Date(2026, 11, 16, 9, 0));
  await p4.goto(base);
  assert(await seen(p4.getByRole('button', { name: 'Workout: Rest day' })), 'Wednesday is a rest day');
  assert(await seen(p4.getByRole('heading', { name: 'Rest day' })), 'rest-day card');
  await p4.screenshot({ path: `${shots}/v13-rest-dark.png`, fullPage: true });
  await p4.goto(url('settings/look'));
  await p4.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' }).click();
  await p4.waitForTimeout(600);
  await p4.goto(base);
  await p4.waitForTimeout(400);
  await p4.screenshot({ path: `${shots}/v13-rest-light.png`, fullPage: true });
  await p4.goto(url('goals'));
  await p4.screenshot({ path: `${shots}/v13-goals-light.png`, fullPage: true });
  await c4.close();
}

// ---------- v1.4: custom rest, body stats, persistence ----------
if (runs('stats')) {
  const c5 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p5 = await c5.newPage();
  p5.on('pageerror', (e) => errors.push(e.message));
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  await p5.clock.install({ time: new Date(2026, 11, 15, 18, 0) });
  await p5.goto(base);
  await p5.getByRole('region', { name: 'Get set up' }).waitFor();

  // default rest below a minute: 15s preset, then +5 with the fine stepper
  await p5.getByRole('link', { name: 'Settings' }).click();
  await p5.getByRole('button', { name: /^Training/ }).click();
  await p5.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: '15s', exact: true }).click();
  await p5.getByRole('group', { name: 'Rest between sets' }).getByRole('button', { name: 'More rest between sets' }).click();
  await p5.waitForTimeout(200);
  assert((await p5.getByRole('group', { name: 'Rest between sets' }).getByRole('textbox').inputValue()) === '20', 'default rest set to 20 s');

  // age + weight (private)
  await p5.goto(url('settings/you'));
  await p5.getByLabel('Age').fill('30');
  await p5.getByRole('button', { name: 'Add weight' }).click();
  await p5.getByRole('dialog').getByRole('group', { name: 'Today' }).getByRole('textbox').fill('80');
  await p5.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  assert(await seen(p5.getByRole('button', { name: '80 kg' })), 'weight saved');
  await p5.screenshot({ path: `${shots}/v14-settings.png`, fullPage: true });

  // routine: push-ups with their own 45 s rest, squats on the default
  await p5.getByRole('link', { name: 'Today' }).click();
  await p5.getByRole('button', { name: /^Create your workout/ }).click();
  await p5.getByLabel('Routine name').fill('Push and squat');
  await p5.getByRole('button', { name: 'Add exercises' }).click();
  await p5.getByRole('dialog').getByLabel('Search exercises').fill('push-up');
  await p5.getByRole('dialog').getByRole('button', { name: 'Add Push-up', exact: true }).click();
  await p5.getByRole('dialog').getByLabel('Search exercises').fill('bodyweight squat');
  await p5.getByRole('dialog').getByRole('button', { name: 'Add Bodyweight Squat', exact: true }).click();
  await p5.keyboard.press('Escape');
  await p5.getByRole('button', { name: 'Edit Push-up' }).click();
  await p5.getByRole('group', { name: 'Rest after each set' }).getByRole('button', { name: '45s', exact: true }).click();
  await p5.screenshot({ path: `${shots}/v14-exercise-rest.png` });
  await p5.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await p5.getByRole('button', { name: 'Back' }).click();
  await p5.getByRole('heading', { name: 'Push and squat' }).waitFor();

  // workout: per-exercise rest, ±15 s, save it
  await p5.getByRole('button', { name: 'Start Workout' }).click();
  await p5.locator('main.screen.full').waitFor();
  await p5.getByRole('button', { name: /Log set 1/ }).click();
  const clock = async () => { await p5.waitForTimeout(80); return p5.locator('.rest-clock').innerText(); };
  assert(/^0:4[345]$/.test(await clock()), 'push-ups rest 45 s (own rest time)');
  await p5.getByRole('button', { name: '15 seconds more' }).click();
  assert(/^(1:00|0:59|0:58)$/.test(await clock()), '+15s adds time');
  await p5.screenshot({ path: `${shots}/v14-rest.png` });
  await p5.getByRole('button', { name: /^Always rest 1m here/ }).click();
  await p5.getByRole('button', { name: 'Skip rest' }).click();
  await p5.getByRole('button', { name: /Log set 2/ }).click();
  assert(/^(1:00|0:59|0:58)$/.test(await clock()), 'saved rest used for the next set');
  await p5.getByRole('button', { name: '15 seconds less' }).click();
  assert(/^0:4[345]$/.test(await clock()), '−15s takes time off');
  await p5.getByRole('button', { name: 'Skip rest' }).click();
  await p5.getByRole('button', { name: /Log set 3/ }).click();
  await p5.getByRole('button', { name: /Next exercise/ }).click();
  await p5.getByRole('button', { name: /Log set 1/ }).click();
  assert(/^0:(20|19|18)$/.test(await clock()), 'squats use the 20 s default');
  await p5.getByRole('button', { name: 'Skip rest' }).click();
  for (const k of [2, 3]) {
    await p5.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
    if (k < 3) await p5.getByRole('button', { name: 'Skip rest' }).click();
  }
  await p5.clock.fastForward('20:00');
  await p5.getByRole('button', { name: /Finish workout/ }).click();
  await p5.getByText(/≈ \d+ kcal/).waitFor();
  assert(true, 'finish shows a calorie estimate');
  await p5.getByRole('button', { name: 'Done' }).click();

  // a second weight the next day, then Progress shows the body section
  await p5.clock.setSystemTime(new Date(2026, 11, 16, 9, 0));
  await p5.goto(url('settings/you'));
  await p5.getByRole('button', { name: '80 kg' }).click();
  await p5.getByRole('dialog').waitFor();
  await p5.getByRole('dialog').getByRole('group', { name: 'Today' }).getByRole('textbox').fill('79');
  await p5.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await p5.waitForTimeout(600);
  await p5.reload();
  await p5.getByLabel('Age').waitFor();
  await p5.screenshot({ path: `${shots}/v14-after-reload.png`, fullPage: true });
  assert(await seen(p5.getByRole('button', { name: '79 kg' })), 'weight persisted after reload');
  assert((await p5.getByLabel('Age').inputValue()) === '30', 'age persisted after reload');
  await p5.getByRole('link', { name: 'Progress' }).click();
  await p5.getByRole('region', { name: 'Heart-rate zones' }).waitFor();
  assert(await seen(p5.getByText('max ≈ 187 bpm')), 'heart-rate zones for age 30');
  assert(await seen(p5.getByRole('region', { name: 'Weight trend' }).getByText(/Down 1 kg since/)), 'neutral weight trend');
  assert(await seen(p5.getByRole('region', { name: 'Estimated calories' }).getByText(/kcal this week/)), 'weekly calories');
  await p5.screenshot({ path: `${shots}/v14-progress-dark.png`, fullPage: true });
  await p5.goto(url('settings/look'));
  await p5.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' }).click();
  await p5.waitForTimeout(600);
  await p5.goto(url('progress'));
  await p5.getByRole('region', { name: 'Heart-rate zones' }).waitFor();
  await p5.waitForTimeout(300);
  await p5.screenshot({ path: `${shots}/v14-progress-light.png`, fullPage: true });
  await p5.goto(base);
  await p5.waitForTimeout(300);
  await p5.screenshot({ path: `${shots}/v14-today-light.png`, fullPage: true });
  await c5.close();
}

// ---------- v1.5.1: a workout left open overnight ----------
if (runs('stats')) {
  const c7 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p7 = await c7.newPage();
  p7.setDefaultTimeout(8000);
  p7.on('pageerror', (e) => errors.push(e.message));
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  await p7.clock.install({ time: new Date(2026, 11, 15, 10, 0) }); // Tuesday
  await p7.goto(url('settings/you'));
  await p7.getByRole('button', { name: 'Add weight' }).click();
  await p7.getByRole('dialog').getByRole('group', { name: 'Today' }).getByRole('textbox').fill('60');
  await p7.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await p7.waitForTimeout(600); // let it save before the full reload
  await p7.goto(url('settings/training'));
  await p7.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
  await p7.getByRole('link', { name: 'Today' }).click();
  await p7.getByRole('button', { name: /^Create your workout/ }).click();
  await p7.getByLabel('Routine name').fill('Long one');
  await p7.getByRole('button', { name: 'Add exercises' }).click();
  await p7.getByRole('dialog').getByRole('button', { name: 'Add Push-up', exact: true }).click();
  await p7.keyboard.press('Escape');
  await p7.getByRole('button', { name: 'Back' }).click();
  const finish = async () => {
    await p7.getByRole('button', { name: /Finish workout/ }).click();
    const text = await p7.getByRole('region', { name: 'Summary' }).innerText();
    return { mins: +text.match(/(\d+)\s*min/)[1], kcal: +text.match(/≈ (\d+) kcal/)[1], about: /≈\s*\d+\s*min/.test(text) };
  };
  // left open for 27 hours between sets
  await p7.getByRole('button', { name: 'Start Workout' }).click();
  await p7.getByRole('button', { name: /Log set 1/ }).click();
  await p7.clock.fastForward('03:00');
  await p7.getByRole('button', { name: /Log set 2/ }).click();
  await p7.clock.fastForward('27:00:00');
  await p7.getByRole('button', { name: /Log set 3/ }).click();
  const a = await finish();
  assert(a.mins >= 4 && a.mins <= 8 && a.about && a.kcal < 50, `27 hours open shows ≈ ${a.mins} min, ${a.kcal} kcal`);
  await p7.waitForTimeout(400);
  await p7.screenshot({ path: `${shots}/v151-overnight.png` });
  await p7.getByRole('button', { name: 'Done' }).click();
  // all sets done one day, only closed the next
  await p7.clock.fastForward('24:00:00');
  await p7.goto(base);
  await p7.getByRole('button', { name: 'Start Workout' }).click();
  for (const k of [1, 2, 3]) await p7.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  await p7.clock.fastForward('20:00:00');
  await finish();
  await p7.getByRole('button', { name: 'Done' }).click();
  assert((await p7.getByRole('button', { name: 'Workout: Done' }).count()) === 0, 'closing it the next day counts for the day you trained');
  await c7.close();
}

// ---------- v1.5: review, ratings, swaps, timers, safer data, looks ----------
if (runs('review')) {
  const c6 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p6 = await c6.newPage();
  p6.setDefaultTimeout(8000);
  p6.on('pageerror', (e) => errors.push(e.message));
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  const T0 = new Date(2026, 11, 15, 18, 0).getTime();
  const DAY = 86_400_000;
  await p6.clock.install({ time: new Date(T0) });
  await p6.goto(base);
  await p6.getByRole('region', { name: 'Get set up' }).waitFor();
  const setRaw = (value) =>
    p6.evaluate(
      (v) =>
        new Promise((res, rej) => {
          const r = indexedDB.open('keyval-store');
          r.onsuccess = () => {
            const tx = r.result.transaction('keyval', 'readwrite');
            tx.objectStore('keyval').put(v, 'steady-data');
            tx.oncomplete = () => { r.result.close(); res(); };
            tx.onerror = rej;
          };
        }),
      value,
    );
  const set = (reps, weight, at) => ({ reps, weight, goodForm: true, at });
  const past = [9, 7, 5, 3, 2].map((d, i) => {
    const at = T0 - d * DAY;
    return { id: `s${i}`, routineId: 'r', routineName: 'Upper mix', startedAt: at - 30 * 60000, finishedAt: at, cursor: 0, exercises: [
      { exerciseId: 'push-up', name: 'Push-up', targetSets: 3, targetReps: 10, targetWeight: 0, kind: 'reps', feel: i > 2 ? 'hard' : undefined, sets: [set(7, 0, at), set(6, 0, at), set(6, 0, at)] },
      { exerciseId: 'chest-press', name: 'Chest Press Machine', targetSets: 3, targetReps: 8, targetRepsMax: 12, targetWeight: 10, kind: 'reps', load: 'level', sets: [set(10, 10, at), set(10, 10, at), set(9, 10, at)] },
    ] };
  });
  // data as v1.4 saved it (format 5)
  await setRaw({
    schemaVersion: 5, active: null, nextRoutineIndex: 0, customExercises: [], onboarded: true, sessions: past,
    routines: [{ id: 'r', name: 'Upper mix', exercises: [
      { id: 'a', exerciseId: 'push-up', name: 'Push-up', tips: ['Keep a straight line'], sets: 3, reps: 10, weight: 0, kind: 'reps' },
      { id: 'b', exerciseId: 'chest-press', name: 'Chest Press Machine', tips: [], sets: 3, reps: 8, repsMax: 12, weight: 10, load: 'level', kind: 'reps' },
      { id: 'c', exerciseId: 'plank', name: 'Plank (seconds)', tips: [], sets: 1, reps: 30, weight: 0, kind: 'time' },
    ] }],
    settings: { theme: 'lime', mode: 'dark', weeklyGoal: 3, restSeconds: 60, units: 'kg' },
  });
  await p6.reload();
  await p6.getByRole('heading', { name: 'Upper mix' }).waitFor();
  assert(await seen(p6.getByRole('region', { name: 'Backup reminder' })), 'backup reminder after 5 workouts');
  await p6.screenshot({ path: `${shots}/v15-today.png`, fullPage: true });
  await p6.getByRole('region', { name: 'Backup reminder' }).getByRole('button', { name: 'Later' }).click();
  assert((await p6.getByRole('region', { name: 'Backup reminder' }).count()) === 0, 'reminder can be snoozed');

  // rest timer: all four buttons
  await p6.getByRole('button', { name: 'Start Workout' }).click();
  await p6.locator('main.screen.full').waitFor();
  await p6.getByRole('button', { name: /Log set 1/ }).click();
  const secs = async () => { const [m, x] = (await p6.locator('.rest-clock').innerText()).split(':'); return +m * 60 + +x; };
  const near = (a, b) => Math.abs(a - b) <= 2;
  assert(near(await secs(), 60), 'rest starts at 60 s');
  for (const [name, want] of [['30 seconds more', 90], ['15 seconds more', 105], ['30 seconds less', 75], ['15 seconds less', 60]]) {
    await p6.getByRole('button', { name }).click();
    await p6.waitForTimeout(60);
    assert(near(await secs(), want), `rest timer: ${name}`);
  }
  await p6.screenshot({ path: `${shots}/v15-rest.png` });
  for (let k = 0; k < 2; k++) await p6.getByRole('button', { name: '30 seconds less' }).click();
  await p6.waitForTimeout(100);
  const floor = await secs();
  assert(floor <= 5 && floor >= 3, `rest never drops below 5 s (${floor})`);
  await p6.getByRole('button', { name: 'Skip rest' }).click();

  // swap mid-exercise because it's too hard; the logged set stays
  await p6.getByRole('button', { name: 'Swap', exact: true }).click();
  await p6.getByRole('dialog').getByRole('button', { name: 'Too hard' }).click();
  await p6.screenshot({ path: `${shots}/v15-swap.png` });
  assert(await seen(p6.getByRole('dialog').getByRole('button', { name: 'Swap to Knee Push-up' }).getByText('Best fit')), 'easier version suggested first');
  await p6.getByRole('dialog').getByRole('button', { name: 'Swap to Knee Push-up' }).click();
  await p6.getByRole('heading', { name: 'Knee Push-up' }).waitFor();
  assert(await seen(p6.getByText('Exercise 2 of 4')), 'swap keeps the set already logged');
  await p6.getByRole('button', { name: 'Undo' }).click();
  await p6.getByText('Exercise 1 of 3').waitFor();
  await p6.waitForTimeout(300);
  assert((await p6.locator('.ex-card').count()) === 1, 'swap can be undone, with one exercise card on screen');
  for (const k of [2, 3]) {
    await p6.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
    if (await p6.getByRole('button', { name: 'Skip rest' }).isVisible()) await p6.getByRole('button', { name: 'Skip rest' }).click();
  }

  // rate it too hard, accept the suggestion, undo it
  const rate = p6.getByRole('region', { name: 'Rate this exercise' });
  await rate.getByRole('button', { name: 'Too hard' }).click();
  await rate.getByRole('button', { name: 'Switch to Knee Push-up' }).click();
  assert(await seen(rate.getByText('In Upper mix for next time')), 'suggestion goes into the routine when you say so');
  await p6.screenshot({ path: `${shots}/v15-rate.png`, fullPage: true });
  await p6.getByRole('button', { name: 'Undo' }).click();
  assert(await seen(rate.getByRole('button', { name: 'Switch to Knee Push-up' })), 'and can be undone');
  await rate.getByRole('button', { name: 'Hurts' }).click();
  assert(await seen(rate.getByText(/see a doctor or physio/)), 'pain: rest it and get it checked');
  await rate.getByRole('button', { name: 'Just right' }).click();
  await p6.getByRole('button', { name: /Next exercise/ }).click();

  // chest press at the top of the range
  await p6.getByRole('button', { name: 'Change reps or weight' }).click();
  for (const k of [1, 2, 3]) {
    await p6.getByRole('button', { name: new RegExp(`Log set ${k}`) }).waitFor();
    await p6.getByRole('group', { name: 'Reps' }).getByRole('textbox').fill('12');
    await p6.getByRole('button', { name: new RegExp(`Log set ${k} — 12`) }).click();
    if (await p6.getByRole('button', { name: 'Skip rest' }).isVisible()) await p6.getByRole('button', { name: 'Skip rest' }).click();
  }
  await p6.getByRole('button', { name: /Next exercise/ }).click();

  // hold timer: +15 while running, logs what was really held
  await p6.getByRole('button', { name: /^Start 30 s timer/ }).click();
  await p6.clock.runFor(5_000);
  await p6.getByRole('button', { name: '15 seconds more' }).click();
  await p6.screenshot({ path: `${shots}/v15-hold.png` });
  await p6.clock.runFor(41_000);
  await p6.getByRole('button', { name: /Set 1: 45/ }).waitFor();
  assert(true, 'hold timer logs the longer time');
  await p6.clock.fastForward('20:00');
  await p6.getByRole('button', { name: /Finish workout/ }).click();

  // the review
  const map = p6.getByRole('region', { name: 'Muscles worked' });
  await map.waitFor();
  assert(await seen(map.getByRole('button', { name: /^Chest 6/ })), 'body map counts 6 chest sets');
  await map.getByRole('button', { name: /^Chest 6/ }).click();
  assert(await seen(map.getByText(/Push-up \(3 sets\), Chest Press Machine \(3 sets\)/)), 'tap a muscle to see its exercises');
  await map.locator('[data-muscle="glutes"]').first().click();
  assert(await seen(map.getByText(/^Glutes:/)), 'drawing can be tapped too');
  assert((await p6.getByRole('region', { name: 'What went well' }).getByRole('listitem').count()) >= 1, 'highlights shown');
  const next = p6.getByRole('region', { name: 'Your next level' });
  await next.getByRole('button', { name: 'Go up to Level 3' }).click();
  assert(await seen(next.getByText('In Upper mix for next time')), 'next level goes into the routine');
  const gaps = p6.getByRole('region', { name: 'What you\'re missing' });
  assert(await seen(gaps.getByText('Quads', { exact: true })), 'untrained muscles listed');
  await gaps.getByRole('button', { name: /^Add / }).first().click();
  assert(await seen(gaps.getByText('Added')), 'missing exercise added in one tap');
  await p6.getByLabel('Note (optional)').fill('Felt strong');
  await p6.waitForTimeout(400);
  await p6.screenshot({ path: `${shots}/v15-review.png`, fullPage: true });
  await map.getByRole('button', { name: '7 days' }).click();
  await map.getByRole('button', { name: /^Chest / }).waitFor();
  await p6.getByRole('button', { name: 'Done' }).click();
  await p6.getByRole('link', { name: 'Progress' }).click();
  await p6.getByRole('region', { name: 'How exercises feel' }).getByText(/Too hard 2×/).waitFor();
  assert(true, 'exercises rated hard more than once are listed');
  await p6.screenshot({ path: `${shots}/v15-progress.png`, fullPage: true });
  await p6.getByRole('button', { name: /^Upper mix/ }).first().click();
  await p6.getByLabel('Note (optional)').waitFor();
  assert((await p6.getByLabel('Note (optional)').inputValue()) === 'Felt strong', 'review reopens from Progress with the note');

  // backup file, then reset, then both ways back
  await p6.goto(url('settings/data'));
  await p6.evaluate(() => { navigator.canShare = undefined; });
  const [dl] = await Promise.all([p6.waitForEvent('download'), p6.getByRole('button', { name: 'Back up now' }).click()]);
  const file = await dl.path();
  await p6.getByText('Before app update').waitFor();
  assert(true, 'a restore point was kept before the data format changed');
  const upload = (name, content) => p6.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });
  await upload('holiday.json', '{"photos":[]}');
  await p6.getByText(/isn’t|not a/).first().waitFor();
  assert((await p6.getByRole('dialog').count()) === 0, 'wrong file refused, nothing replaced');
  await p6.screenshot({ path: `${shots}/v15-data.png`, fullPage: true });
  await p6.getByRole('button', { name: 'Reset all data' }).click();
  await p6.getByRole('dialog').getByRole('button', { name: /Reset|Delete|erase/i }).first().click();
  await p6.waitForTimeout(700);
  await p6.goto(url('settings/data'));
  const { readFileSync } = await import('node:fs');
  await upload('steady-backup.txt', readFileSync(file, 'utf8'));
  await p6.getByRole('dialog').getByText(/\d+ workouts?, \d+ routine/).first().waitFor();
  assert(await seen(p6.getByRole('dialog').getByText('6 workouts, 1 routine')), 'import says what is in the file first');
  await p6.screenshot({ path: `${shots}/v15-import.png` });
  await p6.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
  await p6.getByRole('link', { name: 'Today' }).click();
  await p6.getByRole('button', { name: 'Choose workout' }).click();
  await p6.getByRole('dialog').getByText('Upper mix').waitFor();
  await p6.keyboard.press('Escape');
  assert(true, 'backup file restores everything');
  await p6.goto(url('settings/data'));
  await p6.getByRole('button', { name: /Before: reset|Before: .*(clear|eras|reset)/i }).first().click();
  await p6.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await p6.waitForTimeout(700);
  await p6.goto(base);
  await p6.getByRole('button', { name: 'Choose workout' }).click();
  await p6.getByRole('dialog').getByText('Upper mix').waitFor();
  await p6.keyboard.press('Escape');
  assert(true, 'restore point brings it back too');

  // looks
  for (const [label, key] of [['Midnight', 'midnight'], ['Mono', 'mono'], ['Violet', 'violet'], ['Rose', 'rose'], ['Forest', 'forest']])
    for (const mode of ['Dark', 'Light']) {
      await p6.goto(url('settings/look'));
      await p6.getByRole('button', { name: label, exact: true }).click();
      await p6.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: mode }).click();
      await p6.waitForTimeout(500);
      if (key === 'rose') await p6.screenshot({ path: `${shots}/v15-look-${mode.toLowerCase()}.png`, fullPage: true });
      await p6.goto(url('progress'));
      await p6.getByRole('region', { name: 'Muscles worked' }).waitFor();
      await p6.waitForTimeout(400);
      assert((await p6.evaluate(() => document.documentElement.dataset.theme)) === key, `colour style ${key}/${mode.toLowerCase()}`);
      await p6.getByRole('region', { name: 'Muscles worked' }).screenshot({ path: `${shots}/v15-map-${key}-${mode.toLowerCase()}.png` });
    }
  await p6.goto(url('settings/look'));
  await p6.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Dark' }).click();
  for (const [layout, corners] of [['Focus', 'Soft'], ['Compact', 'Square'], ['Dashboard', 'Rounded']]) {
    await p6.goto(url('settings/look'));
    await p6.getByRole('group', { name: 'Layout' }).getByRole('button', { name: new RegExp(`^${layout}`) }).click();
    await p6.getByRole('group', { name: 'Corners' }).getByRole('button', { name: corners }).click();
    await p6.waitForTimeout(500);
    await p6.goto(base);
    await p6.getByRole('button', { name: 'Choose workout' }).click();
  await p6.getByRole('dialog').getByText('Upper mix').waitFor();
  await p6.keyboard.press('Escape');
    await p6.waitForTimeout(400);
    const a = await p6.evaluate(() => ({ ...document.documentElement.dataset }));
    assert(a.layout === layout.toLowerCase() && a.corners === corners.toLowerCase(), `layout ${layout}, corners ${corners}`);
    await p6.screenshot({ path: `${shots}/v15-layout-${layout.toLowerCase()}.png`, fullPage: true });
    if (layout === 'Focus') {
      await p6.getByText('More: food, your week and goals').click();
      assert(await seen(p6.getByRole('region', { name: 'Your week' })), 'Focus keeps the rest behind More');
    }
  }
  // large text on a small phone: nothing runs off the side
  await p6.goto(url('settings/look'));
  await p6.getByRole('group', { name: 'Text size' }).getByRole('button', { name: 'Large' }).click();
  await p6.waitForTimeout(500);
  await p6.setViewportSize({ width: 360, height: 740 });
  for (const path of ['', 'goals', 'progress', 'progress/workout/s4', 'settings', 'settings/look', 'settings/training', 'settings/data']) {
    await p6.goto(url(path));
    await p6.locator('main.screen h1, main.screen h2').first().waitFor();
    await p6.waitForTimeout(350);
    const over = await p6.evaluate(() => {
      const bad = [...document.querySelectorAll('main .card')].filter((c) => {
        const r = c.getBoundingClientRect().right;
        return [...c.querySelectorAll('*')].some((e) => !e.closest('svg, .chips.scroll') && e.getBoundingClientRect().right > r + 1);
      });
      return document.documentElement.scrollWidth > window.innerWidth || bad.length > 0;
    });
    assert(!over, `large text fits at 360 px: /${path}`);
    await p6.screenshot({ path: `${shots}/v15-large-${path.replace(/\W/g, '-') || 'today'}.png`, fullPage: path !== '' });
  }
  // unreadable storage: nothing is overwritten
  await setRaw('garbage');
  await p6.evaluate(() => new Promise((res) => { const r = indexedDB.open('keyval-store'); r.onsuccess = () => { const tx = r.result.transaction('keyval', 'readwrite'); const s = tx.objectStore('keyval'); s.getAllKeys().onsuccess = (e) => e.target.result.filter((k) => k !== 'steady-data').forEach((k) => s.delete(k)); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
  await p6.reload();
  await p6.getByRole('heading', { name: /couldn’t be read/ }).waitFor();
  await p6.screenshot({ path: `${shots}/v15-load-problem.png` });
  await p6.waitForTimeout(700);
  const kept = await p6.evaluate(() => new Promise((res) => { const r = indexedDB.open('keyval-store'); r.onsuccess = () => { r.result.transaction('keyval').objectStore('keyval').get('steady-data').onsuccess = (e) => { res(e.target.result); r.result.close(); }; }; }));
  assert(kept === 'garbage', 'unreadable data is left alone, not overwritten');
  await upload('steady-backup.txt', readFileSync(file, 'utf8'));
  await p6.getByText('Your data is back').waitFor();
  await p6.waitForTimeout(700);
  await p6.goto(base);
  await p6.getByRole('button', { name: 'Choose workout' }).click();
  await p6.getByRole('dialog').getByText('Upper mix').waitFor();
  await p6.keyboard.press('Escape');
  assert(true, 'a backup file rescues it');
  await c6.close();
}

// ---------- v1.6 ----------
const at = (d, h = 10) => new Date(2026, 11, d, h).getTime(); // December 2026; the 14th is a Monday
const DAYMS = 86_400_000;
const setOf = (reps, weight, t) => ({ reps, weight, goodForm: true, at: t });
const done = (id, t, exs) => ({
  id, routineId: 'push', routineName: 'Push', startedAt: t - 1_800_000, finishedAt: t, cursor: 0, goal: 2,
  exercises: exs.map(([exerciseId, name, reps, weight = 0, p = {}]) => ({ exerciseId, name, targetSets: reps.length, targetReps: 8, targetWeight: weight, kind: 'reps', load: 'kg', ...p, sets: reps.map((r) => setOf(r, weight, t - 600_000)) })),
});
const entry = (exerciseId, name, p = {}) => ({ id: exerciseId, exerciseId, name, tips: [], sets: 3, reps: 8, weight: 0, kind: 'reps', load: 'kg', ...p });
/** Open the app on a phone that already has this (v1.5) data. */
/** Start today's workout; on a rest day, choose the first one. */
async function begin(p) {
  const start = p.getByRole('button', { name: 'Start Workout' });
  await start.or(p.getByRole('button', { name: 'Choose workout' })).first().waitFor();
  if (!(await start.count())) {
    await p.getByRole('button', { name: 'Choose workout' }).click();
    await p.getByRole('dialog').locator('.list-item').first().click();
  }
  await start.click();
}
async function phone(seed, time, opts = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, ...opts });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.install({ time: new Date(time) });
  await p.goto(base);
  await p.locator('main.screen').waitFor();
  await p.waitForTimeout(500);
  const data = { schemaVersion: 6, routines: [], sessions: [], active: null, nextRoutineIndex: 0, drafts: {}, customExercises: [], daily: {}, morning: [], goals: [], attempts: [], levelLog: [], body: { weights: [] }, freshStartOffered: true, lastExportAt: time, ...seed,
    settings: { theme: 'lime', mode: 'dark', weeklyGoal: 2, restSeconds: 0, units: 'kg', workoutDays: [], stepGoal: 5000, levelKg: 5, layout: 'dashboard', corners: 'rounded', textSize: 'normal', ...seed.settings } };
  await p.evaluate((v) => new Promise((res) => { const r = indexedDB.open('keyval-store'); r.onsuccess = () => { const tx = r.result.transaction('keyval', 'readwrite'); tx.objectStore('keyval').put(v, 'steady-data'); tx.oncomplete = () => { r.result.close(); res(); }; }; }), data);
  await p.reload();
  await p.locator('main.dashboard').waitFor();
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  const go = async (path) => { await p.waitForTimeout(500); await p.goto(url(path)); await p.locator('main.screen').locator('h1, input').first().waitFor(); await p.waitForTimeout(300); };
  return { c, p, url, go };
}
async function fits(p, what) {
  const over = await p.evaluate(() => {
    const bad = [...document.querySelectorAll('main .card, .sheet')].filter((c) => { const r = c.getBoundingClientRect().right; return [...c.querySelectorAll('*')].some((e) => !e.closest('svg, .chips.scroll') && e.getBoundingClientRect().right > r + 1); });
    const why = bad.flatMap((c) => [...c.querySelectorAll('*')].filter((e) => !e.closest('svg, .chips.scroll') && e.getBoundingClientRect().right > c.getBoundingClientRect().right + 1).map((e) => `${e.tagName}.${e.className}:${e.textContent.slice(0, 30)}`)).slice(0, 4);
    return document.documentElement.scrollWidth > window.innerWidth ? ['page', ...why] : why.length ? why : null;
  });
  if (over) console.log('off the side:', over);
  assert(!over, `nothing runs off the side: ${what}`);
}

if (runs('train')) {
  const { c, p, go } = await phone(
    { routines: [
      { id: 'push', name: 'Push', exercises: [entry('push-up', 'Push-up'), entry('chest-press', 'Chest Press Machine', { weight: 10, load: 'level', repsMax: 12 })] },
      { id: 'legs', name: 'Legs', exercises: [entry('bw-squat', 'Bodyweight Squat')] },
    ] },
    at(15),
  );
  const card = p.locator('.ex-card');
  const log = async (n, k = 3) => { for (let i = 1; i <= k; i++) await p.getByRole('button', { name: new RegExp(`Log set ${i}`) }).click(); };
  const typeReps = async (n) => { if (!(await p.getByRole('button', { name: 'Hide changes' }).count())) await p.getByRole('button', { name: 'Change reps or weight' }).click(); await p.getByRole('group', { name: 'Reps' }).getByRole('textbox').fill(String(n)); };

  await p.getByRole('button', { name: 'Start Workout' }).click();
  await card.waitFor();
  assert(await seen(card.getByText('8 reps × 3')), 'first time: the target is the plan');
  await log();
  assert(!(await p.getByRole('region', { name: 'How are you today?' }).count()), '"How are you today?" goes away once you start');
  await p.getByRole('button', { name: /Next exercise/ }).click();
  for (let i = 1; i <= 3; i++) { await typeReps(12); await p.getByRole('button', { name: new RegExp(`Log set ${i} — 12`) }).click(); }
  await p.getByRole('button', { name: /Finish workout/ }).click();
  await p.getByRole('region', { name: 'Your next level' }).getByText('target: 9 reps', { exact: false }).first().waitFor();
  assert(true, 'the review says: next time’s target is 9 reps');
  await p.getByRole('button', { name: 'Done' }).click();

  // the next day
  await p.waitForTimeout(500);
  await p.clock.setSystemTime(new Date(at(16)));
  await p.reload();
  const hero = p.getByRole('region', { name: 'Today\'s workout' });
  await hero.waitFor();
  assert(await seen(hero.getByRole('heading', { name: 'Legs' })), 'rested routine is next anyway');
  await p.getByRole('button', { name: 'Choose workout' }).click();
  await p.getByRole('dialog').getByRole('button', { name: /^Push/ }).click();
  await p.getByRole('button', { name: 'Start Workout' }).click();
  await card.waitFor();
  assert(await card.getByText('9 reps × 3').isVisible() && (await card.getByText(/Last time: 8, 8, 8/).isVisible()), 'next day: "Today’s target: 9 reps", with last time beside it');
  assert(await seen(p.getByRole('button', { name: /Log set 1 — 9 reps/ })), 'and the button already says 9');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-target.png` });
  const ready = p.getByRole('region', { name: 'How are you today?' });
  await ready.getByRole('button', { name: 'Tired' }).click();
  await p.getByRole('button', { name: /Log set 1 — 8 reps/ }).waitFor();
  assert(await seen(ready.getByText(/won’t count against you/)), 'tired: a little less today');
  await p.screenshot({ path: `${shots}/v16-tired.png` });
  await ready.getByRole('button', { name: 'Normal' }).click();
  await typeReps(7);
  await p.getByRole('button', { name: /Log set 1 — 7 reps/ }).click();
  await p.getByRole('button', { name: /Log set 2 — 9 reps/ }).waitFor();
  assert(true, 'a set of 7 doesn’t lower the target for the next one');
  await p.getByRole('button', { name: 'Undo' }).click();
  await p.getByRole('button', { name: /Log set 1 — 9 reps/ }).waitFor();
  await log();
  assert(await seen(p.getByText(/Target hit: 9 reps/)), 'says when the target is hit');
  await p.getByRole('button', { name: /Next exercise/ }).click();
  await p.getByRole('button', { name: 'Ready for Level 3 · Use it today' }).waitFor();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-ready.png` });
  await p.getByRole('button', { name: 'Ready for Level 3 · Use it today' }).click();
  assert(await seen(card.getByText('Test set · Level 3')), 'going up today starts with a test set');
  await p.getByRole('button', { name: 'Undo' }).click();
  assert(await seen(card.getByText('12 reps × 3 @ Level 2')), 'and can be undone');
  await p.getByRole('button', { name: 'Ready for Level 3 · Use it today' }).click();
  await log();
  await p.getByRole('button', { name: /Finish workout/ }).click();
  await p.getByRole('region', { name: 'What went well' }).getByText(/Target hit: Push-up/).waitFor();
  assert(true, 'end screen lists the targets you hit');
  await p.getByRole('button', { name: 'Done' }).click();

  // recovery
  await go('progress');
  const map = p.getByRole('region', { name: 'Muscles worked' });
  await map.getByRole('button', { name: 'Recovery' }).click();
  await map.getByRole('button', { name: 'Chest' }).click();
  assert(await seen(map.getByText(/ready in about 2 days/)), 'recovery map: chest was just trained');
  await map.screenshot({ path: `${shots}/v16-recovery.png` });
  // Push is up next again tomorrow, but its muscles aren't rested yet
  await p.waitForTimeout(500);
  await p.evaluate(() => new Promise((res) => { const r = indexedDB.open('keyval-store'); r.onsuccess = () => { const tx = r.result.transaction('keyval', 'readwrite'); const s = tx.objectStore('keyval'); s.get('steady-data').onsuccess = (e) => s.put({ ...e.target.result, nextRoutineIndex: 0 }, 'steady-data'); tx.oncomplete = () => { r.result.close(); res(); }; }; }));
  await p.clock.setSystemTime(new Date(at(17)));
  await p.goto(base);
  await p.getByRole('button', { name: 'Do Legs instead' }).waitFor();
  assert(await seen(p.getByText(/still recovering/)), 'Today offers the more rested routine');
  assert(await seen(p.getByRole('region', { name: 'Today\'s workout' }).getByText('3 × 10')), 'Today lists the targets before you start');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-today.png`, fullPage: true });
  await p.getByRole('button', { name: 'Do Legs instead' }).click();
  await p.getByRole('heading', { name: 'Bodyweight Squat' }).waitFor();
  assert(true, 'one tap switches to it');
  await c.close();

  // stuck for a month, plus 4 months of history
  const bench = (id, t, reps, w) => done(id, t, [['bench-press', 'Bench Press', reps, w, { targetReps: 8, targetRepsMax: 12 }], ['push-up', 'Push-up', reps.map((r) => r + Math.round((t - at(1) + 120 * DAYMS) / (20 * DAYMS))), 0]]);
  const long = await phone(
    { routines: [{ id: 'push', name: 'Push', exercises: [entry('bench-press', 'Bench Press', { weight: 40, repsMax: 12 }), entry('push-up', 'Push-up')] }],
      sessions: [bench('a', at(15) - 110 * DAYMS, [8, 8, 8], 30), bench('b', at(15) - 95 * DAYMS, [9, 9, 9], 30), bench('c', at(15) - 45 * DAYMS, [10, 9, 9], 35), ...[25, 19, 12, 5].map((d, i) => bench(`s${i}`, at(15) - d * DAYMS, [9, 9, 9], 40))] },
    at(15),
  );
  const q = long.p;
  await long.go('progress');
  const stuck = q.getByRole('region', { name: 'Stuck exercises' });
  await stuck.getByText(/Around 9 reps @ 40 kg for 4 workouts/).waitFor();
  assert((await stuck.getByRole('button').count()) === 3, 'stuck exercise found, with three ways out');
  await stuck.screenshot({ path: `${shots}/v16-stuck.png` });
  await stuck.getByRole('button', { name: /^Lighter week/ }).click();
  await stuck.getByText(/Lighter week until/).waitFor();
  assert(true, 'lighter week started');
  await q.getByRole('button', { name: 'Undo' }).click();
  await stuck.getByRole('button', { name: /^Heavier, fewer reps: 6–8 @ 42.5 kg/ }).waitFor();
  assert(true, 'and undone');
  await stuck.getByRole('button', { name: /^Lighter week/ }).click();
  await long.go('');
  assert(await q.getByText(/3 × 10 · 35 kg · lighter|3 × 10 · 37.5 kg · lighter/).isVisible() || (await q.getByText(/· lighter/).isVisible()), 'the lighter target shows on Today');
  await q.waitForTimeout(400);
  await q.clock.setSystemTime(new Date(at(23)));
  await q.reload();
  await q.getByRole('region', { name: 'Today\'s workout' }).getByText(/40 kg/).waitFor();
  assert(!(await q.getByText(/· lighter/).count()), 'after 7 days it’s back to normal by itself');
  await long.go('progress');
  const vs = q.getByRole('region', { name: 'Then vs now' });
  await vs.getByRole('button', { name: '3 months ago' }).click();
  assert(await vs.getByText('9 reps @ 30 kg').isVisible() && (await vs.getByText('9 reps @ 40 kg').isVisible()), 'then vs now compares your best sets');
  await vs.screenshot({ path: `${shots}/v16-then-now.png` });
  await q.waitForTimeout(300);
  await q.screenshot({ path: `${shots}/v16-progress.png`, fullPage: true });
  await long.c.close();
}

// A heavier weight starts with a test set; the other sets follow from it.
if (runs('level')) {
  const press = (weight) => entry('chest-press', 'Chest Press Machine', { weight, load: 'level', reps: 10, repsMax: 12 });
  const at4 = done('l4', at(14), [['chest-press', 'Chest Press Machine', [12, 12, 12], 20, { load: 'level', targetReps: 10, targetRepsMax: 12 }]]);
  const seed = (weight, settings = {}) => ({ routines: [{ id: 'push', name: 'Push', exercises: [press(weight)] }], sessions: [at4], settings });
  const { c, p } = await phone(seed(20), at(16));
  const card = p.locator('.ex-card');
  const reps = p.getByRole('group', { name: 'Reps' });
  await begin(p);
  await p.getByRole('button', { name: 'Ready for Level 5 · Use it today' }).click();
  assert(await seen(card.getByText('Test set · Level 5')) && (await seen(card.getByText('As many clean reps as you can'))), 'Level 5 starts with a test set');
  assert(await seen(card.getByText(/Probably around 5\. Stop when you could do just one more/)), 'with a fair guess, and when to stop');
  await p.getByRole('button', { name: /Log set 1 — 5 × Level 5/ }).waitFor();
  assert(await reps.isVisible(), 'the rep buttons are ready without opening anything');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/v111-test.png` });
  await fits(p, 'the test set');
  await reps.getByRole('button').last().click();
  await reps.getByRole('button').last().click();
  await p.getByRole('button', { name: /Log set 1 — 7 × Level 5/ }).click();
  await p.getByRole('button', { name: /Log set 2 — 6 × Level 5/ }).waitFor();
  assert(await seen(card.getByText('6 reps × 2 @ Level 5')) && (await seen(card.getByText('Based on your first set of 7.'))), '7 reps: the other two sets are 6');
  assert(!(await reps.count()), 'and it’s one tap to log again');
  assert(await seen(card.getByText(/Building up to 10–12/)), 'the range reads as something to build up to');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/v111-after.png` });
  await card.getByRole('button', { name: /^Set 1: 7/ }).click();
  const sheet = p.getByRole('dialog');
  await sheet.getByRole('textbox').first().fill('9');
  await sheet.getByRole('button', { name: /Save/ }).click();
  await p.getByRole('button', { name: /Log set 2 — 7 × Level 5/ }).waitFor();
  assert(true, 'correcting the first set to 9 moves the others to 7');
  await p.getByRole('button', { name: 'Undo' }).click();
  await p.getByRole('button', { name: /Log set 2 — 6 × Level 5/ }).waitFor();
  assert(true, 'and Undo moves them back');
  for (const k of [2, 3]) await p.getByRole('button', { name: new RegExp(`Log set ${k} — 6`) }).click();
  assert(await seen(p.getByText('Test done: 7 × Level 5. Next time builds on today.')), 'says what the test gave');
  await p.getByRole('button', { name: 'Hard', exact: false }).first().click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/v111-done.png` });
  assert(!(await p.getByRole('button', { name: /Use Level 4/ }).count()), 'a hard test set doesn’t send you back down');
  await p.getByRole('button', { name: /Finish workout/ }).click();
  assert(await seen(p.getByRole('region', { name: 'Your next level' }).getByText(/meant to feel hard\. Next time’s target: 6 reps @ Level 5/)), 'the end screen says what’s next');
  await p.getByRole('button', { name: 'Done' }).click();
  await p.waitForTimeout(500);
  await p.clock.setSystemTime(new Date(at(18)));
  await p.reload();
  await begin(p);
  assert(await seen(card.getByText('6 reps × 3 @ Level 5')), 'next workout: a normal target, no test');
  await c.close();

  // already moved up: on Today, in light mode, and on a tired day
  const two = await phone(seed(25, { mode: 'light', textSize: 'large' }), at(16), { viewport: { width: 360, height: 740 } });
  const q = two.p;
  assert(await seen(q.getByText('Test set · Level 5')), 'Today says a test set is coming');
  await q.waitForTimeout(300);
  await q.screenshot({ path: `${shots}/v111-today-light.png`, fullPage: true });
  await begin(q);
  await q.getByText('As many clean reps as you can').waitFor();
  await q.waitForTimeout(400);
  await q.screenshot({ path: `${shots}/v111-test-light.png`, fullPage: true });
  await fits(q, 'the test set in large text on a small phone');
  await q.getByRole('region', { name: 'How are you today?' }).getByRole('button', { name: 'Tired' }).click();
  await q.getByRole('button', { name: /Log set 1 — 4 × Level 5/ }).waitFor();
  assert(!(await q.getByText('As many clean reps as you can').count()), 'tired: no test, just 4 easy reps');
  await two.c.close();

  // the end screen offers the next level and says how it starts
  const three = await phone(seed(20), at(16));
  await begin(three.p);
  for (const k of [1, 2, 3]) await three.p.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  await three.p.getByRole('button', { name: /Finish workout/ }).click();
  const next = three.p.getByRole('region', { name: 'Your next level' });
  assert(await seen(next.getByText(/Ready for Level 5\. Your first set there will show how many reps to do/)), 'end screen explains the next level');
  await three.p.waitForTimeout(400);
  await next.screenshot({ path: `${shots}/v111-next.png` });
  await next.getByRole('button', { name: 'Go up to Level 5' }).click();
  await seen(next.getByText(/for next time/));
  await three.c.close();
}

// Several people on one phone, each with their own Steady.
if (runs('people')) {
  const seed = { routines: [{ id: 'push', name: 'Push', exercises: [entry('push-up', 'Push-up'), entry('chest-press', 'Chest Press Machine', { weight: 20, load: 'level' })] }], sessions: [done('a', at(14), [['push-up', 'Push-up', [8, 8, 8]]])], body: { weights: [{ at: at(14), kg: 71 }] } };
  const { c, p, go, url } = await phone(seed, at(16));
  const sheet = p.getByRole('dialog');
  const person = (n) => p.getByRole('button', { name: `${n} is open. Switch person` });
  const switchTo = async (from, to) => { await person(from).click(); await sheet.getByRole('button', { name: to, exact: true }).click(); await person(to).waitFor(); };
  const stored = (k) => p.evaluate((key) => new Promise((ok) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => { const g = q.result.transaction('keyval').objectStore('keyval').get(key); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; }), k);
  const hero = p.getByRole('region', { name: 'Today\'s workout' });

  // adding, with your own workouts as a start
  await hero.getByRole('heading', { name: 'Push' }).waitFor();
  await p.screenshot({ path: `${shots}/v112-alone.png` });
  await p.getByRole('button', { name: 'Add people' }).click();
  await sheet.getByLabel('Your name').fill('Sam');
  await sheet.getByLabel('Their name').fill('sam');
  assert(await seen(sheet.getByText(/already used/)), 'two people can’t have the same name');
  await sheet.getByLabel('Their name').fill('Amma');
  await sheet.getByRole('button', { name: /^Copy my workouts/ }).click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/v112-add.png` });
  await fits(p, 'adding someone');
  await sheet.getByRole('button', { name: 'Add Amma' }).click();
  await person('Amma').waitFor();
  assert(await seen(hero.getByRole('heading', { name: 'Push' })) && !(await hero.getByText(/Level 4/).count()), 'Amma starts with your workouts, without your weights');
  assert(!(await p.getByRole('button', { name: 'Undo' }).count()), 'nothing of yours to undo');

  // both mid-workout at once
  await p.getByRole('button', { name: 'Start Workout' }).click();
  await p.locator('.ex-card').waitFor();
  assert(await seen(p.getByRole('note', { name: 'For Amma' })), 'the workout says it’s Amma’s');
  await p.getByRole('button', { name: /Log set 1/ }).click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v112-workout.png` });
  await p.getByRole('button', { name: /Save & exit/ }).click();
  await switchTo('Amma', 'Sam');
  await hero.getByText(/Level 4/).waitFor();
  assert(!(await p.getByRole('button', { name: 'Resume Workout' }).count()), 'Sam has no workout running');
  await p.getByRole('button', { name: 'Start Workout' }).click();
  for (const k of [1, 2]) await p.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  await p.getByRole('button', { name: /Save & exit/ }).click();
  await person('Sam').click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/v112-switch.png` });
  await sheet.getByRole('button', { name: 'Amma', exact: true }).click();
  await p.getByRole('button', { name: 'Resume Workout' }).click();
  assert(await seen(p.getByRole('button', { name: /Log set 2/ })), 'Amma carries on at set 2');
  for (const k of [2, 3]) await p.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
  await p.getByRole('button', { name: /Next exercise/ }).click();
  await p.getByRole('button', { name: /Finish early/ }).click();
  await p.getByRole('region', { name: 'Summary' }).waitFor();
  assert(await seen(p.getByRole('note', { name: 'For Amma' })), 'and so does the end screen');
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${shots}/v112-finish.png` });
  await p.getByRole('button', { name: 'Done' }).click();
  await p.waitForTimeout(600);
  await p.reload();
  assert(await seen(person('Amma')), 'opens with whoever used it last');
  const list = await stored('steady-people');
  const amma = list.list.find((x) => x.name === 'Amma').id;
  const a = await stored(`steady-data@${amma}`);
  const s = await stored('steady-data');
  assert(a.sessions.length === 1 && !a.active && !a.body.weights.length, 'Amma’s workout is in Amma’s history only');
  assert(s.sessions.length === 1 && s.active.exercises[0].sets.length === 2, 'Sam’s is still waiting at 2 sets');

  // a page of Amma's can't come back with the Back button once Sam is open
  await p.evaluate((u) => history.pushState({ idx: 50, key: 'x' }, '', u), url('food'));
  await p.reload();
  await p.getByRole('heading', { level: 1 }).first().waitFor();
  await p.goto(url(''));
  await switchTo('Amma', 'Sam');
  await p.goBack();
  await p.waitForTimeout(700);
  await p.goBack().catch(() => {});
  await person('Sam').waitFor();
  assert(await seen(person('Sam')), 'going back never lands on someone else’s page');

  // the phone's steps are Sam's, whoever is open
  await switchTo('Sam', 'Amma');
  const now = await p.evaluate(() => Date.now());
  await p.evaluate((h) => { location.hash = h; }, `#steps=2026-12-16:7654&at=${now}`);
  await p.waitForTimeout(700);
  assert((await stored('steady-data')).daily['2026-12-16']?.steps === 7654 && !(await stored(`steady-data@${amma}`)).daily['2026-12-16']?.steps, 'steps from the phone go to the phone’s owner');

  // changes from Claude find the right person
  const code = async (home) => p.evaluate(async (h) => {
    const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify({ id: 'x' + Math.random().toString(36).slice(2), home: h, actions: [{ do: 'rename_routine', routine: 'Push', to: 'Upper' }] })]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }, home);
  const homeId = await p.evaluate(() => { let h = localStorage.getItem('steady-home'); if (!h) localStorage.setItem('steady-home', (h = 'testhome12')); return h; });
  const link = await code(homeId);
  await p.evaluate((h) => { location.hash = `#claude=${h}`; }, link);
  await p.getByRole('dialog', { name: 'These are for Sam' }).waitFor();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v112-claude.png` });
  await sheet.getByRole('button', { name: /Switch to Sam/ }).click();
  await p.getByRole('dialog', { name: 'Changes for Sam' }).waitFor();
  assert(await person('Sam').isVisible(), 'Claude’s changes for Sam switch to Sam before anything is applied');
  await sheet.getByRole('button', { name: 'Close' }).first().click();

  // the other two ways to start
  await person('Sam').click();
  await sheet.getByRole('button', { name: 'Add someone' }).click();
  await sheet.getByLabel('Their name').fill('Papa');
  await sheet.getByRole('button', { name: /^Set up with the coach/ }).click();
  await sheet.getByRole('button', { name: 'Add Papa' }).click();
  await p.waitForURL(/\/coach$/);
  assert(true, 'Papa goes straight to the coach’s questions');
  await go('settings/people');
  await p.getByRole('button', { name: 'Add someone' }).click();
  await sheet.getByLabel('Their name').fill('Bhai with a long name ok');
  await sheet.getByRole('button', { name: /^Add Bhai/ }).click();
  await person('Bhai with a long name ok').waitFor();
  assert(await seen(p.getByRole('button', { name: /^Create your workout/ })), 'an empty start is really empty');

  // rename, remove, bring back
  await go('settings/people');
  await p.screenshot({ path: `${shots}/v112-people.png`, fullPage: true });
  await fits(p, 'the people page with a long name');
  await p.getByRole('button', { name: 'Change Bhai with a long name ok' }).click();
  await sheet.getByRole('textbox', { name: 'Name' }).fill('Bhai');
  await sheet.getByRole('button', { name: 'Pink' }).click();
  await sheet.getByRole('button', { name: 'Save' }).click();
  await p.getByRole('button', { name: 'Change Bhai', exact: true }).click();
  await sheet.getByRole('button', { name: 'Remove Bhai' }).click();
  await sheet.getByRole('button', { name: 'Remove Bhai' }).click();
  const gone = p.getByRole('region', { name: 'Recently removed' });
  await gone.getByText('Bhai', { exact: true }).waitFor();
  assert((await p.evaluate(() => location.pathname)).endsWith('/settings/people'), 'removing whoever is open goes back to you');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v112-removed.png`, fullPage: true });
  await gone.getByRole('button', { name: 'Bring back' }).click();
  await p.getByRole('button', { name: 'Change Bhai', exact: true }).waitFor();
  assert(!(await gone.count()), 'and back again');
  await p.getByRole('button', { name: 'Change Sam' }).click();
  assert(!(await sheet.getByRole('button', { name: /Remove/ }).count()), 'your own profile can’t be removed');
  await sheet.getByRole('button', { name: 'Close' }).click();

  // back up everyone, and put them on a new phone
  await p.evaluate(() => { navigator.canShare = () => false; });
  await go('settings/data');
  await p.evaluate(() => { navigator.canShare = () => false; });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Back up everyone' }).click()]);
  const file = `${shots}/v112-everyone.json`;
  await dl.saveAs(file);
  await p.waitForTimeout(600);
  assert((await stored(`steady-data@${amma}`)).lastExportAt > 0, 'everyone counts as backed up');
  await p.screenshot({ path: `${shots}/v112-data.png`, fullPage: true });

  // two open copies, on different people
  const q = await c.newPage();
  await q.goto(base);
  await q.getByRole('button', { name: /is open. Switch person/ }).click();
  await q.getByRole('dialog').getByRole('button', { name: 'Amma', exact: true }).click();
  await q.getByRole('button', { name: 'Amma is open. Switch person' }).waitFor();
  await p.bringToFront();
  await go('settings/training');
  // p reopened with whoever was opened last, which is now Amma: go back to Sam here
  await p.goto(base);
  await switchTo('Amma', 'Sam');
  await q.evaluate(() => document.querySelector('.ring-btn[aria-label^="Steps"]').click());
  await q.getByRole('dialog').getByRole('button', { name: '+1,000' }).click();
  await q.waitForTimeout(700);
  assert((await stored(`steady-data@${amma}`)).daily['2026-12-16'].steps === 1000 && (await stored('steady-data')).daily['2026-12-16'].steps === 7654, 'two open copies save to their own person');
  await c.close();

  const two = await phone({ settings: { mode: 'light', textSize: 'large' } }, at(16), { viewport: { width: 360, height: 740 } });
  const n = two.p;
  await two.go('settings/data');
  await n.locator('input[type="file"]').setInputFiles(file);
  await n.getByRole('dialog', { name: 'Who do you want to import?' }).waitFor();
  await n.waitForTimeout(400);
  await n.screenshot({ path: `${shots}/v112-import.png` });
  await fits(n, 'choosing who to import, in large text on a small phone');
  await n.getByRole('dialog').getByRole('button', { name: /^Papa/ }).click();
  await n.getByRole('dialog').getByRole('button', { name: 'Import 3 people' }).click();
  await n.getByText('3 people imported').waitFor();
  await n.waitForTimeout(500);
  await n.goto(base);
  await n.getByRole('button', { name: 'Sam is open. Switch person' }).click();
  await n.waitForTimeout(400);
  await n.screenshot({ path: `${shots}/v112-switch-light.png` });
  assert(!(await n.getByRole('dialog').getByRole('button', { name: 'Papa' }).count()), 'only the people you chose');
  await n.getByRole('dialog').getByRole('button', { name: 'Amma', exact: true }).click();
  await n.getByRole('button', { name: 'Amma is open. Switch person' }).waitFor();
  await n.getByRole('link', { name: 'Progress' }).click();
  assert(await seen(n.getByRole('region', { name: 'Recent workouts' }).getByText('Push').first()), 'Amma’s history came along');
  await n.screenshot({ path: `${shots}/v112-progress-light.png` });
  await two.c.close();
}

// The full-body score: advice that keeps its word, and never touches the workout itself.
if (runs('score')) {
  const gear = { profile: { gear: ['dumbbells', 'bench', 'machines', 'cable', 'lat-pulldown'], goals: [], paths: {}, sessionMinutes: 25, coach: false } };
  const { c, p, go } = await phone({ ...gear, routines: [{ id: 'a', name: 'Everything', exercises: [entry('push-up', 'Push-up'), entry('chest-press', 'Chest Press Machine', { load: 'level' }), entry('cable-fly', 'Cable Fly', { load: 'level' }), entry('pec-deck', 'Pec Deck', { load: 'level' })] }] }, at(16));
  const card = p.getByRole('region', { name: 'Full-body score' });
  const num = async () => Number(/\d+/.exec(await card.getByRole('img', { name: /out of 100/ }).getAttribute('aria-label'))[0]);
  const tips = card.locator('.score-tips li');
  const sheet = p.getByRole('dialog');
  const names = () => p.locator('.move-row strong').allTextContents();
  await go('routine/a');
  await card.scrollIntoViewIfNeeded();
  await p.waitForTimeout(700);
  assert(await seen(card.getByText('Tone it down')) && (await num()) < 40, 'four chest exercises: a low score, and tone it down');
  await card.screenshot({ path: `${shots}/v113-chest.png` });
  assert(!(await tips.getByRole('button').count()) && (await names()).length === 4, 'the tips are only advice');

  // do what the first tip says, by hand, until there's nothing left
  let steps = 0;
  for (; steps < 12 && (await tips.count()); steps++) {
    const todo = await tips.first().locator('strong').innerText();
    const to = Number(await tips.first().locator('.score-to').innerText());
    const [, out] = /^(?:Swap|Leave out) (.+?)(?: for .*)?$/.exec(todo) ?? [];
    const [, add] = /(?:^Add| for) (.+), 3 sets$/.exec(todo) ?? [];
    if (out) { await p.getByRole('button', { name: `Edit ${out}`, exact: true }).click(); await sheet.getByRole('button', { name: 'Remove from routine' }).click(); }
    if (add) {
      await p.getByRole('button', { name: 'Add exercises' }).click();
      await sheet.getByRole('searchbox').fill(add);
      await sheet.getByRole('button', { name: `Add ${add}`, exact: true }).click();
      await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/v113-picker.png` });
      assert(await seen(sheet.getByText(`${to}/100`)), `"${todo}" gives the ${to} it promised, live while adding`);
      await sheet.getByRole('button', { name: 'Done' }).click();
    }
    const [, n, off] = /^Take (\d+) sets? off (.+)$/.exec(todo) ?? [];
    if (off) { await p.getByRole('button', { name: `Edit ${off}`, exact: true }).click(); const f = sheet.getByLabel('Sets', { exact: true }); await f.fill(String(Number(await f.inputValue()) - Number(n))); await sheet.getByRole('button', { name: 'Done' }).click(); }
    assert((await num()) === to, `and the card says ${to} too`);
  }
  assert((await num()) >= 95 && await seen(card.getByText('Just right. No need to add more.')), `after ${steps} steps it’s just right`);
  await card.getByText('Which exercises matter most').click();
  await card.getByText('See every muscle').click();
  assert(await seen(card.locator('.score-parts').getByText('Key').first()) && await seen(card.getByText(/rule of thumb/)), 'each exercise says how much it matters');
  await p.waitForTimeout(700);
  await card.screenshot({ path: `${shots}/v113-right.png` });
  await p.waitForTimeout(500);
  await p.reload();
  await card.waitFor();
  assert((await num()) >= 95, 'and it’s saved');
  await c.close();

  // partial days are off until you want them; large text on a small phone
  const two = await phone({ ...gear, settings: { mode: 'light', textSize: 'large' }, routines: [{ id: 'l', name: 'Legs', exercises: [entry('goblet-squat', 'Goblet Squat'), entry('leg-curl', 'Leg Curl')] }, { id: 's', name: 'Stretch', rest: true, exercises: [entry('st-quad', 'Standing Quad Stretch', { kind: 'time', reps: 30, sets: 2 })] }] }, at(16), { viewport: { width: 360, height: 740 } });
  const q = two.p;
  await two.go('routine/l');
  const full = q.getByRole('region', { name: 'Full-body score' });
  await full.waitFor();
  assert(!(await full.getByRole('group', { name: 'This workout is for' }).count()), 'always full body at first');
  await fits(q, 'the score, in large text on a small phone');
  await q.waitForTimeout(700);
  assert(await full.evaluate((s) => { const r = (q) => s.querySelector(q).getBoundingClientRect(); const ring = r('.score-top .ring'), body = s.querySelector('.score-top').lastElementChild, v = r('.score-verdict'); return Math.min(...[...body.querySelectorAll('svg')].map((x) => x.getBoundingClientRect().left)) >= ring.right && v.bottom <= ring.top; }), 'nothing overlaps');
  await full.screenshot({ path: `${shots}/v113-light.png` });
  await two.go('settings/routines');
  await q.getByText('Workouts for part of the body').click();
  await two.go('routine/l');
  await full.getByRole('button', { name: 'Legs' }).click();
  const legs = q.getByRole('region', { name: 'Leg-day score' });
  await legs.waitFor();
  await q.waitForTimeout(700);
  assert(Number(/\d+/.exec(await legs.getByRole('img', { name: /out of 100/ }).getAttribute('aria-label'))[0]) >= 70, 'a leg day is scored as a leg day');
  await fits(q, 'choosing what it’s for');
  await legs.screenshot({ path: `${shots}/v113-legs.png` });
  await two.go('routine/s');
  assert(await seen(q.getByRole('region', { name: 'What this routine covers' }).or(q.getByRole('region', { name: 'Rest days' })).first()) && !(await q.getByText(/out of 100/).count()), 'stretches get no score');
  await two.c.close();
}

if (runs('food')) {
  const { c, p, url, go } = await phone(
    { routines: [{ id: 'push', name: 'Push', exercises: [entry('push-up', 'Push-up')] }], sessions: [done('x', at(8), [['push-up', 'Push-up', [8, 8, 8]]]), done('w', at(15), [['push-up', 'Push-up', [9, 9, 9]]])], daily: { '2026-12-15': { steps: 6200 } }, settings: { workoutDays: [2, 4] } },
    at(16, 13),
  );
  const food = p.getByRole('region', { name: 'Food', exact: true });
  const sheet = p.getByRole('dialog');
  const meal = async (text, amount, where = food) => {
    await where.getByRole('button', { name: 'Add a meal' }).click();
    await sheet.getByLabel('In your own words').fill(text);
    await sheet.getByRole('group', { name: 'How much' }).getByRole('button', { name: amount, exact: true }).click();
    await sheet.getByRole('button', { name: 'Save' }).click();
    await sheet.waitFor({ state: 'detached' });
  };
  await food.getByRole('button', { name: 'Add a meal' }).click();
  await sheet.getByRole('button', { name: 'Lunch' }).waitFor();
  assert((await sheet.getByRole('button', { name: 'Lunch' }).getAttribute('aria-pressed')) === 'true', 'guesses lunch at 1 pm');
  await sheet.getByLabel('In your own words').fill('daal rice');
  const chip = (n) => sheet.getByRole('group', { name: 'What’s in it' }).getByRole('button', { name: n });
  assert((await chip('Protein').getAttribute('aria-pressed')) === 'true' && (await chip('Grains').getAttribute('aria-pressed')) === 'true', 'recognises "daal rice"');
  // closing by accident keeps what you typed
  await p.keyboard.press('Escape');
  await food.getByRole('button', { name: 'Add a meal' }).click();
  assert((await sheet.getByLabel('In your own words').inputValue()) === 'daal rice', 'typed text survives closing');
  assert(await sheet.getByRole('button', { name: 'Pick an amount' }).isDisabled(), 'asks for an amount');
  await sheet.getByRole('button', { name: 'Full plate' }).click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-meal.png` });
  await fits(p, 'meal sheet');
  await sheet.getByRole('button', { name: 'Save' }).click();
  assert(await seen(food.getByRole('button', { name: /^Lunch: daal rice, full plate/ })), 'meal shows on Today');

  // teach it something new
  await food.getByRole('button', { name: 'Add a meal' }).click();
  await sheet.getByLabel('In your own words').fill('nani special');
  assert(await seen(sheet.getByText(/new to me/)), 'says when it doesn’t know a dish');
  await chip('Veg').click();
  await chip('Protein').click();
  await sheet.getByRole('button', { name: 'Bowl', exact: true }).click();
  await sheet.getByRole('button', { name: 'Save' }).click();
  await food.getByRole('button', { name: 'Add a meal' }).click();
  await sheet.getByLabel('In your own words').fill('nani special');
  assert((await chip('Veg').getAttribute('aria-pressed')) === 'true', 'and remembers it next time');
  await sheet.getByLabel('In your own words').fill('');
  await sheet.getByRole('button', { name: /^Log daal rice again/ }).click();
  assert((await food.getByRole('button', { name: /daal rice/ }).count()) === 2, 'one tap logs it again');
  await p.getByRole('button', { name: 'Undo' }).click();
  assert((await food.getByRole('button', { name: /daal rice/ }).count()) === 1, 'with undo');

  // change and delete
  await food.getByRole('button', { name: /nani special/ }).click();
  await sheet.getByRole('button', { name: 'Snack' }).click();
  await sheet.getByRole('button', { name: 'Small bowl' }).click();
  await sheet.getByRole('button', { name: 'Save' }).click();
  assert(await seen(food.getByRole('button', { name: /^Snack: nani special, small bowl/ })), 'meals can be changed');
  await food.getByRole('button', { name: /nani special/ }).click();
  await sheet.getByRole('button', { name: 'Delete meal' }).click();
  assert(!(await food.getByRole('button', { name: /nani special/ }).count()), 'and deleted');
  await p.getByRole('button', { name: 'Undo' }).click();
  assert(await seen(food.getByRole('button', { name: /nani special/ })), 'and brought back');

  // water
  for (let i = 0; i < 3; i++) await food.getByRole('button', { name: 'Add a glass of water' }).click();
  assert(await seen(food.getByText('3 of 8 glasses')), 'three glasses, one tap each');
  await p.getByRole('button', { name: 'Undo' }).click();
  assert(await seen(food.getByText('2 of 8 glasses')), 'a glass can be undone');
  await p.waitForTimeout(500);
  await p.reload();
  await food.getByText('2 of 8 glasses').waitFor();
  assert(await seen(food.getByRole('button', { name: /daal rice/ })), 'food and water survive a reload');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-today-food.png`, fullPage: true });

  // the food page: add for earlier days, look back
  await food.getByRole('button', { name: /look-back/ }).click();
  const week = p.getByRole('region', { name: 'Your week in food' });
  await week.getByText(/Log at least 3 days/).waitFor();
  assert(true, 'waits for 3 days before saying anything');
  await meal('toast and chai', 'Small bowl', p.getByRole('region', { name: 'Yesterday' }));
  await meal('roti sabzi and samosa', 'Full plate', p.getByRole('region', { name: 'Yesterday' }));
  await meal('rice and coke', 'Bowl', p.getByRole('region', { name: 'Monday' }));
  await week.getByText('Based on the 3 days you logged.').waitFor();
  assert((await week.getByText(/One thing to try/).isVisible()), 'look-back after 3 days');
  assert(!/beef|pork|calorie/i.test(await week.innerText()), 'no beef, pork or calories in suggestions');
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-food.png`, fullPage: true });

  // backup and restore carry it
  await go('settings/data');
  await p.evaluate(() => { navigator.canShare = undefined; });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Back up now' }).click()]);
  const { readFileSync } = await import('node:fs');
  const file = readFileSync(await dl.path(), 'utf8');
  await p.getByRole('button', { name: 'Reset all data' }).click();
  await sheet.getByRole('button', { name: /Reset|Delete|erase/i }).first().click();
  await p.waitForTimeout(700);
  await go('food');
  assert(!(await p.getByText('daal rice').count()), 'reset clears food');
  await go('settings/data');
  await p.locator('input[type=file]').setInputFiles({ name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from(file) });
  await sheet.getByText(/5 meals/).first().waitFor();
  await sheet.getByRole('button', { name: 'Import' }).click();
  await go('food');
  assert(await seen(p.getByRole('button', { name: /nani special/ })), 'a backup brings meals back');

  // Sunday
  await go('');
  await p.getByRole('region', { name: 'Weekly report' }).getByText('Look back at last week').waitFor();
  await p.getByRole('button', { name: 'See your week' }).click();
  await p.getByRole('button', { name: 'Done' }).click();
  await p.locator('main.dashboard').waitFor();
  assert(!(await p.getByRole('region', { name: 'Weekly report' }).count()), 'last week’s report waits until opened, then nothing until Sunday');
  await p.waitForTimeout(500);
  await p.clock.setSystemTime(new Date(at(20, 18)));
  await p.goto(url(''));
  await p.getByRole('region', { name: 'Weekly report' }).getByRole('button', { name: 'See your week' }).click();
  await p.getByRole('region', { name: 'Biggest win' }).getByText('New best on Push-up: 9 reps').waitFor();
  assert(await p.getByRole('region', { name: 'Food' }).getByText(/3 days you logged/).isVisible() && (await p.getByText('6,200').isVisible()), 'Sunday report has the win, food and steps');
  const focus = await p.getByRole('region', { name: 'One focus' }).locator('h2').innerText();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${shots}/v16-week.png`, fullPage: true });
  await p.getByRole('button', { name: 'Done' }).click();
  await p.locator('main.dashboard').waitFor();
  assert(!(await p.getByRole('region', { name: 'Weekly report' }).count()), 'the card goes once you’ve opened it');
  await p.waitForTimeout(500);
  await p.clock.setSystemTime(new Date(at(21, 9)));
  await p.reload();
  await p.getByText('This week’s focus:').waitFor();
  assert((await p.locator('.focus-line').innerText()).includes(focus), 'the focus stays on Today the week after');
  await p.getByRole('link', { name: 'Progress' }).click();
  await p.getByRole('region', { name: 'Weekly reports' }).getByRole('button').first().click();
  await p.getByRole('region', { name: 'Biggest win' }).waitFor();
  assert(true, 'older reports open from Progress');

  // water can be turned off
  await go('settings/training');
  await p.getByRole('group', { name: 'Glasses of water (0 = off)' }).getByRole('textbox').fill('0');
  await go('');
  assert(!(await p.getByRole('button', { name: 'Add a glass of water' }).count()), 'water can be switched off');
  await go('settings/training');
  await p.getByRole('group', { name: 'Glasses of water (0 = off)' }).getByRole('textbox').fill('8');

  // light, other layouts, large text on a small phone
  await go('settings/look');
  await p.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' }).click();
  for (const path of ['', 'food', 'week/2026-12-14']) { await go(path); await p.screenshot({ path: `${shots}/v16-light-${path.replace(/\W/g, '-') || 'today'}.png`, fullPage: true }); }
  for (const layout of ['Focus', 'Compact']) {
    await go('settings/look');
    await p.getByRole('group', { name: 'Layout' }).getByRole('button', { name: new RegExp(`^${layout}`) }).click();
    await go('');
    if (layout === 'Focus') await p.getByText('More: food, your week and goals').click();
    assert(await seen(p.getByRole('region', { name: 'Food', exact: true })), `food card in the ${layout} layout`);
    await p.screenshot({ path: `${shots}/v16-${layout.toLowerCase()}.png`, fullPage: true });
  }
  await go('settings/look');
  await p.getByRole('group', { name: 'Layout' }).getByRole('button', { name: /^Dashboard/ }).click();
  await p.getByRole('group', { name: 'Text size' }).getByRole('button', { name: 'Large' }).click();
  await p.setViewportSize({ width: 360, height: 740 });
  for (const path of ['', 'food', 'week/2026-12-14', 'progress']) {
    await go(path);
    if (path === 'progress') { await p.getByRole('region', { name: 'Then vs now' }).waitFor(); await p.getByRole('region', { name: 'Muscles worked' }).getByRole('button', { name: 'Recovery' }).click(); }
    await fits(p, `large text, /${path}`);
    await p.screenshot({ path: `${shots}/v16-large-${path.replace(/\W/g, '-') || 'today'}.png`, fullPage: true });
  }
  await go('');
  await p.getByRole('region', { name: 'Food', exact: true }).getByRole('button', { name: 'Add a meal' }).click();
  await sheet.getByLabel('In your own words').fill('dal rice and salad');
  await p.waitForTimeout(300);
  await fits(p, 'large text, meal sheet');
  await p.screenshot({ path: `${shots}/v16-large-meal.png` });
  await p.keyboard.press('Escape');
  await begin(p);
  await p.waitForTimeout(600);
  if (await p.getByRole('button', { name: /^Push/ }).count()) await p.getByRole('button', { name: /^Push/ }).first().click();
  await p.locator('.ex-card').waitFor();
  await p.waitForTimeout(300);
  await fits(p, 'large text, workout');
  await p.screenshot({ path: `${shots}/v16-large-workout.png`, fullPage: true });
  await c.close();
}

// v1.7: screen stays on, movement, fonts, the body and the new picker
if (runs('v17')) {
  const NOW = new Date(2026, 11, 16, 12).getTime(), DAY = 864e5;
  const done = (id, name, at, n = 3) => ({ id: 's' + at, routineId: 'r', routineName: 'Push', startedAt: at - 18e5, finishedAt: at, cursor: 0, exercises: [{ exerciseId: id, name, targetSets: n, targetReps: 10, targetWeight: 0, kind: 'reps', sets: Array.from({ length: n }, () => ({ reps: 10, weight: 0, goodForm: true, at })) }] });
  const re = (id, name) => ({ id: 'r-' + id, exerciseId: id, name, tips: [], sets: 3, reps: 10, weight: 0, kind: 'reps', load: 'kg' });
  const seed = {
    routines: [{ id: 'r', name: 'Push', exercises: [re('push-up', 'Push-up'), re('bodyweight-squat', 'Bodyweight Squat')] }],
    sessions: [done('push-up', 'Push-up', NOW - 15 * DAY, 4), done('push-up', 'Push-up', NOW - 8 * DAY), done('bodyweight-squat', 'Bodyweight Squat', NOW - DAY)],
  };
  const { c, p, go } = await phone(seed, NOW, { hasTouch: true });
  // a stand-in for the phone's screen lock, so every request can be counted
  await p.addInitScript(() => {
    window.asked = 0; window.held = null;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.asked++; const l = new EventTarget(); l.release = async () => { window.held = null; l.dispatchEvent(new Event('release')); }; window.held = l; return l; } } });
    let vis = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => vis });
    window.look = (v) => { vis = v; if (v === 'hidden') window.held?.release(); document.dispatchEvent(new Event('visibilitychange')); };
  });
  const held = (want) => p.waitForFunction((w) => !!window.held === w, want, { timeout: 5000 });
  await go('');
  await held(true);
  assert(true, 'screen lock asked for when the app opens');
  await p.evaluate(() => window.look('hidden'));
  await p.clock.runFor(1500);
  assert(!(await p.evaluate(() => !!window.held)), 'no lock while the app is in the background');
  await p.evaluate(() => window.look('visible'));
  await held(true);
  assert(true, 'screen lock comes back after switching away');
  await go('settings/app');
  const keep = p.getByRole('group', { name: 'Keep screen on' });
  await keep.getByRole('button', { name: 'Off' }).click();
  await held(false);
  await keep.getByRole('button', { name: 'Training' }).click();
  await p.waitForTimeout(500);
  assert(!(await p.evaluate(() => !!window.held)), 'off, and training-only outside a workout, let the screen sleep');
  await go('');
  await begin(p);
  await p.locator('.ex-card').waitFor();
  await held(true);
  assert(true, 'training-only keeps it on during a workout');
  await p.getByRole('button', { name: /^How to do/ }).click();
  await p.getByRole('dialog').getByRole('heading', { name: 'Watch out for' }).waitFor();
  assert(await p.getByRole('dialog').locator('.steps li').count() === 3, 'workout card shows steps and mistakes');
  // drag down to close
  const drag = async (from, to) => p.evaluate(async ([a, b]) => {
    const el = document.querySelector('.sheet-head'); const x = 180;
    const ev = (t, y) => el.dispatchEvent(new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: y })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: y })] }));
    ev('touchstart', a); for (let i = 1; i <= 10; i++) { ev('touchmove', a + ((b - a) * i) / 10); await new Promise((r) => requestAnimationFrame(r)); } ev('touchend', b);
  }, [from, to]);
  await p.waitForTimeout(500);
  await drag(150, 420);
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  assert(true, 'dragging a panel down closes it');
  await p.getByRole('button', { name: 'Save & exit' }).click();
  await p.locator('main.dashboard').waitFor();

  // fonts
  await go('settings/look');
  for (const [name, fam] of [[/^Sporty/, 'Barlow'], [/^Modern/, 'Manrope'], [/^Friendly/, 'Figtree']]) {
    await p.getByRole('group', { name: 'Font' }).getByRole('button', { name }).click();
    await p.waitForFunction((f) => getComputedStyle(document.body).fontFamily.includes(f) && [...document.fonts].some((x) => x.family.replace(/["']/g, '').startsWith(f) && x.status === 'loaded'), fam, { timeout: 5000 });
  }
  assert(true, 'all three fonts switch and load');

  // tap a muscle, open its page, add an exercise, go back
  await go('progress');
  const map = p.getByRole('region', { name: 'Muscles worked' });
  await map.getByRole('button', { name: '30 days' }).click();
  await map.locator('[data-muscle="chest"]').first().click();
  await map.getByText(/Push-up \(7 sets\)/).waitFor();
  await map.getByRole('button', { name: 'Turn around' }).or(map.getByRole('button', { name: 'Look closer at the front' })).click();
  assert(await map.locator('.body-fig').count() === 1, 'one side can be shown big');
  const link = map.getByRole('button', { name: /^More about chest/ });
  await link.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const y = await p.evaluate(() => scrollY);
  await link.click();
  await p.getByRole('heading', { name: 'Chest', level: 1 }).waitFor();
  assert(await p.evaluate(() => document.documentElement.dataset.nav) !== 'back', 'muscle page opens going forward');
  await p.waitForTimeout(500);
  assert(await p.evaluate(() => scrollY) === 0, 'a new page starts at the top');
  await p.screenshot({ path: `${shots}/v17-muscle.png`, fullPage: true });
  await fits(p, 'muscle page');
  const more = p.getByRole('region', { name: 'More to try' });
  const addBtn = more.getByRole('button', { name: /^Add .* to a routine/ }).first();
  const added = (await addBtn.getAttribute('aria-label')).replace(/^Add (.*) to a routine$/, '$1');
  await addBtn.click();
  await p.waitForTimeout(600);
  await p.getByRole('button', { name: 'Back', exact: true }).click();
  await map.waitFor();
  await p.waitForTimeout(700);
  assert(Math.abs((await p.evaluate(() => scrollY)) - y) < 200 && y > 100, 'Back returns to where you had scrolled');

  // the weeks
  await map.getByRole('button', { name: 'By week' }).click();
  const slider = map.getByRole('slider', { name: 'Week' });
  await slider.fill('9');
  await map.getByText('4', { exact: false }).first().waitFor();
  assert(/^Week of/.test(await slider.getAttribute('aria-valuetext')) && await map.locator('[data-muscle="chest"].s1, [data-muscle="chest"].s2, [data-muscle="chest"].s3').count() > 0, 'the slider recolours the body for that week');
  await slider.fill('11');
  await map.getByRole('button', { name: 'Play 12 weeks' }).click();
  for (let i = 0; i < 14; i++) { await p.clock.runFor(850); await p.waitForTimeout(40); }
  await map.getByRole('button', { name: 'Play 12 weeks' }).waitFor({ timeout: 4000 });
  assert(await slider.inputValue() === '11', 'playing runs through to this week and stops');

  // routine: coverage, the added exercise, and finding one by tapping the body
  await go('routine/r');
  assert(await p.getByRole('button', { name: new RegExp('^Edit ' + added.replace(/[()]/g, '\\$&')) }).count() === 1, 'the exercise from the muscle page is in the routine');
  await p.getByRole('region', { name: 'Full-body score' }).getByText('See every muscle').click();
  await p.getByRole('region', { name: 'Full-body score' }).getByText(/Mostly.*chest/).waitFor();
  await p.getByRole('button', { name: 'Add exercises' }).click();
  const sheet = p.getByRole('dialog').first();
  assert((await sheet.locator('h3.eyebrow').first().textContent()) === 'Recent', 'recent exercises come first');
  await sheet.getByRole('button', { name: 'Find by tapping the body' }).click();
  await sheet.locator('[data-muscle="shins"]').first().click();
  await sheet.getByRole('button', { name: 'Add Tibialis Raise', exact: true }).waitFor();
  assert(!(await sheet.getByRole('button', { name: 'Add Push-up', exact: true }).count()), 'tapping the body narrows the list');
  await sheet.getByRole('button', { name: 'Hide the body' }).click();
  await sheet.getByRole('group', { name: 'Muscle group' }).getByRole('button', { name: 'Stretching' }).click();
  await sheet.getByRole('button', { name: /^About / }).first().click();
  await p.getByRole('dialog').last().getByText('Loosens').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  assert(await p.locator('.sheet-backdrop:not(.leaving) .sheet').count() === 1, 'Back or Escape closes only the top panel');
  await sheet.getByRole('button', { name: /^Add (?!exercises)/ }).first().click();
  await p.keyboard.press('Escape');
  await p.getByText('2 × 30 sec').waitFor();
  assert(true, 'a stretch goes in as 2 × 30 seconds');
  await go('morning');
  await p.getByRole('button', { name: 'Browse all stretches' }).click();
  await p.getByRole('dialog').getByRole('button', { name: /^Add / }).first().click();
  await p.keyboard.press('Escape');
  assert(await seen(p.getByText('1 move').first()), 'stretches can join the morning routine');

  // reduced motion switches page animation off
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await go('');
  await p.getByRole('link', { name: 'Progress' }).click();
  await p.waitForTimeout(60);
  assert(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && (a.effect?.getComputedTiming().activeDuration ?? 0) > 20).length) === 0, 'reduced motion: nothing moves');

  // large text on a small screen
  await go('settings/look');
  await p.getByRole('group', { name: 'Text size' }).getByRole('button', { name: 'Large' }).click();
  await p.setViewportSize({ width: 360, height: 740 });
  for (const path of ['muscle/chest', 'routine/r', 'progress/exercise/push-up', 'settings/app', 'settings/look']) { await go(path); await fits(p, `large text, /${path}`); await p.screenshot({ path: `${shots}/v17-large-${path.replace(/\W/g, '-')}.png`, fullPage: true }); }
  await go('progress'); await map.getByRole('button', { name: 'By week' }).click(); await fits(p, 'large text, by week');
  await go('routine/r'); await p.getByRole('button', { name: 'Add exercises' }).click(); await fits(p, 'large text, picker');
  await p.screenshot({ path: `${shots}/v17-large-picker.png` });
  await c.close();
}

// v1.7.1: pages built in steps, instant tabs, screen speed
if (runs('claude')) {
  // the coach page, built with `npm run build:coach`, shown at a stand-in Claude address with a stand-in Claude
  const { readFileSync } = await import('node:fs');
  const PAGE = 'https://claude.ai/artifact/TESTPAGE';
  const html = readFileSync('dist-coach/index.html', 'utf8').replaceAll('http://localhost:4173/', base.endsWith('/') ? base : base + '/');
  const NOW = new Date(2026, 11, 16, 12).getTime(), DAY = 864e5;
  const re = (id, name) => ({ id: 'r-' + id, exerciseId: id, name, tips: [], sets: 3, reps: 10, weight: 0, kind: 'reps', load: 'kg' });
  const mine = {
    routines: [{ id: 'r', name: 'Push', exercises: [re('push-up', 'Push-up'), re('pike-push-up', 'Pike Push-up')] }, { id: 'l', name: 'Legs', exercises: [re('bodyweight-squat', 'Bodyweight Squat')] }],
    sessions: [1, 2, 3].map((i) => ({ id: 's' + i, routineId: 'r', routineName: 'Push', startedAt: NOW - i * 2 * DAY, finishedAt: NOW - i * 2 * DAY + 18e5, cursor: 0, exercises: [{ exerciseId: 'push-up', name: 'Push-up', targetSets: 3, targetReps: 10, targetWeight: 0, kind: 'reps', sets: [0, 1, 2].map((k) => ({ reps: 14 - i, weight: 0, goodForm: true, at: NOW - i * 2 * DAY + k * 9e4 })) }] })),
  };
  const standIn = () => {
    if (location.hostname !== 'claude.ai') return;
    const wait = (ms, s) => new Promise((ok, no) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => (clearTimeout(t), no({ code: 'cancelled', message: '' }))); });
    const sample = async (turns, o) => {
      const q = turns[turns.length - 1].content;
      window.__asked = { turns, model: o.model };
      // as strict as the real thing: size limits, and a plain type on every field
      const size = (x) => new TextEncoder().encode(JSON.stringify(x)).length;
      const typed = (s) => typeof s?.type === 'string' && Object.values(s.properties ?? {}).every(typed) && (s.type !== 'array' || typed(s.items));
      const depth = (x) => (x && typeof x === 'object' ? 1 + Math.max(0, ...Object.values(x).map(depth)) : 1);
      const no = (message) => { throw { code: 'invalid_request', message }; };
      if (turns[0].role !== 'user' || turns.at(-1).role !== 'user' || turns.some((t) => typeof t.content !== 'string' || !t.content.trim())) no('turns');
      if (size(turns) > 262144) throw { code: 'prompt_too_large', message: '' };
      if (o.tools && o.cache) no('cache');
      for (const t of o.tools ?? []) if (!/^[\w-]{1,128}$/.test(t.name) || !t.description || size(t.description) > 1024 || size(t.inputSchema) > 4096 || !typed(t.inputSchema)) no(t.name);
        else if (depth(t.inputSchema) > 8) no(`${t.name}: inputSchema nests deeper than 8`);
      // refuses whichever part a test picks, the way the real one does: a code and a vague message
      const all = turns.map((t) => t.content).join('\n');
      window.__calls = [...(window.__calls ?? []), (o.tools ?? []).map((t) => t.name)];
      if (/stray|[\ud800-\udbff](?![\udc00-\udfff])/.test(q)) no('bad text');
      const bad = window.__refuse;
      if (bad && ({ hello: !!o.model, rules: /You are Steady Coach/.test(all), summary: /Workouts logged/.test(all), lookup: /Look up my history/.test(q), everything: /Workouts logged/.test(all) && !!o.tools, limit: /Workouts logged/.test(all), slow: /Workouts logged/.test(all) }[bad] ?? o.tools?.some((t) => t.name === bad))) {
        if (bad === 'slow') await wait(20000, o.signal);
        if (bad === 'limit') throw { code: 'rate_limited', reason: 'usage_limit', message: 'limit' };
        no('The Claude API refused the request near Push.');
      }
      const tool = (n, i) => o.tools.find((t) => t.name === n).execute(i);
      const say = (text) => (o.onText({ text, delta: text }), { text, truncated: false, modelTierApplied: 'default', modelApplied: o.model });
      await wait(60, o.signal);
      if (/limit/.test(q)) throw { code: 'rate_limited', reason: 'usage_limit', message: '' };
      if (/wordless|halfway|drop it/.test(q)) {
        await tool('suggest_changes', { changes: [{ do: 'order_exercises', routine: 'l', order: 'bodyweight-squat' }, { do: 'set_exercise', routine: 'l', exercise: 'bodyweight-squat', sets: 2 }] });
        if (/halfway/.test(q)) { o.onText({ text: 'Two sets is', delta: 'Two sets is' }); throw { code: 'upstream_error', message: '', text: 'Two sets is' }; }
        if (/drop it/.test(q)) await wait(20000, o.signal);
        throw { code: 'empty_completion', message: '' };
      }
      if (/silent/.test(q)) throw { code: 'empty_completion', message: '' };
      if (/malformed/.test(q)) throw { code: 'invalid_request', message: '' };
      if (/crash/.test(q)) throw new TypeError('x is not a function');
      if (/offline/.test(q)) throw { code: 'upstream_error', message: '' };
      if (/slow/.test(q)) { o.onText({ text: 'Let me think', delta: 'Let me think' }); try { await wait(20000, o.signal); } catch (e) { throw { ...e, text: 'Let me think' }; } }
      if (/stronger/.test(q)) return say('**Yes.** ' + (await tool('exercise_history', { exercise: 'push-up' })).split('\n')[1] + '\n\n- Keep going\n- <img src=x onerror=alert(1)>');
      if (/shorter/.test(q)) { window.__tool = await tool('suggest_changes', { changes: [{ do: 'remove_exercise', routine: 'r', exercise: 'pike-push-up' }, { do: 'set_exercise', routine: 'r', exercise: 'push-up', sets: 2 }, { do: 'set_exercise', routine: 'r', exercise: 'nope', sets: 2 }, { do: 'one_day', day: '2026-12-18', workout: false }] }); return say('I trimmed Push. It’s ready below.'); }
      return say('You asked: ' + q);
    };
    sample.limits = async () => ({ tools: { maxCount: 16 } });
    const key = 'fake-db';
    const all = () => JSON.parse(localStorage.getItem(key) ?? '{}');
    const doc = (p) => ({ get: async () => ({ exists: p in all(), data: () => all()[p] }), set: async (d) => localStorage.setItem(key, JSON.stringify({ ...all(), [p]: d })), delete: async () => { const a = all(); delete a[p]; localStorage.setItem(key, JSON.stringify(a)); } });
    window.claude = { use: async (n) => (n === 'sample' ? sample : n === 'db' ? { doc } : null) };
  };
  const wire = async (c) => {
    await c.addInitScript(standIn);
    await c.route(PAGE + '**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    await c.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
    await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  };
  const opened = async (c, l) => { const [q] = await Promise.all([c.waitForEvent('page'), l.click()]); q.on('pageerror', (e) => errors.push(e.message)); return q; };
  const routine = (p) => p.evaluate(async () => { const r = await new Promise((ok) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => { const g = q.result.transaction('keyval').objectStore('keyval').get('steady-data'); g.onsuccess = () => ok(g.result); }; }); return { push: r.routines[0].exercises.map((e) => e.exerciseId + e.sets).join(), moved: r.moved, n: r.sessions.length }; });

  const { c, p, go } = await phone({ ...mine, settings: { workoutDays: [1, 3, 5], mode: 'dark' } }, NOW);
  await wire(c);
  await go('');
  const ask = () => p.getByRole('dialog', { name: 'Ask Steady' });
  await p.getByRole('button', { name: 'Ask Steady' }).click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/claude-ask.png` });
  await ask().getByRole('button', { name: /^Ask Claude/ }).click();
  await ask().getByLabel('Link to your coach page').fill('https://claude.ai.evil.com/artifact/x');
  await ask().getByRole('button', { name: 'Connect' }).click();
  assert(await seen(ask().getByText('That isn’t a link to a page in Claude.')), 'only a page in Claude can be connected');
  await ask().getByRole('button', { name: 'Close' }).click();

  // connect from the coach page, which opens a second Steady
  const coach = await c.newPage();
  coach.on('pageerror', (e) => errors.push(e.message));
  await coach.goto(PAGE);
  await coach.getByRole('heading', { name: 'Then, show me your training' }).waitFor();
  await coach.screenshot({ path: `${shots}/coach-empty.png`, fullPage: true });
  await fits(coach, 'coach, before the first copy');
  const second = await opened(c, coach.getByRole('link', { name: 'Connect to Steady' }));
  assert(await seen(second.getByText(/Your Claude coach is connected/)), 'Connect to Steady connects it');
  assert(!second.url().includes('claude-page'), 'and the address is clean');
  await second.close();
  await p.bringToFront();
  await go('');

  // a question Ask Steady doesn't know goes along
  await p.getByRole('button', { name: 'Ask Steady' }).click();
  await ask().getByLabel('What should I do?').fill('am I getting stronger at pressing overall');
  await ask().getByRole('button', { name: 'Go', exact: true }).click();
  await ask().getByRole('button', { name: 'Ask Claude this' }).click();
  await ask().getByRole('button', { name: 'Copy my Steady data' }).click();
  assert(await seen(ask().getByText('Copied. Now give it to Claude:')), 'the copy is made in one tap');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/claude-copied.png` });
  assert((await ask().getByRole('link', { name: 'Open my coach' }).getAttribute('href')) === PAGE, 'and leads to your coach');
  await coach.bringToFront();
  const box = coach.getByLabel('Paste your copy from Steady here');
  await box.fill('just some other text from somewhere');
  assert(await seen(coach.getByText(/isn’t a copy from Steady/)), 'pasting something else explains itself');
  await box.focus();
  await coach.keyboard.press('Control+V');
  assert(await seen(coach.getByText('Got it. Ask me anything.')), 'pasting works');
  assert((await coach.getByLabel('Your question').inputValue()) === 'am I getting stronger at pressing overall', 'your question came along');
  await coach.screenshot({ path: `${shots}/coach-ready.png` });
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  assert(await seen(coach.getByText(/Best with good form: 13 reps/)), 'answers use your real history');
  assert((await coach.locator('article img').count()) === 0 && await seen(coach.getByText('<img src=x onerror=alert(1)>')), 'an answer is text, never page code');
  const asked = await coach.evaluate(() => window.__asked);
  assert(/sonnet/.test(asked.model) && /Push \[r\]/.test(asked.turns[0].content), 'Sonnet gets the summary');

  // changes: suggested, sent, looked at, applied, undone
  await coach.getByLabel('Your question').fill('make Push shorter and give me Friday off');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  await coach.getByRole('heading', { name: '3 suggested changes' }).waitFor();
  assert(/SKIPPED/.test(await coach.evaluate(() => window.__tool)), 'Claude hears what can’t be done');
  await coach.waitForTimeout(300);
  await coach.screenshot({ path: `${shots}/coach-changes.png` });
  const sent = await opened(c, coach.getByRole('link', { name: 'Send to Steady' }));
  const sheet = sent.getByRole('dialog', { name: 'Changes from Claude' });
  await sheet.waitFor();
  await sent.waitForTimeout(500);
  await sent.screenshot({ path: `${shots}/claude-changes.png` });
  assert((await routine(sent)).push === 'push-up3,pike-push-up3', 'nothing changes before you say yes');
  const again = await coach.getByRole('link', { name: 'Send to Steady' }).getAttribute('href');
  await sheet.getByRole('button', { name: 'Apply' }).click();
  await sent.waitForTimeout(500);
  const after = await routine(sent);
  assert(after.push === 'push-up2' && after.moved['2026-12-18'] === 'off' && after.n === 3, 'Apply makes the changes, history untouched');

  // the app that was open all along takes them over instead of writing its old data back
  await p.bringToFront();
  await p.waitForTimeout(400);
  await ask().getByRole('button', { name: 'Close' }).click();
  await p.getByRole('button', { name: /^Steps:/ }).click();
  await p.getByLabel('Steps today').fill('4321');
  await p.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await p.waitForTimeout(700);
  assert((await routine(p)).push === 'push-up2', 'the other open Steady keeps the changes');
  await sent.close();

  await p.goto('about:blank');
  await p.goto(again);
  const s2 = p.getByRole('dialog', { name: 'Changes from Claude' });
  assert(await seen(s2.getByText(/already made these changes/)), 'the same link twice says so');
  await s2.getByRole('button', { name: 'Cancel' }).click();
  // pasted instead, in a Steady that isn't the one it was made for
  await p.evaluate(() => localStorage.setItem('steady-home', 'other'));
  await p.goto('about:blank');
  await p.goto(again);
  const s3 = p.getByRole('dialog', { name: 'A different Steady' });
  await s3.waitFor();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${shots}/claude-elsewhere.png` });
  await s3.getByRole('button', { name: 'Copy the changes' }).click();
  await s3.getByRole('button', { name: 'Copied' }).waitFor();
  const text = await p.evaluate(() => navigator.clipboard.readText());
  await s3.getByRole('button', { name: 'This is the right one' }).click();
  assert(await seen(p.getByRole('dialog', { name: 'Changes from Claude' })), 'you can say it’s the right one');
  await p.keyboard.press('Escape');
  await go('');
  await p.getByRole('button', { name: 'Ask Steady' }).click();
  await ask().getByRole('button', { name: /^Ask Claude/ }).click();
  await ask().getByText('Changes from Claude', { exact: true }).click();
  await ask().getByLabel('Paste changes from Claude').fill('not changes');
  assert(await seen(ask().getByText(/aren’t changes from the coach/)), 'pasting something else there explains itself');
  await ask().getByLabel('Paste changes from Claude').fill(text);
  assert(await seen(p.getByRole('dialog', { name: /Changes from Claude|A different Steady/ })), 'copied changes can be pasted');
  await p.goto('about:blank');
  await go('#claude=broken');
  assert(await seen(p.getByText(/couldn’t be read, so nothing was changed/)), 'a broken link changes nothing');

  // trouble, Stop, remembering and forgetting
  await coach.bringToFront();
  const q = coach.getByLabel('Your question');
  await q.fill('what about the limit');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  assert(await seen(coach.getByText(/reached your Claude limit/)) && (await q.inputValue()) === 'what about the limit', 'limit reached: says so and keeps your question');
  await q.fill('offline now');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  assert(await seen(coach.getByText(/Check your connection/)), 'no connection: says so');
  for (const [say, shows] of [['silent', /didn’t write an answer/], ['malformed', /Code: invalid_request/], ['crash', /Code: TypeError: x is not a function/]]) {
    await q.fill(say);
    await coach.getByRole('button', { name: 'Ask', exact: true }).click();
    assert(await seen(coach.getByText(shows)) && (await q.inputValue()) === say, `${say}: names the real reason and keeps your question`);
  }
  // finding which part Claude refuses
  {
    const card = coach.getByRole('region', { name: 'Find the problem' });
    const run = async (refuse) => {
      await coach.evaluate((r) => { window.__refuse = r; window.__calls = []; }, refuse);
      await coach.getByText('Options', { exact: true }).click();
      await coach.locator('.menu').getByRole('button', { name: 'Find the problem' }).click();
      await card.getByRole('button', { name: 'Copy result' }).waitFor();
      await card.getByRole('button', { name: 'Copy result' }).click();
      await card.getByRole('button', { name: 'Copied' }).waitFor();
      const r = { text: await coach.evaluate(() => navigator.clipboard.readText()), calls: await coach.evaluate(() => window.__calls.length) };
      return { ...r, failed: r.text.split('\n').filter((l) => l.startsWith('FAILED')).map((l) => l.replace(/^FAILED: (.*?) \[.*/, '$1')) };
    };
    for (const [refuse, want] of [
      ['hello', ['A plain hello']],
      ['rules', ['Instructions and training summary', 'Only the instructions']],
      ['summary', ['Instructions and training summary', 'Only the training summary']],
      ['suggest_changes', ['All tools', 'Only the tool suggest_changes']],
      ['days', ['All tools', 'Only the tool days']],
      ['everything', ['Everything together']],
      ['lookup', ['A question that looks something up']],
    ]) {
      const r = await run(refuse);
      assert(r.failed.join() === want.join(), `the check finds: ${want.at(-1)} (${r.calls} requests)`);
      assert(/\[invalid_request\] The Claude API refused the request near …\./.test(r.text) && !/Push/.test(r.text), 'with Claude’s own words, and none of yours');
      if (refuse === 'suggest_changes') { await coach.waitForTimeout(300); await coach.screenshot({ path: `${shots}/coach-check.png` }); }
    }
    const limit = await run('limit');
    assert(limit.calls === 2 && /rate_limited/.test(limit.text), 'the check ends at a usage limit');
    const fine = await run(null);
    assert(fine.failed.length === 0 && await seen(card.getByText('Everything worked')), `nothing wrong: says so (${fine.calls} requests)`);
    await coach.evaluate(() => { window.__refuse = 'slow'; window.__calls = []; });
    await coach.getByText('Options', { exact: true }).click();
    await coach.locator('.menu').getByRole('button', { name: 'Find the problem' }).click();
    await card.getByText('Instructions and training summary').waitFor();
    await card.getByRole('button', { name: 'Stop checking' }).click();
    await card.getByRole('heading', { name: 'Stopped' }).waitFor();
    await coach.waitForTimeout(300);
    assert((await coach.evaluate(() => window.__calls.length)) === 2, 'Stop ends the check');
    await card.getByRole('button', { name: 'Close' }).click();
    await coach.evaluate(() => { window.__refuse = 'suggest_changes'; });
    await q.fill('why not');
    await coach.getByRole('button', { name: 'Ask', exact: true }).click();
    assert(await seen(coach.getByText('invalid_request: The Claude API refused the request near ….')) && await seen(coach.getByRole('button', { name: 'Copy details' })), 'a refused question shows Claude’s own words');
    await coach.waitForTimeout(300);
    await coach.screenshot({ path: `${shots}/coach-refused.png` });
    await coach.emulateMedia({ colorScheme: 'dark' });
    await coach.setViewportSize({ width: 340, height: 700 });
    await coach.locator('.trouble').getByRole('button', { name: 'Find the problem' }).click();
    await card.getByRole('button', { name: 'Copy result' }).waitFor();
    await fits(coach, 'the check, small phone');
    await coach.screenshot({ path: `${shots}/coach-check-dark.png`, fullPage: true });
    await card.getByRole('button', { name: 'Close' }).click();
    await coach.setViewportSize({ width: 390, height: 844 });
    await coach.evaluate(() => { window.__refuse = null; });
  }
  const links = coach.getByRole('link', { name: 'Send to Steady' });
  const before = await links.count();
  await q.fill('drop it');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  await coach.getByText('Looking at your training…').or(coach.getByText('Thinking…')).waitFor();
  await coach.waitForTimeout(300);
  await coach.getByRole('button', { name: 'Stop' }).click();
  await coach.getByRole('button', { name: 'Ask', exact: true }).waitFor();
  await coach.waitForTimeout(300);
  assert((await links.count()) === before, 'Stop leaves no changes behind');
  assert(!(await coach.getByRole('button', { name: 'Stop' }).count()) && (await q.inputValue()) === 'drop it', 'and doesn’t ask again by itself');
  await q.fill('halfway');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  assert(await seen(coach.getByText(/cut short, but these changes are ready/)), 'cut off: the finished changes stay');
  await q.fill('wordless');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  assert(await seen(coach.getByText('Here’s what I suggest.')) && (await links.count()) === before + 2, 'changes without a word still show');
  await coach.waitForTimeout(300);
  await coach.screenshot({ path: `${shots}/coach-wordless.png` });
  {
    const s = await opened(c, links.last());
    await s.getByRole('dialog', { name: /Changes from Claude|A different Steady/ }).waitFor();
    if (await s.getByRole('button', { name: 'This is the right one' }).count()) await s.getByRole('button', { name: 'This is the right one' }).click();
    await s.getByRole('dialog', { name: 'Changes from Claude' }).getByRole('button', { name: 'Apply' }).click();
    await s.waitForTimeout(500);
    const sets = await s.evaluate(async () => { const r = await new Promise((ok) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => { const g = q.result.transaction('keyval').objectStore('keyval').get('steady-data'); g.onsuccess = () => ok(g.result); }; }); return r.routines.find((x) => x.id === 'l').exercises[0].sets; });
    assert(sets === 2, 'and they apply in Steady');
    await s.close();
  }
  await q.fill('a slow one');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  await coach.getByText('Let me think').waitFor();
  await coach.getByRole('button', { name: 'Stop' }).click();
  assert(await seen(coach.getByText('Stopped.')), 'Stop keeps what was written');
  await coach.getByText('Options', { exact: true }).click();
  await coach.getByRole('radio', { name: /Haiku/ }).check();
  await coach.waitForTimeout(200);
  await coach.screenshot({ path: `${shots}/coach-options.png` });
  await coach.reload();
  assert(await seen(coach.getByText(/Your training up to/)) && await seen(coach.getByText('Stopped.')), 'the copy and the chat are there next time');
  await q.fill('hello');
  await coach.getByRole('button', { name: 'Ask', exact: true }).click();
  await coach.getByText('You asked: hello').waitFor();
  assert(/haiku/.test(await coach.evaluate(() => window.__asked.model)), 'Haiku when you pick it');
  // the same person again keeps the chat; someone else on the phone gets their own
  const hand = async (name) => {
    await p.bringToFront();
    await go('');
    await p.getByRole('button', { name: 'Ask Steady' }).click();
    await ask().getByRole('button', { name: /^Ask Claude/ }).click();
    await ask().getByRole('button', { name }).click();
    await ask().getByText('Copied. Now give it to Claude:').waitFor();
    const t = await p.evaluate(() => navigator.clipboard.readText());
    await coach.bringToFront();
    await coach.getByRole('button', { name: 'Update', exact: true }).click();
    await box.fill(t);
    await coach.getByText('Got it. Ask me anything.').waitFor();
  };
  await hand('Copy my Steady data');
  const chatted = await coach.locator('article').count();
  await p.bringToFront();
  await go('');
  await p.getByRole('button', { name: 'Add people' }).click();
  await p.getByRole('dialog').getByLabel('Their name').fill('Amma');
  await p.getByRole('dialog').getByRole('button', { name: 'Add Amma' }).click();
  await p.getByRole('button', { name: 'Amma is open. Switch person' }).waitFor();
  await hand('Copy Amma’s Steady data');
  await coach.waitForTimeout(200);
  assert(!(await coach.locator('article').count()), `someone else’s copy starts a fresh chat (${chatted} before)`);
  await coach.emulateMedia({ colorScheme: 'light' });
  await coach.setViewportSize({ width: 340, height: 700 });
  await coach.waitForTimeout(300);
  await coach.screenshot({ path: `${shots}/coach-light.png` });
  await fits(coach, 'coach, small phone');
  await coach.getByText('Options', { exact: true }).click();
  await coach.getByRole('button', { name: 'Forget my data' }).click();
  await coach.getByRole('button', { name: 'Tap again to forget it all' }).click();
  await coach.getByRole('heading', { name: 'Then, show me your training' }).waitFor();
  assert((await coach.evaluate(() => localStorage.getItem('fake-db'))) === '{}', 'forgetting removes the saved copy');
  await coach.locator('#file').setInputFiles({ name: 'steady-backup.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify({ schemaVersion: 9, ...mine, settings: {} })) });
  assert(await seen(coach.getByText(/Your training up to 2 days ago/)) || await seen(coach.getByText(/Your training up to/)), 'a backup file works too');
  await c.close();

  {
    const { c, p, go } = await phone({ ...mine, settings: { textSize: 'large', mode: 'light' } }, NOW, { viewport: { width: 340, height: 700 }, reducedMotion: 'reduce' });
    await wire(c);
    await go('#claude-page=' + encodeURIComponent(PAGE));
    await p.getByRole('dialog', { name: 'Claude coach' }).getByRole('button', { name: 'OK' }).click();
    await go('settings/training');
    const set = p.getByRole('region', { name: 'Claude coach' });
    await set.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${shots}/claude-settings.png` });
    await fits(p, 'Claude coach settings, large text');
    await set.getByRole('button', { name: 'Disconnect' }).click();
    assert(await seen(set.getByLabel('Link to your coach page')), 'Disconnect works');
    await c.close();
  }
}

if (runs('speed')) {
  const NOW = new Date(2026, 11, 16, 12).getTime(), DAY = 864e5;
  const done = (n) => ({ id: 's' + n, routineId: 'r', routineName: 'Push', startedAt: NOW - n * 3 * DAY - 18e5, finishedAt: NOW - n * 3 * DAY, cursor: 0, exercises: ['push-up', 'bodyweight-squat'].map((id, k) => ({ exerciseId: id, name: ['Push-up', 'Bodyweight Squat'][k], targetSets: 3, targetReps: 10, targetWeight: 0, kind: 'reps', sets: [1, 2, 3].map(() => ({ reps: 30 - n, weight: 0, goodForm: true, at: NOW - n * 3 * DAY })) })) });
  const { c, p, go } = await phone({ routines: [{ id: 'r', name: 'Push', exercises: [{ id: 'e', exerciseId: 'push-up', name: 'Push-up', tips: [], sets: 1, reps: 10, weight: 0, kind: 'reps', load: 'kg' }] }], sessions: Array.from({ length: 24 }, (_, i) => done(i + 1)), body: { birthYear: 2000, weights: [{ at: NOW - DAY, kg: 70 }] }, daily: { '2026-12-15': { steps: 6000 } }, morning: [{ id: 'm', name: 'Arm Swings', seconds: 45, tips: [] }] }, NOW, { hasTouch: true });
  await p.getByRole('link', { name: 'Progress' }).click();
  await p.getByRole('heading', { name: 'Recent workouts' }).waitFor();
  for (const name of ['Muscles worked', 'Then vs now', 'Weekly reports', 'Workouts per week', 'Steps per day', 'Morning routine', 'Consistency', 'Training volume', 'Personal bests', 'Badges', 'Recent workouts']) if (!(await seen(p.getByRole('region', { name, exact: true }).or(p.getByRole('region', { name: 'Sets per week' })).first()))) assert(false, `Progress shows ${name}`);
  assert(await p.locator('main.screen > *').count() >= 14, 'every Progress card arrives');
  assert(await p.evaluate(() => [...document.querySelectorAll('*')].every((e) => getComputedStyle(e).backdropFilter === 'none')), 'nothing on the page uses live blur');
  // far down the page, into a workout and back
  const row = p.getByRole('region', { name: 'Recent workouts' }).getByRole('button').nth(2);
  await row.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  const y = await p.evaluate(() => scrollY);
  await row.click();
  await p.locator('main.screen.full').waitFor();
  await p.waitForTimeout(500);
  await p.goBack();
  await p.getByRole('heading', { name: 'Recent workouts' }).waitFor();
  await p.waitForTimeout(500);
  const y2 = await p.evaluate(() => scrollY);
  assert(y > 1500 && Math.abs(y - y2) < 60, `Back lands where you were, even near the bottom (${Math.round(y)} → ${Math.round(y2)})`);
  await p.waitForTimeout(700);
  assert(Math.abs((await p.evaluate(() => scrollY)) - y2) < 5, 'and the page stays put while the rest arrives');
  // remembered numbers follow new data
  const total = async () => Number((await p.getByRole('region', { name: 'Badges' }).getByText(/of 15/).textContent()).split(' ')[0]);
  const before = await total();
  await p.getByRole('link', { name: 'Today' }).click();
  await begin(p);
  await p.waitForTimeout(600);
  if (await p.getByRole('button', { name: /^Push/ }).count()) await p.getByRole('button', { name: /^Push/ }).first().click();
  await p.getByRole('button', { name: /^Log set 1/ }).click();
  await p.getByRole('button', { name: /Finish workout/ }).click();
  await p.getByRole('button', { name: 'Done' }).click();
  await p.getByRole('link', { name: 'Progress' }).click();
  await p.getByRole('heading', { name: 'Recent workouts' }).waitFor();
  assert((await total()) > before, 'badges update right after the 25th workout');
  // the marker answers the tap; quick taps end on the last one
  for (const n of ['Goals', 'Settings', 'Today', 'Goals']) await p.getByRole('link', { name: n }).click({ noWaitAfter: true });
  await p.getByRole('heading', { name: 'Achievements' }).waitFor();
  await p.waitForTimeout(400);
  assert((await p.locator('.tab.active').textContent()) === 'Goals' && !(await p.evaluate(() => document.documentElement.dataset.nav)), 'fast tab taps settle on the last one');
  // screen speed, and the frame keeper stops by itself
  await go('settings/app');
  for (let i = 0; i < 12; i++) await p.clock.runFor(250);
  await p.getByRole('region', { name: 'Screen speed' }).getByText(/^\d+ Hz$/).waitFor({ timeout: 8000 });
  assert(true, 'Screen speed shows a number');
  const dot = () => p.evaluate(() => document.querySelector('.frame-dot').getAnimations()[0]?.playState);
  await go('');
  await p.touchscreen.tap(200, 60);
  assert((await dot()) === 'running', 'a tap keeps frames coming');
  await p.clock.runFor(1500);
  await p.waitForTimeout(200);
  assert((await dot()) === 'paused', 'and it stops a second later');
  await c.close();
}

if (runs('helper')) {
  // Wednesday noon; trains Mon, Tue, Thu, so today is a rest day
  const NOW = new Date(2026, 11, 16, 12).getTime(), DAY = 864e5, H = 36e5;
  const re = (id, name) => ({ id: 'r-' + id, exerciseId: id, name, tips: [], sets: 3, reps: 10, weight: 0, kind: 'reps', load: 'kg' });
  const did = (id, name, at, rid = 'r', rn = 'Push') => ({ id: 's' + at, routineId: rid, routineName: rn, startedAt: at - 18e5, finishedAt: at, cursor: 0, exercises: [{ exerciseId: id, name, targetSets: 3, targetReps: 10, targetWeight: 0, kind: 'reps', sets: [0, 1, 2].map((i) => ({ reps: 10, weight: 0, goodForm: true, at: at - 12e5 + i * 9e4 })) }] });
  const base = {
    routines: [{ id: 'r', name: 'Push', exercises: [re('push-up', 'Push-up')] }, { id: 'l', name: 'Legs', exercises: [re('bodyweight-squat', 'Bodyweight Squat')] }],
    sessions: [did('push-up', 'Push-up', NOW - 2 * DAY), did('bodyweight-squat', 'Bodyweight Squat', NOW - DAY, 'l', 'Legs')],
    freshStartOffered: true,
  };
  const days = { workoutDays: [1, 2, 4] };
  const ask = async (p, t) => {
    if (!(await p.getByRole('dialog', { name: 'Ask Steady' }).count())) await p.getByRole('button', { name: 'Ask Steady' }).click();
    await p.getByLabel('What should I do?').fill(t);
    await p.getByRole('button', { name: 'Go', exact: true }).click();
    await p.waitForTimeout(300);
  };
  const d = (p) => p.getByRole('dialog', { name: 'Ask Steady' });

  {
    const { c, p, go } = await phone({ ...base, settings: days }, NOW);
    await go('');
    // rest day: an easy stretch is ready, from start to finish
    const rest = p.locator('.rest-offer'); await p.screenshot({ path: `${shots}/rest-first.png`, fullPage: true });
    assert(await seen(rest.getByText('Easy stretch')), 'a rest day offers an easy stretch');
    await rest.getByRole('button', { name: /Easy stretch/ }).click();
    assert((await rest.locator('.plan-list li').count()) >= 4, 'and shows what is in it');
    await p.screenshot({ path: `${shots}/rest-day.png`, fullPage: true });

    // the request this was made for
    await ask(p, 'make me a full body stretch, exercise during my rest days so that I don’t feel lazy and do nothing throughout the entire day');
    assert(await seen(d(p).getByRole('button', { name: 'Undo' })), 'the example request is understood');
    await p.screenshot({ path: `${shots}/ask-done.png` });
    await d(p).getByRole('button', { name: 'Undo' }).click();
    assert(await seen(d(p).getByText('Undone. Everything is as it was.')), 'one tap undoes it');
    await d(p).getByRole('button', { name: /^make me a full body stretch/ }).click();
    assert(await seen(d(p).getByRole('button', { name: 'Undo' })), 'a recent request runs again with one tap');
    await d(p).getByRole('button', { name: /^Open/ }).click();
    assert(await p.getByRole('checkbox', { name: /For rest days/ }).isChecked(), 'Open goes to the routine, marked for rest days');
    await p.waitForTimeout(500);
    await go('');
    assert(!(await rest.getByText('Easy stretch').count()), 'your own rest-day routine replaces the automatic one');

    // offline
    await c.setOffline(true);
    await ask(p, '8000 steps and 2 glasses of water');
    assert(await seen(d(p).getByRole('button', { name: 'Undo' })), 'two things at once, offline');
    await c.setOffline(false);
    // deletes ask, nonsense changes nothing, half-understood waits
    await ask(p, 'delete the Push routine');
    assert(await seen(d(p).getByRole('button', { name: 'Yes, do it' })), 'deleting asks first');
    await d(p).getByRole('button', { name: 'Cancel' }).click();
    await ask(p, 'purple monkey dishwasher');
    assert(await seen(d(p).getByText(/didn’t get that, so nothing changed/)), 'nonsense changes nothing');
    await ask(p, 'light mode');
    assert(await seen(d(p).getByRole('button', { name: 'Undo' })), 'settings can be changed');
    assert((await p.evaluate(() => document.documentElement.dataset.mode)) === 'light', 'light mode is on');
    await p.screenshot({ path: `${shots}/ask-light.png` });
    await d(p).getByRole('button', { name: 'Close' }).click();
    await p.waitForTimeout(500);

    // do the stretch
    await p.getByRole('button', { name: 'Start stretch' }).click();
    await p.locator('main.screen.full').waitFor();
    assert(!(await p.getByText('How do you feel today?').count()), 'no readiness question before a stretch');
    const total = await p.evaluate(() => Number(/of (\d+)/.exec(document.body.innerText)?.[1]));
    assert(total >= 5, `a full stretch: ${total} moves`);
    await p.getByRole('button', { name: /Done|Log set|Set done|Complete/i }).first().click().catch(() => {});
    await p.clock.runFor(1000);
    await go('');
    assert(await seen(p.getByRole('button', { name: 'Resume stretch' })), 'a running stretch waits on Today');
    await p.screenshot({ path: `${shots}/rest-running.png` });
    // all four tabs have the button
    for (const t of ['goals', 'progress', 'settings']) {
      await go(t);
      assert(await seen(p.getByRole('button', { name: 'Ask Steady' })), `Ask is on ${t}`);
    }
    await c.close();
  }

  {
    // finishing a stretch: calm screen, counts for nothing, shows in the week and calendar
    const stretch = { id: 'st', routineId: 'rest-auto', routineName: 'Easy stretch', rest: true, startedAt: NOW - 6e5, cursor: 0, exercises: [{ exerciseId: 'st-pigeon', name: 'Pigeon Stretch (seconds)', targetSets: 1, targetReps: 30, targetWeight: 0, kind: 'time', sets: [{ reps: 30, weight: 0, goodForm: true, at: NOW - 5e5 }] }] };
    const { c, p, go } = await phone({ ...base, active: stretch, settings: days }, NOW);
    await go('workout');
    await p.getByRole('button', { name: 'Finish stretch' }).click();
    assert(await seen(p.getByRole('heading', { name: 'Nicely done.' })), 'a stretch ends on a calm screen');
    await p.screenshot({ path: `${shots}/rest-done.png` });
    await p.getByRole('button', { name: /Keep this one/ }).click();
    await p.waitForTimeout(500);
    await p.getByRole('button', { name: 'Done', exact: true }).click();
    assert(await seen(p.getByText('2 of 2 workouts')), 'it doesn’t count as a workout');
    assert(await seen(p.getByLabel(/stretched/).first()), 'the week strip marks it');
    assert(!(await p.getByRole('button', { name: 'Start stretch' }).count()), 'and it isn’t offered again today');
    await p.waitForTimeout(500);
    await go('progress');
    assert((await p.locator('.cal-easy').count()) >= 1, 'the calendar marks it');
    await c.close();
  }

  {
    // forgot to finish
    const open = { ...did('push-up', 'Push-up', NOW - 5 * H), finishedAt: undefined };
    const { c, p, go } = await phone({ ...base, active: open, settings: days }, NOW);
    await go('');
    const card = p.getByRole('region', { name: 'Unfinished workout' });
    assert(await seen(card), 'a workout left open is noticed');
    await p.screenshot({ path: `${shots}/forgot.png` });
    await card.getByRole('button', { name: /^Finish at/ }).click();
    assert(await seen(p.getByText('Push').first()), 'and can be finished at the right time');
    await c.close();
  }

  {
    // suggestions: one at a time, no means never, and the usual meal
    const meal = (n) => ({ id: 'm' + n, day: `2026-12-${16 - n}`, at: NOW - n * DAY, slot: 'lunch', text: 'dal and rice', amount: 2, groups: ['protein', 'grains'] });
    const data = { ...base, meals: [meal(2), meal(1), { ...meal(1), id: 'm3' }], routines: [...base.routines, { id: 'e', name: 'Workout F', exercises: [] }], settings: days };
    const { c, p, go } = await phone(data, NOW);
    await go('');
    const card = p.getByRole('region', { name: 'Suggestion' });
    assert(await seen(card.getByText('Workout F has no exercises in it.')), 'an empty routine is noticed');
    await p.screenshot({ path: `${shots}/suggest.png`, fullPage: true });
    await card.getByRole('button', { name: 'No thanks' }).click();
    await p.waitForTimeout(600);
    await go('');
    assert(!(await card.count()), 'no thanks sticks');
    await p.getByRole('button', { name: 'Log dal and rice for lunch' }).click();
    assert(await seen(p.getByRole('button', { name: /Lunch: dal and rice/ })), 'your usual meal logs with one tap');
    assert(!(await p.getByRole('button', { name: 'Log dal and rice for lunch' }).count()), 'and then stops asking');
    await go('settings/app');
    await p.getByRole('checkbox', { name: /Suggestions on Today/ }).waitFor();
    assert(await p.getByRole('checkbox', { name: /Suggestions on Today/ }).isChecked(), 'suggestions can be turned off in Settings');
    await c.close();
  }

  {
    // large text on a small phone: nothing spills over
    const { c, p, go } = await phone({ ...base, settings: { ...days, textSize: 'large' } }, NOW, { viewport: { width: 340, height: 700 }, reducedMotion: 'reduce' });
    await go('');
    await ask(p, 'make a 15 minute stretch for my legs and set rest to 60 seconds');
    await p.screenshot({ path: `${shots}/ask-large.png` });
    assert((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, 'large text fits');
    await c.close();
  }
}

if (runs('v19')) {
  // Wednesday noon
  const NOW = new Date(2026, 11, 16, 12).getTime(), DAY = 864e5;
  const re = (id, name) => ({ id: 'r-' + id, exerciseId: id, name, tips: [], sets: 3, reps: 10, weight: 0, kind: 'reps', load: 'kg' });
  const did = (id, name, at, rid, rn) => ({ id: 's' + at, routineId: rid, routineName: rn, startedAt: at - 18e5, finishedAt: at, cursor: 0, exercises: [{ exerciseId: id, name, targetSets: 3, targetReps: 10, targetWeight: 0, kind: 'reps', sets: [0, 1, 2].map((i) => ({ reps: 10, weight: 0, goodForm: true, at: at - 12e5 + i * 9e4 })) }] });
  const mine = {
    routines: [{ id: 'r', name: 'Push', exercises: [re('push-up', 'Push-up')] }, { id: 'l', name: 'Legs', exercises: [re('bodyweight-squat', 'Bodyweight Squat')] }, { id: 'e', name: 'Easy evening', rest: true, exercises: [{ ...re('st-pigeon', 'Pigeon Stretch (seconds)'), kind: 'time', sets: 1, reps: 30 }] }],
    sessions: [did('push-up', 'Push-up', NOW - 2 * DAY, 'r', 'Push')],
  };
  const choose = (p) => p.getByRole('dialog', { name: 'Choose workout' });
  const at = (p) => p.evaluate(() => Date.now());

  for (const [layout, look] of [['dashboard', { mode: 'dark' }], ['focus', { mode: 'light' }]]) {
    const { c, p, go } = await phone({ ...mine, settings: { workoutDays: [1, 3, 5], layout, ...look } }, NOW);
    await go('');
    const hero = p.getByRole('region', { name: 'Today\'s workout' });
    assert(await seen(hero.getByRole('heading', { name: 'Push' })), `${layout}: Today starts with the first workout`);
    await p.screenshot({ path: `${shots}/choose-today-${layout}.png`, fullPage: true });
    await p.getByRole('button', { name: 'Choose workout' }).click();
    const names = await choose(p).locator('.list-item strong').allTextContents();
    assert(names.join() === 'Push,Legs,Easy evening', `${layout}: the panel lists everything: ${names}`);
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${shots}/choose-${layout}.png` });
    await choose(p).getByRole('button', { name: /^Legs/ }).click();
    assert(await seen(hero.getByRole('heading', { name: 'Legs' })), `${layout}: Legs is on Today now, not started`);
    await go('');
    assert(await seen(hero.getByRole('heading', { name: 'Legs' })), `${layout}: and still after a restart`);
    await p.getByRole('button', { name: 'Choose workout' }).click();
    await choose(p).getByRole('button', { name: 'Go back to the usual plan' }).click();
    assert(await seen(hero.getByRole('heading', { name: 'Push' })), `${layout}: going back works`);
    await p.getByRole('button', { name: 'Choose workout' }).click();
    await choose(p).getByRole('button', { name: /^Legs/ }).click();
    await p.getByRole('button', { name: 'Start Workout' }).click();
    assert(await seen(p.getByRole('heading', { name: /Bodyweight Squat/ }).first()), `${layout}: Start starts Legs`);
    await p.waitForTimeout(500);
    await go('');
    assert(!(await p.getByRole('button', { name: 'Choose workout' }).count()), `${layout}: no choosing during a workout`);
    await c.close();
  }

  {
    // a rest day
    const { c, p, go } = await phone({ ...mine, settings: { workoutDays: [1, 5] } }, NOW);
    await go('');
    const rest = p.getByRole('region', { name: 'Workout', exact: true });
    await rest.getByRole('button', { name: 'Choose workout' }).click();
    await choose(p).getByRole('button', { name: /^Legs/ }).click();
    assert(await seen(p.getByRole('region', { name: 'Today\'s workout' }).getByRole('heading', { name: 'Legs' })), 'a rest day can become a Legs day');

    // steps from the helper: at a start, while open, during a workout
    const today = '2026-12-16', yesterday = '2026-12-15';
    const link = async (n, t) => `#steps=${today}:${n},${yesterday}:7100&at=${t ?? (await at(p))}`;
    const first = await link(5200);
    await p.waitForTimeout(600);
    await p.goto('about:blank');
    await go(first);
    const ring = p.getByRole('button', { name: /^Steps:/ });
    assert(/Steps: 5200 of/.test(await ring.getAttribute('aria-label')), 'steps arrive when Steady starts');
    assert((await p.evaluate(() => location.hash)) === '', 'and the address is clean');
    await p.clock.runFor(2000);
    const h = await link(6100);
    await p.evaluate((x) => { location.hash = x; }, h);
    await p.waitForFunction(() => /Steps: 6100 of/.test(document.querySelector('[aria-label^="Steps:"]')?.getAttribute('aria-label') ?? ''));
    assert(true, 'and while it’s open');
    await p.waitForTimeout(600);
    await go(h.replace('6100', '99'));
    assert(/Steps: 6100 of/.test(await ring.getAttribute('aria-label')), 'the same link again changes nothing');
    await ring.click();
    const sheet = p.getByRole('dialog', { name: 'Today’s steps' });
    assert(await seen(sheet.getByText(/^From your phone at/)), 'the panel says where the number is from');
    assert((await sheet.getByRole('link', { name: 'Refresh from phone' }).getAttribute('href')).startsWith('intent://read#Intent;scheme=steady-steps;'), 'with a refresh button');
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${shots}/steps-phone.png` });
    await sheet.getByLabel('Steps today').fill('6500');
    await sheet.getByRole('button', { name: 'Done' }).click();
    await p.waitForTimeout(600);
    assert(/Steps: 6500 of/.test(await ring.getAttribute('aria-label')), 'typing over it still works');
    await p.getByRole('button', { name: 'Start Workout' }).click();
    await p.getByRole('heading', { name: /Bodyweight Squat/ }).first().waitFor();
    await p.clock.runFor(2000);
    await p.waitForTimeout(500);
    const l = await link(7000);
    await p.evaluate((x) => { location.hash = x; }, l);
    await p.waitForTimeout(600);
    assert(await seen(p.getByRole('heading', { name: /Bodyweight Squat/ }).first()), 'a workout in progress stays where it is');
    await go('');
    assert(/Steps: 7000 of/.test(await ring.getAttribute('aria-label')), 'and the steps got in');
    await c.close();
  }

  {
    // setting it up, in large text on a small phone
    const { c, p, go } = await phone({ ...mine, settings: { workoutDays: [3], textSize: 'large' } }, NOW, { viewport: { width: 340, height: 700 }, reducedMotion: 'reduce' });
    await go('');
    await p.getByRole('button', { name: 'Choose workout' }).click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${shots}/choose-large.png` });
    await fits(p, 'choose workout, large text');
    await choose(p).getByRole('button', { name: 'Close' }).click();
    await p.getByRole('button', { name: /^Steps:/ }).click();
    await p.getByRole('button', { name: 'Fill this in automatically' }).click();
    const box = p.getByRole('region', { name: 'Steps from your phone' });
    assert(await seen(box.getByRole('link', { name: 'Download the helper' })), 'the steps panel leads to the setup');
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${shots}/steps-setup.png` });
    // a real tap, with the offline copy in charge of the page
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    const [file] = await Promise.all([p.waitForEvent('download'), box.getByRole('link', { name: 'Download the helper' }).click()]);
    const { readFileSync } = await import('node:fs');
    assert(file.suggestedFilename() === 'steady-steps.apk' && readFileSync(await file.path()).subarray(0, 2).toString() === 'PK', 'the download is a real app file');
    const direct = await p.evaluate(async (u) => (await fetch(u)).headers.get('content-type'), await box.getByRole('link', { name: 'Download the helper' }).getAttribute('href'));
    assert(!/html/.test(direct ?? ''), 'and not a web page: ' + direct);
    await c.close();
  }
}

assert(errors.length === 0, 'no page errors ' + errors.join('; '));
await browser.close();
console.log('ALL PASSED', part);

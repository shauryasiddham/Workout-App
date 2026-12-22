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

await page.locator('main.screen.full').waitFor();
await page.getByText('Exercise 1 of 4').waitFor();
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
assert(await page.getByText('Workout done today 🎉').isVisible(), 'Today shows the workout as done');
await page.getByText('Do another').click();
await page.getByRole('button', { name: /^Full Body A/ }).click();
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
await p3.locator('main.screen.full').waitFor();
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
await p3.getByText('Do another').click();
await p3.getByRole('button', { name: /^Session A/ }).waitFor();
assert(true, 'coach sessions offered after the day’s workout');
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
await p3.getByText('Diamond Push-up').first().waitFor();
assert(true, 'plan updated after level-up (Diamond Push-up next)');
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

// ---------- v1.3: daily dashboard ----------
{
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
  assert(await p4.getByRole('button', { name: 'Undo' }).isVisible(), 'start fresh can be undone');
  assert((await p4.getByRole('region', { name: 'Start fresh' }).count()) === 0, 'prompt gone after starting fresh');
  assert((await p4.getByText('Old routine').count()) === 0, 'old data wiped');
  await p4.waitForTimeout(600);
  await p4.reload();
  await p4.getByRole('region', { name: 'Get set up' }).waitFor();
  assert((await p4.getByRole('region', { name: 'Start fresh' }).count()) === 0, 'prompt never comes back');

  // workout days
  await p4.getByRole('button', { name: /^Pick your workout days/ }).click();
  for (const d of ['Tuesday', 'Thursday', 'Sunday']) await p4.getByRole('group', { name: 'Workout days' }).getByRole('button', { name: d }).click();
  assert(await p4.getByText('Follows your workout days: 3 a week').isVisible(), 'weekly goal follows the schedule');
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
  assert(await p4.getByRole('button', { name: 'Morning routine: done' }).isVisible(), 'Morning ring filled');

  // steps
  await p4.getByRole('button', { name: /^Steps: 0 of 5000/ }).click();
  await p4.getByLabel('Steps today').fill('5200');
  await p4.screenshot({ path: `${shots}/v13-steps.png` });
  await p4.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  assert(await p4.getByRole('button', { name: /^Steps: 5200 of 5000/ }).isVisible(), 'Steps ring complete');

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
  assert(await p4.getByText('3 × 8–12 @ Level 2').isVisible(), 'rep range and machine level shown');
  await p4.getByRole('button', { name: 'Back' }).click();
  await p4.getByRole('heading', { name: 'Tue Thu Sun' }).waitFor();
  assert((await p4.getByRole('region', { name: 'Get set up' }).count()) === 0, 'set-up list disappears when done');
  assert(await p4.getByRole('listitem', { name: /^Tuesday, today, workout day/ }).isVisible(), 'week strip marks today as a workout day');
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
  assert(await p4.getByText('Goal reached: Push-up').isVisible(), 'achievement recorded');

  // workout reaching the chest press goal
  await p4.getByRole('link', { name: 'Settings' }).click();
  await p4.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: 'Off' }).click();
  await p4.getByRole('link', { name: 'Today' }).click();
  await p4.getByRole('button', { name: 'Start Workout' }).click();
  await p4.locator('main.screen.full').waitFor();
  assert(await p4.getByText('Target: 3 sets × 8–12 reps @ Level 2').isVisible(), 'workout shows range and level');
  await p4.getByRole('button', { name: 'Change reps or weight' }).click();
  await p4.getByRole('group', { name: 'Reps' }).getByRole('textbox').fill('15');
  for (let k = 1; k <= 3; k++) await p4.getByRole('button', { name: new RegExp(`Log set ${k} — 15 × Level 2`) }).click();
  assert(await p4.getByText(/Ready to go up a level next time/).isVisible(), 'suggests going up a level');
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
  assert(await p4.getByRole('button', { name: 'Workout: Done' }).isVisible(), 'Workout ring done');
  await p4.screenshot({ path: `${shots}/v13-today-done.png`, fullPage: true });
  await p4.getByRole('link', { name: 'Progress' }).click();
  await p4.getByRole('region', { name: 'Steps per day' }).waitFor();
  assert(true, 'steps chart on Progress');

  // rest day
  await p4.clock.setSystemTime(new Date(2026, 11, 16, 9, 0));
  await p4.goto(base);
  assert(await p4.getByRole('button', { name: 'Workout: Rest day' }).isVisible(), 'Wednesday is a rest day');
  assert(await p4.getByRole('heading', { name: 'Rest day' }).isVisible(), 'rest-day card');
  await p4.screenshot({ path: `${shots}/v13-rest-dark.png`, fullPage: true });
  await p4.goto(url('settings'));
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
{
  const c5 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p5 = await c5.newPage();
  p5.on('pageerror', (e) => errors.push(e.message));
  const url = (path) => new URL(path, base.endsWith('/') ? base : base + '/').href;
  await p5.clock.install({ time: new Date(2026, 11, 15, 18, 0) });
  await p5.goto(base);
  await p5.getByRole('region', { name: 'Get set up' }).waitFor();

  // default rest below a minute: 15s preset, then +5 with the fine stepper
  await p5.getByRole('link', { name: 'Settings' }).click();
  await p5.getByRole('group', { name: 'Rest timer' }).getByRole('button', { name: '15s', exact: true }).click();
  await p5.getByRole('group', { name: 'Rest between sets' }).getByRole('button', { name: 'More rest between sets' }).click();
  assert((await p5.getByRole('group', { name: 'Rest between sets' }).getByRole('textbox').inputValue()) === '20', 'default rest set to 20 s');

  // age + weight (private)
  await p5.getByLabel('Age').fill('30');
  await p5.getByRole('button', { name: 'Add weight' }).click();
  await p5.getByRole('dialog').getByRole('group', { name: 'Today' }).getByRole('textbox').fill('80');
  await p5.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  assert(await p5.getByRole('button', { name: '80 kg' }).isVisible(), 'weight saved');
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
  const clock = () => p5.locator('.rest-clock').innerText();
  assert(/^0:4[45]$/.test(await clock()), 'push-ups rest 45 s (own rest time)');
  await p5.getByRole('button', { name: '15 seconds more' }).click();
  assert(/^(1:00|0:59)$/.test(await clock()), '+15s adds time');
  await p5.screenshot({ path: `${shots}/v14-rest.png` });
  await p5.getByRole('button', { name: /^Always rest 1m here/ }).click();
  await p5.getByRole('button', { name: 'Skip rest' }).click();
  await p5.getByRole('button', { name: /Log set 2/ }).click();
  assert(/^(1:00|0:59)$/.test(await clock()), 'saved rest used for the next set');
  await p5.getByRole('button', { name: '15 seconds less' }).click();
  assert(/^0:4[45]$/.test(await clock()), '−15s takes time off');
  await p5.getByRole('button', { name: 'Skip rest' }).click();
  await p5.getByRole('button', { name: /Log set 3/ }).click();
  await p5.getByRole('button', { name: /Next exercise/ }).click();
  await p5.getByRole('button', { name: /Log set 1/ }).click();
  assert(/^0:(20|19)$/.test(await clock()), 'squats use the 20 s default');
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
  await p5.goto(url('settings'));
  await p5.getByRole('button', { name: '80 kg' }).click();
  await p5.getByRole('dialog').waitFor();
  await p5.getByRole('dialog').getByRole('group', { name: 'Today' }).getByRole('textbox').fill('79');
  await p5.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await p5.waitForTimeout(600);
  await p5.reload();
  await p5.getByLabel('Age').waitFor();
  await p5.screenshot({ path: `${shots}/v14-after-reload.png`, fullPage: true });
  assert(await p5.getByRole('button', { name: '79 kg' }).isVisible(), 'weight persisted after reload');
  assert((await p5.getByLabel('Age').inputValue()) === '30', 'age persisted after reload');
  await p5.getByRole('link', { name: 'Progress' }).click();
  await p5.getByRole('region', { name: 'Heart-rate zones' }).waitFor();
  assert(await p5.getByText('max ≈ 187 bpm').isVisible(), 'heart-rate zones for age 30');
  assert(await p5.getByRole('region', { name: 'Weight trend' }).getByText(/Down 1 kg since/).isVisible(), 'neutral weight trend');
  assert(await p5.getByRole('region', { name: 'Estimated calories' }).getByText(/kcal this week/).isVisible(), 'weekly calories');
  await p5.screenshot({ path: `${shots}/v14-progress-dark.png`, fullPage: true });
  await p5.goto(url('settings'));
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

assert(errors.length === 0, 'no page errors ' + errors.join('; '));
await browser.close();
console.log('ALL PASSED');

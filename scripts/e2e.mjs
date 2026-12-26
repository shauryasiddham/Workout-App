// End-to-end check at phone size. Usage: node scripts/e2e.mjs [baseUrl] [shotsDir] [part]
// Parts are independent and can run side by side: main, coach, daily, stats, review. Default: all.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:4173';
const shots = process.argv[3] || 'shots';
const part = process.argv[4] || 'all';
const runs = (name) => part === 'all' || part === name;
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };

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
await page.getByRole('button', { name: /^Training/ }).click();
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
await p3.getByRole('button', { name: /^Training/ }).click();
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
await p3.goto(new URL('settings/routines', base.endsWith('/') ? base : base + '/').href);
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
  await p4.getByRole('button', { name: /^Training/ }).click();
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
  assert(await p5.getByRole('button', { name: '79 kg' }).isVisible(), 'weight persisted after reload');
  assert((await p5.getByLabel('Age').inputValue()) === '30', 'age persisted after reload');
  await p5.getByRole('link', { name: 'Progress' }).click();
  await p5.getByRole('region', { name: 'Heart-rate zones' }).waitFor();
  assert(await p5.getByText('max ≈ 187 bpm').isVisible(), 'heart-rate zones for age 30');
  assert(await p5.getByRole('region', { name: 'Weight trend' }).getByText(/Down 1 kg since/).isVisible(), 'neutral weight trend');
  assert(await p5.getByRole('region', { name: 'Estimated calories' }).getByText(/kcal this week/).isVisible(), 'weekly calories');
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
  assert(await p6.getByRole('region', { name: 'Backup reminder' }).isVisible(), 'backup reminder after 5 workouts');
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
  assert(await p6.getByRole('dialog').getByRole('button', { name: 'Swap to Knee Push-up' }).getByText('Best fit').isVisible(), 'easier version suggested first');
  await p6.getByRole('dialog').getByRole('button', { name: 'Swap to Knee Push-up' }).click();
  await p6.getByRole('heading', { name: 'Knee Push-up' }).waitFor();
  assert(await p6.getByText('Exercise 2 of 4').isVisible(), 'swap keeps the set already logged');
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
  assert(await rate.getByText('In Upper mix for next time').isVisible(), 'suggestion goes into the routine when you say so');
  await p6.screenshot({ path: `${shots}/v15-rate.png`, fullPage: true });
  await p6.getByRole('button', { name: 'Undo' }).click();
  assert(await rate.getByRole('button', { name: 'Switch to Knee Push-up' }).isVisible(), 'and can be undone');
  await rate.getByRole('button', { name: 'Hurts' }).click();
  assert(await rate.getByText(/see a doctor or physio/).isVisible(), 'pain: rest it and get it checked');
  await rate.getByRole('button', { name: 'Just right' }).click();
  await p6.getByRole('button', { name: /Next exercise/ }).click();

  // chest press at the top of the range
  await p6.getByRole('button', { name: 'Change reps or weight' }).click();
  await p6.getByRole('group', { name: 'Reps' }).getByRole('textbox').fill('12');
  for (const k of [1, 2, 3]) {
    await p6.getByRole('button', { name: new RegExp(`Log set ${k}`) }).click();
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
  assert(await map.getByRole('button', { name: /^Chest 6/ }).isVisible(), 'body map counts 6 chest sets');
  await map.getByRole('button', { name: /^Chest 6/ }).click();
  assert(await map.getByText(/Push-up \(3 sets\), Chest Press Machine \(3 sets\)/).isVisible(), 'tap a muscle to see its exercises');
  await map.locator('svg').nth(1).locator('.muscle').first().click();
  assert(await map.getByText(/^Lats:/).isVisible(), 'drawing can be tapped too');
  assert((await p6.getByRole('region', { name: 'What went well' }).getByRole('listitem').count()) >= 1, 'highlights shown');
  const next = p6.getByRole('region', { name: 'Your next level' });
  await next.getByRole('button', { name: 'Go up to Level 3' }).click();
  assert(await next.getByText('In Upper mix for next time').isVisible(), 'next level goes into the routine');
  const gaps = p6.getByRole('region', { name: 'What you\'re missing' });
  assert(await gaps.getByText('Quads', { exact: true }).isVisible(), 'untrained muscles listed');
  await gaps.getByRole('button', { name: /^Add / }).first().click();
  assert(await gaps.getByText('✓ Added').isVisible(), 'missing exercise added in one tap');
  await p6.getByLabel('Note (optional)').fill('Felt strong');
  await p6.waitForTimeout(400);
  await p6.screenshot({ path: `${shots}/v15-review.png`, fullPage: true });
  await map.getByRole('button', { name: 'Last 7 days' }).click();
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
  assert(await p6.getByRole('dialog').getByText('6 workouts, 1 routine').isVisible(), 'import says what is in the file first');
  await p6.screenshot({ path: `${shots}/v15-import.png` });
  await p6.getByRole('dialog').getByRole('button', { name: 'Import' }).click();
  await p6.getByRole('link', { name: 'Today' }).click();
  await p6.getByText('Upper mix').first().waitFor({ state: 'attached' });
  assert(true, 'backup file restores everything');
  await p6.goto(url('settings/data'));
  await p6.getByRole('button', { name: /Before: reset|Before: .*(clear|eras|reset)/i }).first().click();
  await p6.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
  await p6.waitForTimeout(700);
  await p6.goto(base);
  await p6.getByText('Upper mix').first().waitFor({ state: 'attached' });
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
    await p6.getByText('Upper mix').first().waitFor({ state: 'attached' });
    await p6.waitForTimeout(400);
    const a = await p6.evaluate(() => ({ ...document.documentElement.dataset }));
    assert(a.layout === layout.toLowerCase() && a.corners === corners.toLowerCase(), `layout ${layout}, corners ${corners}`);
    await p6.screenshot({ path: `${shots}/v15-layout-${layout.toLowerCase()}.png`, fullPage: true });
    if (layout === 'Focus') {
      await p6.getByText('More: your day, week and goals').click();
      assert(await p6.getByRole('region', { name: 'Your week' }).isVisible(), 'Focus keeps the rest behind More');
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
        return [...c.querySelectorAll('*')].some((e) => !e.closest('svg') && e.getBoundingClientRect().right > r + 1);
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
  await p6.getByText('Upper mix').first().waitFor({ state: 'attached' });
  assert(true, 'a backup file rescues it');
  await c6.close();
}

assert(errors.length === 0, 'no page errors ' + errors.join('; '));
await browser.close();
console.log('ALL PASSED', part);

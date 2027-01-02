# Steady — a calm workout tracker

An installable web app (PWA) that answers one question: **What do I do today?**

- **Three tabs:** Today, Progress and Settings. There is one main button, **Start Workout**.
- **A full-body score:** every workout you build gets a number out of 100, with what would help most, which exercises matter and when it’s enough. It only advises.
- **Profiles for the family:** several people can share one phone. Each has their own workouts, goals, history and settings, and you switch with the button at the top. Everyone fits in one backup file.
- **One exercise at a time:** each screen shows the target, your last result and short form tips. Logging a set takes **one tap** when nothing changed. When you move up to a heavier weight, the first set is a test: do as many clean reps as you can, and the other sets follow from it.
- **Autosave and undo:** everything saves to the device (IndexedDB), and every change can be undone from a toast.
- **Weekly goal:** the default is 3 workouts a week, so rest days never break your streak. It also has badges, a celebration when you finish, and rep personal bests that only count sets marked good form.
- **Three styles:** Lime Track, Ocean Calm and Ember, each in dark and light (or following the system setting). Every combination is checked against WCAG AA contrast.
- **Motion:** transitions take about 200 ms, and animations are switched off when the device asks for reduced motion.
- **Works offline and updates itself:** new versions download in the background and install at a safe moment, never during a workout. Saved data is migrated between versions.

## Install on your phone

Open **https://shauryasiddham.github.io/Workout-App/** on your phone, then add it to your home screen:

- **iPhone (Safari):** tap **Share**, then **Add to Home Screen**, then **Add**.
- **Android (Chrome):** tap **Install app**, or open the **⋮** menu and choose **Add to Home screen**.

It then opens full-screen and works offline. Your data stays on that phone; use **Settings → Export or Import backup** to move it.

Every push to the deploy branch publishes a new version through GitHub Actions (`.github/workflows/deploy.yml`). Installed copies update themselves, but never in the middle of a workout.

## Develop

```bash
npm install
npm run dev
```

## Test

```bash
npm test
```

The browser checks need the preview server running:

```bash
npm run build && npx vite preview --port 4173
```

```bash
npm run e2e
```

```bash
npm run test:update
```

`npm run e2e` runs the main flow at phone size, including themes and reduced motion. `npm run test:update` checks that a new build installs safely.

## Project structure

| Path | Contents |
| --- | --- |
| `src/domain/` | Pure logic: weeks, streaks, personal bests, badges, friendly messages and the exercise library |
| `src/domain/helper/` | Ask Steady: understands a fixed list of requests by rules, builds routines, works offline |
| `src/domain/phoneSteps.ts` | Checks the step counts the helper app hands over |
| `src/domain/claude/` | The Claude coach: the copy it gets, what it can look up, and the changes it may suggest |
| `coach/` | The coach's own page, which runs inside Claude. Build it with `COACH_PAGE=<its address> STEADY_SITE=<where Steady lives> COACH_SONNET=<model id> COACH_HAIKU=<model id> npm run build:coach`. The browser test needs a build for `https://claude.ai/artifact/TESTPAGE` and `http://localhost:4173/` |
| `android/` | Steady Steps, the helper app that reads steps from Health Connect. `public/steady-steps.apk` is its signed build; the signing key is kept outside this repository |
| `src/store/` | Zustand store with undo, IndexedDB autosave and data migrations |
| `src/pwa/updater.ts` | Auto-update: checks on launch, on focus and every 30 minutes, and holds updates during workouts |
| `src/styles/themes.ts` | Theme palettes. `tokens.css` is generated from this file with `npm run tokens` |

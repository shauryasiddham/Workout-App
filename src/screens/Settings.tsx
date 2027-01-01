import { ClaudeSettings } from '../components/AskClaude';
import { PhoneSteps } from '../components/PhoneSteps';
import { TopLine } from '../components/AskButton';
import { dateText } from '../domain/dates';
import { RestPicker } from '../components/RestPicker';
import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useNav } from '../nav';
import { uid, useStore } from '../store/store';
import { THEMES } from '../styles/themes';
import type { AppData, Corners, FontName, KeepAwake, Layout, ModePref, TextSize, ThemeName } from '../domain/types';
import type { IconName } from '../domain/icons';
import { Icon } from '../components/Icon';
import { emptyData } from '../store/migrations';
import { useScreenRate } from '../frames';
import { useAwake } from '../wakeLock';
import { checkForUpdates } from '../pwa/updater';
import { Sheet } from '../components/Sheet';
import { Toggle } from '../components/Toggle';
import { GEAR } from '../domain/gear';
import { pathById } from '../domain/paths';
import { Stepper } from '../components/Stepper';
import { morningMinutes } from '../domain/morning';
import { ageFrom, currentWeight, toDisplayWeight } from '../domain/body';
import { WeightSheet } from '../components/WeightSheet';
import { NumberInput } from '../components/NumberInput';
import { storageProtected } from '../store/persist';
import { parseBackup, saveBackup, summarise } from '../store/backup';
import { FilePick, RestorePoints } from '../components/RestorePoints';

const LAYOUTS: { id: Layout; label: string; hint: string }[] = [
  { id: 'dashboard', label: 'Dashboard', hint: 'Your whole day at a glance' },
  { id: 'focus', label: 'Focus', hint: 'One big “do this next”, the rest tucked away' },
  { id: 'compact', label: 'Compact', hint: 'Tighter, with more on screen' },
];

const FONTS: { id: FontName; label: string; hint: string; family: string }[] = [
  { id: 'figtree', label: 'Friendly', hint: 'Figtree. Soft and easy to read', family: 'Figtree' },
  { id: 'barlow', label: 'Sporty', hint: 'Barlow. Tall numbers, like a scoreboard', family: 'Barlow' },
  { id: 'manrope', label: 'Modern', hint: 'Manrope. Sharp and geometric', family: 'Manrope' },
];

type Page = 'routines' | 'training' | 'coach' | 'look' | 'you' | 'data' | 'app';
const PAGES: { id: Page; label: string; hint: string; icon: IconName }[] = [
  { id: 'routines', label: 'Routines', hint: 'Build and edit your workouts', icon: 'list' },
  { id: 'training', label: 'Training', hint: 'Workout days, goals, water, rest timer', icon: 'dumbbell' },
  { id: 'coach', label: 'Coach & equipment', hint: 'What you have and what you’re working toward', icon: 'compass' },
  { id: 'look', label: 'Look', hint: 'Colours, font, layout, text size', icon: 'palette' },
  { id: 'you', label: 'You', hint: 'Age and weight, kept private', icon: 'person' },
  { id: 'data', label: 'Your data', hint: 'Backups and restore points', icon: 'shield' },
  { id: 'app', label: 'App', hint: 'Keep screen on, version and updates', icon: 'phone' },
];

function daysAgo(t?: number): string {
  if (!t) return 'never';
  const d = Math.floor((Date.now() - t) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

const settings_days = (d: number[] | undefined) => d ?? [];
// Monday first, values are JS weekdays (0 = Sunday)
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const dayName = (d: number, style: 'short' | 'long') => dateText(new Date(2024, 0, 7 + d), { weekday: style });

function ScreenSpeed() {
  const [again, setAgain] = useState(0);
  const hz = useScreenRate(again);
  return (
    <section className="card tight" aria-label="Screen speed">
      <div className="row between">
        <h3>Screen speed</h3>
        <strong className="num" role="status">{hz === null ? 'Measuring…' : `${hz} Hz`}</strong>
      </div>
      <p className="muted-small" style={{ margin: 0 }}>
        {hz !== null && hz < 85
          ? 'Steady moves as fast as your phone lets it. If your screen can go faster, look for “Screen refresh rate” under Display in your phone’s settings and pick High.'
          : 'How many times a second your screen redraws while Steady is moving. Higher is smoother.'}
      </p>
      <button className="btn small outline" disabled={hz === null} onClick={() => setAgain((n) => n + 1)}>
        Measure again
      </button>
    </section>
  );
}

export default function Settings() {
  const nav = useNav();
  const data = useStore((s) => s.data);
  const update = useStore((s) => s.updateSettings);
  const replaceAll = useStore((s) => s.replaceAll);
  const showToast = useStore((s) => s.showToast);
  const updateCoach = useStore((s) => s.updateCoach);
  const setWorkoutDays = useStore((s) => s.setWorkoutDays);
  const days = settings_days(data.settings.workoutDays);
  const profile = data.profile;
  const { settings, routines } = data;
  const awake = useAwake();
  const [confirmReset, setConfirmReset] = useState(false);
  const [checking, setChecking] = useState(false);
  const { page } = useParams();
  const [incoming, setIncoming] = useState<{ data: AppData; summary: string } | null>(null);
  const shownMode = settings.mode === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : settings.mode;
  const [weighing, setWeighing] = useState(false);
  const [protectedStore, setProtectedStore] = useState<boolean | null>(null);
  const setBirthYear = useStore((s) => s.setBirthYear);
  const markExported = useStore((s) => s.markExported);
  const age = ageFrom(data.body.birthYear);
  const kg = currentWeight(data.body);
  useEffect(() => {
    void storageProtected().then(setProtectedStore);
  }, []);

  const check = async () => {
    setChecking(true);
    const r = await checkForUpdates();
    setChecking(false);
    const msg = { updating: 'Updating now…', waiting: 'Update ready — it’ll apply after your workout', latest: 'You’re on the latest version', unsupported: 'Updates are checked automatically when installed' }[r];
    showToast(msg);
  };

  const current = PAGES.find((p) => p.id === page);
  if (page && !current) return <Navigate to="/settings" replace />;
  if (!current)
    return (
      <main className="screen">
        <TopLine>Steady</TopLine>
        <h1>Settings</h1>
        <div className="list">
          {PAGES.map((p) => (
            <button key={p.id} className="list-item" onClick={() => nav(`/settings/${p.id}`)}>
              <span className="mark"><Icon name={p.icon} size={20} /></span>
              <span style={{ flex: 1 }}>
                <strong>{p.label}</strong>
                <br />
                <span className="muted-small">{p.id === 'data' ? `Last backup file: ${daysAgo(data.lastExportAt)}` : p.hint}</span>
              </span>
              <Icon name="chevron" size={20} />
            </button>
          ))}
        </div>
      </main>
    );

  return (
    <main className="screen">
      <header>
        <button className="btn small ghost back-link" onClick={() => nav.back('/settings', true)}>
          <Icon name="back" size={18} /> Settings
        </button>
        <h1>{current.label}</h1>
      </header>

      {page === 'look' && (
        <>
      <section className="card tight" aria-labelledby="look">
        <h3 id="look">Colour style</h3>
        <div className="swatches">
          {(Object.keys(THEMES) as ThemeName[]).map((k) => {
            const p = THEMES[k][shownMode];
            return (
              <button key={k} className="swatch" aria-pressed={settings.theme === k} onClick={() => update({ theme: k })}>
                <span className="chip" style={{ background: p.bg }}>
                  <span style={{ background: p.accent }} />
                </span>
                {THEMES[k].label}
              </button>
            );
          })}
        </div>
        <span className="label">Appearance</span>
        <div className="segmented" role="group" aria-label="Appearance">
          {(['system', 'dark', 'light'] as ModePref[]).map((m) => (
            <button key={m} aria-pressed={settings.mode === m} onClick={() => update({ mode: m })}>
              {m === 'system' ? 'Auto' : m === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
        <span className="label">Font</span>
        <div className="option-list font-list" role="group" aria-label="Font">
          {FONTS.map((f) => (
            <button key={f.id} aria-pressed={settings.font === f.id} onClick={() => update({ font: f.id })} style={{ fontFamily: `'${f.family}', sans-serif` }}>
              <strong>{f.label}</strong>
              <span className="muted-small">{f.hint}</span>
            </button>
          ))}
        </div>
        <span className="label">Layout</span>
        <div className="option-list" role="group" aria-label="Layout">
          {LAYOUTS.map((l) => (
            <button key={l.id} aria-pressed={settings.layout === l.id} onClick={() => update({ layout: l.id })}>
              <strong>{l.label}</strong>
              <span className="muted-small">{l.hint}</span>
            </button>
          ))}
        </div>
        <span className="label">Corners</span>
        <div className="segmented" role="group" aria-label="Corners">
          {(['rounded', 'soft', 'square'] as Corners[]).map((c) => (
            <button key={c} aria-pressed={settings.corners === c} onClick={() => update({ corners: c })}>
              {c[0].toUpperCase() + c.slice(1)}
            </button>
          ))}
        </div>
        <span className="label">Text size</span>
        <div className="segmented" role="group" aria-label="Text size">
          {(['normal', 'large'] as TextSize[]).map((t) => (
            <button key={t} aria-pressed={settings.textSize === t} onClick={() => update({ textSize: t })}>
              {t === 'normal' ? 'Normal' : 'Large'}
            </button>
          ))}
        </div>
      </section>
        </>
      )}

      {page === 'training' && (
        <>
      <section className="card tight" id="schedule" aria-labelledby="sched">
        <h3 id="sched">Workout days</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Pick the days you train. Today shows your workout on those days and a rest day on the others.
        </p>
        <div className="day-picker" role="group" aria-label="Workout days">
          {WEEK.map((d) => (
            <button
              key={d}
              className="chip-btn"
              aria-pressed={days.includes(d)}
              aria-label={dayName(d, 'long')}
              onClick={() => setWorkoutDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
            >
              {dayName(d, 'short')}
            </button>
          ))}
        </div>
      </section>
      <section className="card tight" aria-labelledby="goal">
        <h3 id="goal">Weekly goal</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          {days.length
            ? `Follows your workout days: ${days.length} a week. Rest days never break your streak.`
            : 'How many workouts a week feels right? Rest days in between never break your streak.'}
        </p>
        <div className="row between">
          <button className="btn outline" aria-label="Fewer workouts per week" disabled={settings.weeklyGoal <= 1 || days.length > 0} onClick={() => update({ weeklyGoal: settings.weeklyGoal - 1 })}>
            −
          </button>
          <span className="big-number num" aria-live="polite">
            {settings.weeklyGoal}
            <span className="big-unit">per week</span>
          </span>
          <button className="btn outline" aria-label="More workouts per week" disabled={settings.weeklyGoal >= 7 || days.length > 0} onClick={() => update({ weeklyGoal: settings.weeklyGoal + 1 })}>
            +
          </button>
        </div>
      </section>
      <section className="card tight" aria-labelledby="workout-prefs">
        <h3 id="workout-prefs">During workouts</h3>
        <span className="label">Rest timer</span>
        <RestPicker value={settings.restSeconds} onChange={(v) => update({ restSeconds: v ?? 0 })} />
        <p className="muted-small" style={{ margin: 0 }}>Any exercise can have its own rest: tap it in a routine, or use “Always rest…” during a workout.</p>
        <details className="more">
          <summary>
            More options <Icon name="chevron" size={18} />
          </summary>
        <Stepper label="Machine level size" value={settings.levelKg} unit="kg per level" step={0.5} min={0.5} decimal onChange={(v) => update({ levelKg: Math.max(0.5, v) })} />
        <span className="label">Units</span>
        <div className="segmented" role="group" aria-label="Units">
          {(['kg', 'lb'] as const).map((u) => (
            <button key={u} aria-pressed={settings.units === u} onClick={() => update({ units: u })}>
              {u}
            </button>
          ))}
        </div>
        </details>
      </section>
      <section className="card tight" aria-labelledby="daily">
        <h3 id="daily">Daily reaches</h3>
        <Stepper label="Daily steps goal" value={settings.stepGoal} step={500} min={500} onChange={(v) => update({ stepGoal: Math.max(500, Math.round(v)) })} />
        <Stepper label="Glasses of water (0 = off)" value={settings.waterGoal} step={1} onChange={(v) => update({ waterGoal: Math.min(20, Math.max(0, Math.round(v))) })} />
        <button className="list-item" style={{ padding: '8px 0', minHeight: 48 }} onClick={() => nav('/morning')}>
          <span style={{ flex: 1 }}>
            <strong>Morning routine</strong>
            <br />
            <span className="muted-small">{data.morning.length ? `${data.morning.length} moves · about ${morningMinutes(data.morning)} min` : 'Not set up yet'}</span>
          </span>
          <span className="muted-small">Edit</span>
          <Icon name="chevron" size={20} />
        </button>
      </section>
        </>
      )}

      {page === 'training' && <PhoneSteps />}
      {page === 'training' && <ClaudeSettings />}

      {page === 'you' && (
        <>
      <section className="card tight" id="you" aria-labelledby="you-h">
        <h3 id="you-h">You <span className="muted-small">· private</span></h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Optional. Stays on this phone and is only used for estimates on the Progress tab: calories, heart-rate zones and your weight trend.
        </p>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: 1, minWidth: 0 }}>
            <label htmlFor="age">Age</label>
            <NumberInput
              id="age"
              value={age ?? 0}
              min={0}
              onChange={(v) => setBirthYear(v >= 10 && v < 110 ? new Date().getFullYear() - Math.round(v) : undefined)}
            />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 0 }}>
            <span className="label">Weight</span>
            <button className="btn outline" onClick={() => setWeighing(true)}>
              {kg ? <span className="num">{toDisplayWeight(kg, settings.units)} {settings.units}</span> : 'Add weight'}
            </button>
          </div>
        </div>
      </section>
        </>
      )}

      {page === 'coach' && (
        <>
      <section className="card tight" aria-labelledby="coach">
        <h3 id="coach">Coach &amp; equipment</h3>
        {!profile ? (
          <>
            <p className="muted-small" style={{ margin: 0 }}>
              Tell the coach what equipment you have and what you’d like to work toward. It builds a step-by-step plan that levels up with you.
            </p>
            <button className="btn primary" onClick={() => nav('/coach')}>
              Set up the coach
            </button>
          </>
        ) : (
          <>
            <p className="muted-small" style={{ margin: 0 }}>
              <strong>Equipment:</strong> {GEAR.filter((g) => g.id === 'floor' || profile.gear.includes(g.id)).map((g) => g.label).join(', ')}
              <br />
              <strong>Goals:</strong> {profile.goals.map((p) => pathById(p).goal).join(', ') || 'none'}
              <br />
              <strong>Sessions:</strong> about {profile.sessionMinutes} min
            </p>
            <Toggle
              label="Coach builds my plan"
              hint={profile.coach ? 'Turn off to keep the sessions as normal routines you edit yourself' : 'Turn on to let the coach rebuild your sessions'}
              checked={profile.coach}
              onChange={(v) => updateCoach({ coach: v })}
            />
            <button className="btn outline" onClick={() => nav('/coach?edit=1')}>
              Change equipment, goals or schedule
            </button>
            <button className="btn ghost" onClick={() => nav('/coach?edit=1&step=2')}>
              Redo the level check
            </button>
          </>
        )}
      </section>
        </>
      )}

      {page === 'routines' && (
        <>
      <section className="stack" aria-labelledby="routines">
        <div className="row between">
          <h3 id="routines">Routines</h3>
          <button className="btn small outline" onClick={() => nav(`/routine/${uid()}`)}>
            <Icon name="plus" size={18} /> New routine
          </button>
        </div>
        {routines.length === 0 ? (
          <p className="muted-small">No routines yet.</p>
        ) : (
          <div className="list">
            {routines.map((r) => (
              <button key={r.id} className="list-item" onClick={() => nav(`/routine/${r.id}`)}>
                <span style={{ flex: 1 }}>
                  <strong>{r.name}</strong>
                  <br />
                  <span className="muted-small">{r.exercises.length ? `${r.coach ? 'Coach · ' : ''}${r.rest ? 'Rest days · ' : ''}${r.exercises.length} exercises` : 'Draft · no exercises yet'}</span>
                </span>
                <span className="muted-small">Edit</span>
                <Icon name="chevron" size={20} />
              </button>
            ))}
          </div>
        )}
      </section>
        </>
      )}

      {page === 'data' && (
        <>
      <section className="card tight" aria-labelledby="data">
        <h3 id="data">Your data</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Everything saves by itself on this phone. A backup file also covers a lost phone or cleared browser data: save it to Drive, Files or email.
        </p>
        <p className="muted-small" style={{ margin: 0 }}>
          {protectedStore === true
            ? 'Storage protected: your browser won’t clear it to free up space.'
            : 'Tip: add Steady to your home screen so your browser keeps the data safe.'}
          <br />
          Last backup file: {daysAgo(data.lastExportAt)}.
        </p>
        <button
          className="btn primary"
          onClick={async () => {
            const how = await saveBackup(data);
            if (how === 'cancelled') return;
            markExported();
            showToast(how === 'shared' ? 'Backup saved' : 'Backup file downloaded');
          }}
        >
          Back up now
        </button>
        <FilePick
          label="Import backup"
          onText={(t) => {
            const r = parseBackup(t);
            if (r.ok) setIncoming({ data: r.data, summary: r.summary });
            else showToast(r.reason);
          }}
        />
        <button className="btn ghost danger" onClick={() => setConfirmReset(true)}>
          Reset all data
        </button>
      </section>

      <RestorePoints />
        </>
      )}

      {page === 'app' && (
        <>
      <section className="card tight" aria-labelledby="about">
        <h3 id="about">App</h3>
        <div className="row between">
          <span className="muted-small num">Version {__APP_VERSION__} · updates install automatically</span>
          <button className="btn small outline" onClick={check} disabled={checking}>
            {checking ? 'Checking…' : 'Check for updates'}
          </button>
        </div>
      </section>
      <section className="card tight" aria-label="Suggestions">
        <Toggle label="Suggestions on Today" hint="One small offer at a time, from your own habits. Nothing changes unless you tap yes." checked={settings.suggest} onChange={(v) => update({ suggest: v })} />
      </section>
      <ScreenSpeed />
      <section className="card tight" aria-labelledby="awake">
        <h3 id="awake">Keep screen on</h3>
        <div className="segmented" role="group" aria-label="Keep screen on">
          {(['always', 'training', 'off'] as KeepAwake[]).map((k) => (
            <button key={k} aria-pressed={settings.keepAwake === k} onClick={() => update({ keepAwake: k })}>
              {k === 'always' ? 'Always' : k === 'training' ? 'Training' : 'Off'}
            </button>
          ))}
        </div>
        <p className="muted-small" style={{ margin: 0 }}>
          {settings.keepAwake === 'always'
            ? 'Your phone won’t go to sleep while Steady is open in front of you.'
            : settings.keepAwake === 'training'
              ? 'Your phone stays awake during workouts and the guided morning routine.'
              : 'Your phone goes to sleep as it normally does.'}
        </p>
        <p className={'muted-small awake-status ' + awake} role="status" style={{ margin: 0 }}>
          {awake === 'on'
            ? 'On right now.'
            : awake === 'refused'
              ? 'Your phone said no. Battery saver is the usual reason: turn it off, then come back to Steady.'
              : awake === 'unsupported'
                ? 'This browser can’t keep the screen on. In Chrome on Android it works.'
                : settings.keepAwake === 'training'
                  ? 'It turns on when you start training.'
                  : 'Off right now.'}
        </p>
      </section>
        </>
      )}

      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
      {incoming && (
        <Sheet title="Import this backup?" onClose={() => setIncoming(null)}>
          <p style={{ margin: 0 }}>
            The file has <strong>{incoming.summary}</strong>.
          </p>
          <p className="dim" style={{ margin: 0 }}>
            It replaces what’s here now ({summarise(data)}). What you have now is kept as a restore point first.
          </p>
          <button
            className="btn primary"
            onClick={() => {
              replaceAll(incoming.data, 'Data imported');
              setIncoming(null);
            }}
          >
            Import
          </button>
          <button className="btn outline" onClick={() => setIncoming(null)}>
            Keep what I have
          </button>
        </Sheet>
      )}
      {confirmReset && (
        <Sheet title="Reset all data?" onClose={() => setConfirmReset(false)}>
          <p className="dim" style={{ margin: 0 }}>
            This clears your routines, workouts and settings on this device. You can undo it straight after, and a restore point is kept.
          </p>
          <button
            className="btn primary"
            onClick={() => {
              replaceAll(emptyData(), 'All data reset');
              setConfirmReset(false);
            }}
          >
            Yes, reset
          </button>
          <button className="btn outline" onClick={() => setConfirmReset(false)}>
            Keep my data
          </button>
        </Sheet>
      )}
    </main>
  );
}

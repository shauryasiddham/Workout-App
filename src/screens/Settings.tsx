import { RestPicker } from '../components/RestPicker';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { uid, useStore } from '../store/store';
import { THEMES } from '../styles/themes';
import type { ModePref, ThemeName } from '../domain/types';
import { Icon } from '../components/Icon';
import { migrate, emptyData } from '../store/migrations';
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

function daysAgo(t?: number): string {
  if (!t) return 'never';
  const d = Math.floor((Date.now() - t) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

const settings_days = (d: number[] | undefined) => d ?? [];
// Monday first, values are JS weekdays (0 = Sunday)
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const dayName = (d: number, style: 'short' | 'long') => new Date(2024, 0, 7 + d).toLocaleDateString(undefined, { weekday: style });

export default function Settings() {
  const nav = useNavigate();
  const data = useStore((s) => s.data);
  const update = useStore((s) => s.updateSettings);
  const replaceAll = useStore((s) => s.replaceAll);
  const showToast = useStore((s) => s.showToast);
  const updateCoach = useStore((s) => s.updateCoach);
  const setWorkoutDays = useStore((s) => s.setWorkoutDays);
  const days = settings_days(data.settings.workoutDays);
  const profile = data.profile;
  const { settings, routines } = data;
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [checking, setChecking] = useState(false);
  const [weighing, setWeighing] = useState(false);
  const [protectedStore, setProtectedStore] = useState<boolean | null>(null);
  const setBirthYear = useStore((s) => s.setBirthYear);
  const markExported = useStore((s) => s.markExported);
  const age = ageFrom(data.body.birthYear);
  const kg = currentWeight(data.body);
  useEffect(() => {
    void storageProtected().then(setProtectedStore);
  }, []);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `steady-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    markExported();
  };

  const importData = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      replaceAll({ ...migrate(parsed), active: null }, 'Data imported');
    } catch {
      showToast('That file couldn’t be read. Nothing was changed.');
    }
  };

  const check = async () => {
    setChecking(true);
    const r = await checkForUpdates();
    setChecking(false);
    const msg = { updating: 'Updating now…', waiting: 'Update ready — it’ll apply after your workout', latest: 'You’re on the latest version', unsupported: 'Updates are checked automatically when installed' }[r];
    showToast(msg);
  };

  return (
    <main className="screen">
      <p className="eyebrow">Settings</p>
      <h1>Make it yours.</h1>

      <section className="card tight" aria-labelledby="look">
        <h3 id="look">Style</h3>
        <div className="swatches">
          {(Object.keys(THEMES) as ThemeName[]).map((k) => {
            const p = THEMES[k].dark;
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
      </section>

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

      <section className="card tight" aria-labelledby="daily">
        <h3 id="daily">Daily reaches</h3>
        <Stepper label="Daily steps goal" value={settings.stepGoal} step={500} min={500} onChange={(v) => update({ stepGoal: Math.max(500, Math.round(v)) })} />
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
                  <span className="muted-small">{r.exercises.length ? `${r.coach ? 'Coach · ' : ''}${r.exercises.length} exercises` : 'Draft · no exercises yet'}</span>
                </span>
                <span className="muted-small">Edit</span>
                <Icon name="chevron" size={20} />
              </button>
            ))}
          </div>
        )}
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

      <section className="card tight" aria-labelledby="data">
        <h3 id="data">Your data</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Everything saves automatically on this device. Back it up or move it to another device here.
        </p>
        <p className="muted-small" style={{ margin: 0 }}>
          {protectedStore === true
            ? '✓ Storage protected: your browser won’t clear it to free up space.'
            : 'Tip: add Steady to your home screen so your browser keeps the data safe.'}
          <br />
          Last backup file: {daysAgo(data.lastExportAt)}.
        </p>
        <div className="row">
          <button className="btn outline" style={{ flex: 1 }} onClick={exportData}>
            Export backup
          </button>
          <button className="btn outline" style={{ flex: 1 }} onClick={() => fileRef.current?.click()}>
            Import backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importData(f);
              e.target.value = '';
            }}
          />
        </div>
        <button className="btn ghost danger" onClick={() => setConfirmReset(true)}>
          Reset all data
        </button>
      </section>

      <section className="card tight" aria-labelledby="about">
        <h3 id="about">App</h3>
        <div className="row between">
          <span className="muted-small num">Version {__APP_VERSION__} · updates install automatically</span>
          <button className="btn small outline" onClick={check} disabled={checking}>
            {checking ? 'Checking…' : 'Check for updates'}
          </button>
        </div>
      </section>

      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
      {confirmReset && (
        <Sheet title="Reset all data?" onClose={() => setConfirmReset(false)}>
          <p className="dim" style={{ margin: 0 }}>
            This clears your routines, workouts and settings on this device. You can undo it straight after.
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

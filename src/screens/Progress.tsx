import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart } from '../components/charts/BarChart';
import { Calendar } from '../components/charts/Calendar';
import { useStore } from '../store/store';
import { recentWeeks, thisWeekCount, trainingDays, weeklyVolume } from '../domain/week';
import { weekStreak } from '../domain/streak';
import { computeBadges } from '../domain/badges';
import { bestsByExercise } from '../domain/records';
import type { Session } from '../domain/types';
import { WeekDots } from '../components/WeekDots';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { XpBar } from '../components/XpBar';
import { SkillsSection } from './SkillPath';
import { morningsThisWeek, stepHistory } from '../domain/daily';
import { BodyStats } from '../components/BodyStats';

export default function Progress() {
  const sessions = useStore((s) => s.data.sessions);
  const settings = useStore((s) => s.data.settings);
  const profile = useStore((s) => s.data.profile);
  const levelLog = useStore((s) => s.data.levelLog);
  const daily = useStore((s) => s.data.daily);
  const morning = useStore((s) => s.data.morning);
  const [allBests, setAllBests] = useState(false);
  const [allRecent, setAllRecent] = useState(false);
  const steps = useMemo(() => stepHistory(daily, 30), [daily]);
  const hasSteps = steps.some((d) => d.steps > 0);
  const stepDaysHit = steps.filter((d) => d.steps >= settings.stepGoal).length;
  const goal = settings.weeklyGoal;
  const count = useMemo(() => thisWeekCount(sessions), [sessions]);
  const streak = useMemo(() => weekStreak(sessions, goal), [sessions, goal]);
  const weeks = useMemo(() => recentWeeks(sessions, goal, 12), [sessions, goal]);
  const badges = useMemo(() => computeBadges(sessions, goal, Date.now(), { profile, levelLog }), [sessions, goal, profile, levelLog]);
  const bests = useMemo(() => bestsByExercise(sessions), [sessions]);
  const recent = useMemo(() => [...sessions].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, 10), [sessions]);
  const [open, setOpen] = useState<Session | null>(null);
  const earned = badges.filter((b) => b.earned).length;
  const nav = useNavigate();
  const days = useMemo(() => trainingDays(sessions), [sessions]);
  const volume = useMemo(() => weeklyVolume(sessions, 12), [sessions]);
  const hasVolume = volume.some((v) => v.volume > 0);
  const wkLabel = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
  const wkTitle = (t: number, i: number, n: number) => (i === n - 1 ? 'This week' : `Week of ${new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);

  return (
    <main className="screen">
      <p className="eyebrow">Progress</p>
      <h1>{sessions.length === 0 ? 'Your progress will show up here.' : streak > 0 ? 'You’re building a habit.' : 'Every workout counts.'}</h1>

      {profile?.coach && <XpBar />}
      <SkillsSection />

      <div className="stat-grid">
        <div className="stat">
          <span className="label">This week</span>
          <span className="big-number num">
            {count}
            <span className="big-unit">of {goal}</span>
          </span>
          <WeekDots count={count} goal={goal} />
        </div>
        <div className="stat">
          <span className="label">Week streak</span>
          <span className="big-number num">{streak}</span>
          <span className="muted-small">Rest days never break it</span>
        </div>
      </div>

      <section className="card tight" aria-label="Workouts per week">
        <div className="row between">
          <h3>Workouts per week</h3>
          <span className="muted-small num">{weeks.filter((w) => w.met).length} of 12 weeks hit the goal</span>
        </div>
        <BarChart
          label="Workouts per week, last 12 weeks"
          goal={goal}
          format={(n) => String(Math.round(n))}
          bars={weeks.map((w, i) => ({ label: wkLabel(w.start), title: wkTitle(w.start, i, weeks.length), value: w.count, current: i === weeks.length - 1 }))}
        />
      </section>

      {hasSteps && (
        <section className="card tight" aria-label="Steps per day">
          <div className="row between">
            <h3>Steps per day</h3>
            <span className="muted-small num">{stepDaysHit} of 30 days at {settings.stepGoal.toLocaleString()}</span>
          </div>
          <BarChart
            label="Steps per day, last 30 days"
            goal={settings.stepGoal}
            unit=" steps"
            bars={steps.map((d, i) => ({
              label: new Date(d.t).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
              title: i === steps.length - 1 ? 'Today' : new Date(d.t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
              value: d.steps,
              current: i === steps.length - 1,
            }))}
          />
        </section>
      )}

      {morning.length > 0 && (
        <section className="card tight row between" aria-label="Morning routine">
          <span>
            <h3>Morning routine</h3>
            <span className="muted-small">No streak to break, just a weekly count</span>
          </span>
          <span className="big-number num">
            {morningsThisWeek(daily)}
            <span className="big-unit">of 7</span>
          </span>
        </section>
      )}

      <BodyStats />

      <section className="card tight cv" aria-label="Consistency">
        <h3>Consistency</h3>
        <Calendar days={days} weeks={16} />
      </section>

      <section className="card tight cv" aria-label="Training volume">
        <div className="row between">
          <h3>{hasVolume ? 'Training volume' : 'Sets per week'}</h3>
          <span className="muted-small">{hasVolume ? `reps × weight, ${settings.units}` : 'last 12 weeks'}</span>
        </div>
        <BarChart
          label={hasVolume ? `Weekly training volume in ${settings.units}` : 'Sets per week'}
          unit={hasVolume ? ` ${settings.units}` : ' sets'}
          bars={volume.map((v, i) => ({ label: wkLabel(v.start), title: wkTitle(v.start, i, volume.length), value: hasVolume ? v.volume : v.sets, current: i === volume.length - 1 }))}
        />
      </section>

      {bests.length > 0 && (
        <section aria-label="Personal bests" className="stack">
          <h3>Personal bests <span className="muted-small">(good form · tap for a chart)</span></h3>
          <div className="list">
            {(allBests ? bests : bests.slice(0, 5)).map((b) => (
              <button key={b.exerciseId} className="list-item" onClick={() => nav(`/progress/exercise/${encodeURIComponent(b.exerciseId)}`)} aria-label={`${b.name} strength chart`}>
                <span style={{ flex: 1 }}>{b.name}</span>
                <strong className="num">
                  {b.reps} reps{b.weight ? ` @ ${b.weight} ${settings.units}` : ''}
                </strong>
                <Icon name="chevron" size={18} />
              </button>
            ))}
          </div>
          {bests.length > 5 && (
            <button className="btn ghost small" onClick={() => setAllBests((v) => !v)}>
              {allBests ? 'Show less' : `Show all ${bests.length}`}
            </button>
          )}
        </section>
      )}

      <section className="card tight" aria-label="Badges">
        <div className="row between">
          <h3>Badges</h3>
          <span className="muted-small num">{earned} of {badges.length}</span>
        </div>
        <div className="badges">
          {badges.map((b) => (
            <div key={b.id} className={'badge' + (b.earned ? '' : ' locked')} aria-label={`${b.name}: ${b.description}${b.earned ? ', earned' : ', not yet'}`}>
              <span className="emoji" aria-hidden="true">{b.icon}</span>
              <span>{b.name}</span>
              <small>{b.description}</small>
            </div>
          ))}
        </div>
      </section>

      {recent.length > 0 && (
        <section aria-label="Recent workouts" className="stack">
          <h3>Recent workouts</h3>
          <div className="list">
            {(allRecent ? recent : recent.slice(0, 4)).map((s) => (
              <button key={s.id} className="list-item" onClick={() => setOpen(s)}>
                <span style={{ flex: 1 }}>
                  <strong>{s.routineName}</strong>
                  <br />
                  <span className="muted-small">
                    {new Date(s.finishedAt!).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
                    {s.exercises.reduce((a, e) => a + e.sets.length, 0)} sets
                  </span>
                </span>
                <Icon name="chevron" size={20} />
              </button>
            ))}
          </div>
          {recent.length > 4 && (
            <button className="btn ghost small" onClick={() => setAllRecent((v) => !v)}>
              {allRecent ? 'Show less' : 'Show more'}
            </button>
          )}
        </section>
      )}

      {open && <SessionSheet session={open} onClose={() => setOpen(null)} />}
    </main>
  );
}

function SessionSheet({ session, onClose }: { session: Session; onClose: () => void }) {
  const del = useStore((s) => s.deleteSession);
  const update = useStore((s) => s.updateSession);
  const units = useStore((s) => s.data.settings.units);
  const [draft, setDraft] = useState(session);

  const setField = (ei: number, si: number, field: 'reps' | 'weight', v: number) => {
    setDraft((d) => ({
      ...d,
      exercises: d.exercises.map((e, x) => (x !== ei ? e : { ...e, sets: e.sets.map((s, y) => (y !== si ? s : { ...s, [field]: v })) })),
    }));
  };
  const removeSet = (ei: number, si: number) =>
    setDraft((d) => ({ ...d, exercises: d.exercises.map((e, x) => (x !== ei ? e : { ...e, sets: e.sets.filter((_, y) => y !== si) })) }));

  const changed = JSON.stringify(draft) !== JSON.stringify(session);

  return (
    <Sheet title={session.routineName} onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>
        {new Date(session.finishedAt!).toLocaleString(undefined, { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
      </p>
      {draft.exercises.map((e, ei) => (
        <div key={ei} className="stack" style={{ gap: 8 }}>
          <h3>{e.name}</h3>
          {e.sets.length === 0 && <span className="muted-small">Skipped</span>}
          {e.sets.map((s, si) => (
            <div key={si} className="row">
              <span className="muted-small num" style={{ width: 44 }}>Set {si + 1}</span>
              <input className="input num" type="number" inputMode="numeric" aria-label={`${e.name} set ${si + 1} reps`} value={s.reps} onChange={(ev) => setField(ei, si, 'reps', Number(ev.target.value) || 0)} style={{ width: 80 }} />
              <span className="muted-small">reps</span>
              <input className="input num" type="number" inputMode="decimal" step="0.5" aria-label={`${e.name} set ${si + 1} weight`} value={s.weight} onChange={(ev) => setField(ei, si, 'weight', Number(ev.target.value) || 0)} style={{ width: 90 }} />
              <span className="muted-small">{units}</span>
              <button className="icon-btn" aria-label={`Remove set ${si + 1}`} onClick={() => removeSet(ei, si)}>
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
        </div>
      ))}
      <button
        className="btn primary"
        disabled={!changed}
        onClick={() => {
          update(draft);
          onClose();
        }}
      >
        Save changes
      </button>
      <button
        className="btn danger outline"
        onClick={() => {
          del(session.id);
          onClose();
        }}
      >
        <Icon name="trash" size={18} /> Delete workout
      </button>
    </Sheet>
  );
}

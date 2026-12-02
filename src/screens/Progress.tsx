import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { recentWeeks, thisWeekCount } from '../domain/week';
import { weekStreak } from '../domain/streak';
import { computeBadges } from '../domain/badges';
import { bestsByExercise } from '../domain/records';
import type { Session } from '../domain/types';
import { WeekDots } from '../components/WeekDots';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';

export default function Progress() {
  const { sessions, settings } = useStore((s) => s.data);
  const goal = settings.weeklyGoal;
  const count = thisWeekCount(sessions);
  const streak = weekStreak(sessions, goal);
  const weeks = useMemo(() => recentWeeks(sessions, goal, 12), [sessions, goal]);
  const badges = useMemo(() => computeBadges(sessions, goal), [sessions, goal]);
  const bests = useMemo(() => bestsByExercise(sessions), [sessions]);
  const recent = useMemo(() => [...sessions].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, 20), [sessions]);
  const [open, setOpen] = useState<Session | null>(null);
  const earned = badges.filter((b) => b.earned).length;

  return (
    <main className="screen">
      <p className="eyebrow">Progress</p>
      <h1>{sessions.length === 0 ? 'Your progress will show up here.' : streak > 0 ? 'You’re building a habit.' : 'Every workout counts.'}</h1>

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

      <section className="card tight" aria-label="Last 12 weeks">
        <div className="row between">
          <h3>Last 12 weeks</h3>
          <span className="muted-small num">{weeks.filter((w) => w.met).length} goal weeks</span>
        </div>
        <div className="weeks-strip">
          {weeks.map((w, k) => (
            <span
              key={w.key}
              className={'wk' + (w.met ? ' met' : w.count > 0 ? ' partial' : '') + (k === weeks.length - 1 ? ' now' : '')}
              title={`Week of ${new Date(w.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${w.count} of ${w.goal}`}
              aria-label={`Week of ${new Date(w.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${w.count} of ${w.goal} workouts`}
              role="img"
            />
          ))}
        </div>
        <div className="row muted-small" style={{ gap: 16 }}>
          <span className="row" style={{ gap: 6 }}><span className="wk" style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--accent)', display: 'inline-block' }} /> Goal met</span>
          <span className="row" style={{ gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--accent-soft)', display: 'inline-block' }} /> Some workouts</span>
        </div>
      </section>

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

      {bests.length > 0 && (
        <section aria-label="Personal bests" className="stack">
          <h3>Personal bests <span className="muted-small">(good form)</span></h3>
          <div className="list">
            {bests.map((b) => (
              <div key={b.exerciseId} className="list-item">
                <span style={{ flex: 1 }}>{b.name}</span>
                <strong className="num">
                  {b.reps} reps{b.weight ? ` @ ${b.weight} ${settings.units}` : ''}
                </strong>
              </div>
            ))}
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section aria-label="Recent workouts" className="stack">
          <h3>Recent workouts</h3>
          <div className="list">
            {recent.map((s) => (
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

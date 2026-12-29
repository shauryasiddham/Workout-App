import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import type { Session } from '../domain/types';
import { Sheet } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { WorkoutReview } from '../components/WorkoutReview';

/** A finished workout, reopened from Progress: same review, plus fixing or deleting it. */
export default function PastWorkout() {
  const { id } = useParams();
  const nav = useNav();
  const session = useStore((s) => s.data.sessions.find((x) => x.id === id));
  const [editing, setEditing] = useState(false);
  if (!session) return <Navigate to="/progress" replace />;
  const sets = session.exercises.reduce((a, e) => a + e.sets.length, 0);
  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost back-link" onClick={() => nav.back('/progress')}>
          <Icon name="back" size={18} /> Progress
        </button>
        <button className="btn small outline" onClick={() => setEditing(true)}>
          Edit sets
        </button>
      </div>
      <header>
        <h1>{session.routineName}</h1>
        <p className="dim" style={{ margin: '4px 0 0' }}>
          {new Date(session.finishedAt!).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} · {sets} set{sets === 1 ? '' : 's'}
        </p>
      </header>
      <WorkoutReview session={session} />
      {editing && <SessionSheet session={session} onClose={() => setEditing(false)} />}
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

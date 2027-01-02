import type { Session } from '../domain/types';
import { uid, useStore } from '../store/store';
import { stretchEntry } from '../domain/restDay';
import { findExercise } from '../domain/library';
import { isStretch } from '../domain/muscles';
import { Icon } from './Icon';
import { Whose } from './People';

/** After a rest-day stretch: short and calm, nothing to beat. */
export function RestDone({ session, onDone }: { session: Session; onDone: () => void }) {
  const kept = useStore((s) => s.data.routines.some((r) => r.id === session.routineId || r.rest));
  const save = useStore((s) => s.saveRoutine);
  const done = session.exercises.filter((e) => e.sets.length);
  const mins = Math.max(1, Math.round(((session.finishedAt ?? session.startedAt) - session.startedAt) / 60_000));
  const canKeep = !kept && session.exercises.every((e) => isStretch(e.exerciseId));
  return (
    <main className="screen full rest-done">
      <span className="mark up big"><Icon name="check" size={32} /></span>
      <Whose />
      <h1>Nicely done.</h1>
      <p className="dim" style={{ margin: 0 }}>
        {done.length} {done.length === 1 ? 'move' : 'moves'} in {mins} minute{mins === 1 ? '' : 's'}. Your rest day is still a rest day: this stays out of your workout count, streak and records.
      </p>
      {done.length > 0 && (
        <section className="card tight" aria-label="What you did">
          <ul className="plan-list">
            {done.map((e, i) => (
              <li key={i}>{e.name.replace(/ \(seconds\)$/, '')}</li>
            ))}
          </ul>
        </section>
      )}
      {canKeep && (
        <button
          className="btn outline"
          onClick={() =>
            save({ id: uid(), name: 'Rest day stretch', rest: true, createdAt: Date.now(), exercises: session.exercises.map((e) => stretchEntry(findExercise(e.exerciseId)!, uid())) })
          }
        >
          Keep this one for every rest day
        </button>
      )}
      <div className="spacer" />
      <button className="btn primary big" onClick={onDone}>
        Done
      </button>
    </main>
  );
}

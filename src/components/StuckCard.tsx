import { dateText } from '../domain/dates';
import { useMemo } from 'react';
import { useStore } from '../store/store';
import { stuckOnes } from '../domain/stuck';
import { plain } from '../domain/review';
import { findExercise } from '../domain/library';

const day = (t: number) => dateText(t, { weekday: 'long', month: 'short', day: 'numeric' });

/** Exercises that have stopped improving, with three ways to get going again. `only` limits it to one workout's exercises. */
export function StuckCard({ only }: { only?: string[] }) {
  const data = useStore((s) => s.data);
  const apply = useStore((s) => s.applyChange);
  const ease = useStore((s) => s.setEasing);
  const show = (id: string) => !only || only.includes(id);
  const rows = useMemo(() => stuckOnes(data), [data]).filter((r) => show(r.exerciseId));
  const name = (id: string) => plain(findExercise(id)?.name ?? data.customExercises.find((c) => c.id === id)?.name ?? id);
  const easing = Object.entries(data.easing).filter(([id, until]) => until > Date.now() && show(id));
  if (!rows.length && !easing.length) return null;
  return (
    <section className="card tight" aria-label="Stuck exercises">
      <h3>{rows.length ? 'Ready for a change' : 'Lighter week'}</h3>
      {rows.length > 0 && (
        <p className="muted-small" style={{ margin: 0 }}>Everyone gets stuck now and then. A small change usually does it. Pick one, or carry on as you are.</p>
      )}
      {rows.map((r) => (
        <div key={r.exerciseId} className="stack" style={{ gap: 8 }}>
          <span>
            <strong>{r.name}</strong>
            <br />
            <span className="muted-small num">
              Around {r.best} for {r.times} workouts
            </span>
          </span>
          <div className="stack fixes">
            <button className="btn small outline" onClick={() => ease(r.exerciseId, r.name, true)}>
              Lighter week: about 10% less for 7 days
            </button>
            {r.fixes.reps && (
              <button className="btn small outline num" onClick={() => apply(r.routineId, r.exerciseId, r.fixes.reps!.change)}>
                {r.fixes.reps.label}
              </button>
            )}
            {r.fixes.swap && (
              <button className="btn small outline" onClick={() => apply(r.routineId, r.exerciseId, { kind: 'swap', to: r.fixes.swap! })}>
                Try {plain(r.fixes.swap.name)} instead
              </button>
            )}
          </div>
        </div>
      ))}
      {easing.map(([id, until]) => (
        <div key={id} className="row between">
          <span>
            <strong>{name(id)}</strong>
            <br />
            <span className="muted-small">Lighter week until {day(until)}, then back to normal by itself</span>
          </span>
          <button className="btn small ghost" onClick={() => ease(id, name(id), false)}>
            End now
          </button>
        </div>
      ))}
    </section>
  );
}

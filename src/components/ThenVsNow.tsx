import { dateText } from '../domain/dates';
import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import { thenVsNow } from '../domain/compare';

/** The last 30 days next to the same stretch 1 or 3 months ago. */
export function ThenVsNow() {
  const sessions = useStore((s) => s.data.sessions);
  const { levelKg, units } = useStore((s) => s.data.settings);
  const [months, setMonths] = useState<1 | 3>(1);
  const [all, setAll] = useState(false);
  const c = useMemo(() => thenVsNow(sessions, months, levelKg, units), [sessions, months, levelKg, units]);
  if (!sessions.length) return null;
  return (
    <section className="card tight" aria-label="Then vs now">
      <h3>Then vs now</h3>
      <div className="segmented" role="group" aria-label="Compare with">
        {([1, 3] as const).map((m) => (
          <button key={m} aria-pressed={months === m} onClick={() => setMonths(m)}>
            {m === 1 ? '1 month ago' : '3 months ago'}
          </button>
        ))}
      </div>
      {!c.ready ? (
        <p className="muted-small" style={{ margin: 0 }}>
          Not enough history yet. Ready around {dateText(c.readyAt ?? Date.now(), { month: 'long', day: 'numeric' })}. Every workout until then makes it better.
        </p>
      ) : c.empty ? (
        <p className="muted-small" style={{ margin: 0 }}>There were no workouts in one of those two months, so there’s nothing to compare.</p>
      ) : (
        <>
          <div className="vs-row">
            <span>Workouts a week</span>
            <span className="num dim">{c.perWeek.then}</span>
            <span aria-hidden="true">→</span>
            <strong className="num">{c.perWeek.now}</strong>
          </div>
          {(all ? c.exercises : c.exercises.slice(0, 5)).map((e) => (
            <div key={e.exerciseId} className="vs-row">
              <span>{e.name}</span>
              <span className="num dim">{e.then}</span>
              <span aria-hidden="true">→</span>
              <strong className={'num' + (e.better ? ' better' : '')}>{e.now}</strong>
            </div>
          ))}
          {c.exercises.length > 5 && (
            <button className="btn ghost small" onClick={() => setAll((v) => !v)}>
              {all ? 'Show less' : `Show all ${c.exercises.length}`}
            </button>
          )}
          <p className="muted-small num" style={{ margin: 0 }}>
            {c.exercises.length === 0
              ? 'You’ve switched exercises since then, so there’s no best to compare yet.'
              : c.improved
                ? `Better on ${c.improved} of ${c.exercises.length} exercise${c.exercises.length === 1 ? '' : 's'}. Best clean set, last 30 days.`
                : 'Holding steady. Keeping your strength counts too.'}
          </p>
        </>
      )}
    </section>
  );
}

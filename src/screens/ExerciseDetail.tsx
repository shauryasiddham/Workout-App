import { dateText } from '../domain/dates';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import { exerciseSeries } from '../domain/records';
import { findExercise } from '../domain/library';
import { LineChart } from '../components/charts/LineChart';
import { Steps } from '../components/Steps';
import { ExerciseInfo } from '../components/ExerciseInfo';
import { Icon } from '../components/Icon';

type Metric = 'heaviest' | 'bestReps' | 'estMax';

export default function ExerciseDetail() {
  const { id = '' } = useParams();
  const nav = useNav();
  const sessions = useStore((s) => s.data.sessions);
  const custom = useStore((s) => s.data.customExercises);
  const units = useStore((s) => s.data.settings.units);
  const series = useMemo(() => exerciseSeries(sessions, id), [sessions, id]);
  const def = findExercise(id) ?? custom.find((c) => c.id === id);
  const name = def?.name ?? sessions.flatMap((s) => s.exercises).find((e) => e.exerciseId === id)?.name ?? 'Exercise';
  const timed = def?.kind === 'time';
  const weighted = series.some((p) => p.heaviest > 0);
  const [metric, setMetric] = useState<Metric>(weighted ? 'estMax' : 'bestReps');

  const options: { id: Metric; label: string }[] = weighted
    ? [
        { id: 'estMax', label: 'Estimated max' },
        { id: 'heaviest', label: 'Heaviest' },
        { id: 'bestReps', label: timed ? 'Longest' : 'Best reps' },
      ]
    : [{ id: 'bestReps', label: timed ? 'Longest hold' : 'Best reps' }];
  const m = options.some((o) => o.id === metric) ? metric : options[0].id;
  const unit = m === 'bestReps' ? (timed ? ' s' : ' reps') : ` ${units}`;
  const points = series.map((p) => ({ x: p.at, y: p[m] }));
  const best = points.length ? Math.max(...points.map((p) => p.y)) : 0;
  const first = points[0]?.y ?? 0;
  const lastV = points[points.length - 1]?.y ?? 0;
  const change = lastV - first;

  const recent = [...sessions]
    .filter((s) => s.finishedAt && s.exercises.some((e) => e.exerciseId === id && e.sets.length))
    .sort((a, b) => b.finishedAt! - a.finishedAt!)
    .slice(0, 10);

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav.back('/progress')}>
          <Icon name="back" size={20} /> Back
        </button>
      </div>
      <h1>{name}</h1>

      {options.length > 1 && (
        <div className="segmented" role="group" aria-label="Measure">
          {options.map((o) => (
            <button key={o.id} aria-pressed={m === o.id} onClick={() => setMetric(o.id)}>
              {o.label}
            </button>
          ))}
        </div>
      )}

      <div className="stat-grid">
        <div className="stat">
          <span className="label">Best</span>
          <span className="big-number num">
            {+best.toFixed(1)}
            <span className="big-unit">{unit.trim()}</span>
          </span>
        </div>
        <div className="stat">
          <span className="label">Since first time</span>
          <span className="big-number num">
            {change > 0 ? '+' : ''}
            {+change.toFixed(1)}
            <span className="big-unit">{unit.trim()}</span>
          </span>
        </div>
      </div>

      <Steps first={1}>
      <section className="card tight" aria-label="Strength over time">
        <h3>{options.find((o) => o.id === m)?.label} over time</h3>
        {points.length >= 2 ? (
          <LineChart points={points} unit={unit} label={`${name}: ${options.find((o) => o.id === m)?.label} over time`} />
        ) : (
          <p className="muted-small" style={{ margin: 0 }}>
            Do this exercise a couple more times and your trend line will appear here.
          </p>
        )}
        {m === 'estMax' && <p className="muted-small" style={{ margin: 0 }}>Estimated one-rep max from your good-form sets. It’s a guide, not a target.</p>}
      </section>

      <section className="card tight" aria-label="About this exercise">
        <ExerciseInfo id={id} />
      </section>

      {recent.length > 0 && (
        <section className="stack" aria-label="History">
          <h3>History</h3>
          <div className="list">
            {recent.map((s) => {
              const sets = s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets);
              return (
                <div key={s.id} className="list-item">
                  <span style={{ flex: 1 }}>
                    {dateText(s.finishedAt!, { weekday: 'short', month: 'short', day: 'numeric' })}
                    <br />
                    <span className="muted-small num">{sets.map((x) => (x.weight ? `${x.reps}×${x.weight}` : timed ? `${x.reps}s` : x.reps)).join(', ')}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
      </Steps>
    </main>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { BarChart } from './charts/BarChart';
import { LineChart } from './charts/LineChart';
import { ageFrom, currentWeight, hrZones, maxHr, toDisplayWeight, weeklyCalories, weightSeries, weightTrend } from '../domain/body';
import { WeightSheet } from './WeightSheet';

/** Private estimates from your age and weight. Neutral wording, no targets or comparisons. */
export function BodyStats() {
  const nav = useNavigate();
  const body = useStore((s) => s.data.body);
  const sessions = useStore((s) => s.data.sessions);
  const daily = useStore((s) => s.data.daily);
  const morning = useStore((s) => s.data.morning);
  const units = useStore((s) => s.data.settings.units);
  const [weighing, setWeighing] = useState(false);
  const kg = currentWeight(body);
  const age = ageFrom(body.birthYear);

  const cal = useMemo(
    () => (kg ? weeklyCalories({ sessions, daily, morning }, kg, 8) : []),
    [kg, sessions, daily, morning],
  );
  const series = useMemo(() => weightSeries(body).map((p) => ({ x: p.x, y: toDisplayWeight(p.y, units) })), [body, units]);
  const zones = useMemo(() => (age ? hrZones(age) : []), [age]);

  if (!kg && !age) {
    return (
      <section className="card tight" aria-label="Body and effort">
        <h3>Body &amp; effort</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Add your age and weight in Settings for calorie estimates, heart-rate zones and a private weight trend. Optional, and it never leaves this phone.
        </p>
        <button className="btn outline" onClick={() => nav('/settings#you')}>
          Add in Settings
        </button>
      </section>
    );
  }

  const week = cal[cal.length - 1];
  return (
    <>
      {kg && week && (
        <section className="card tight" aria-label="Estimated calories">
          <div className="row between">
            <h3>Calories burned</h3>
            <span className="muted-small">≈ estimate</span>
          </div>
          <div className="kcal-row">
            <span className="big-number num">
              {week.total.toLocaleString()}
              <span className="big-unit">kcal this week</span>
            </span>
          </div>
          <div className="kcal-split muted-small num">
            <span>Workouts ≈ {week.workouts.toLocaleString()}</span>
            <span>Morning ≈ {week.morning.toLocaleString()}</span>
            <span>Steps ≈ {week.steps.toLocaleString()}</span>
          </div>
          <BarChart
            label="Estimated calories per week, last 8 weeks"
            unit=" kcal"
            bars={cal.map((w, i) => ({
              label: new Date(w.start).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
              title: i === cal.length - 1 ? 'This week' : `Week of ${new Date(w.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
              value: w.total,
              current: i === cal.length - 1,
            }))}
          />
        </section>
      )}

      {kg && (
        <section className="card tight" aria-label="Weight trend">
          <div className="row between">
            <h3>Weight</h3>
            <button className="btn small outline" onClick={() => setWeighing(true)}>
              Log weight
            </button>
          </div>
          <span className="muted-small">{weightTrend(body, units)}</span>
          {series.length >= 2 && <LineChart label={`Your weight over time, ${units}`} unit={` ${units}`} points={series} format={(n) => String(Math.round(n * 10) / 10)} />}
        </section>
      )}

      {age && (
        <section className="card tight" aria-label="Heart-rate zones">
          <div className="row between">
            <h3>Heart-rate zones</h3>
            <span className="muted-small num">max ≈ {maxHr(age)} bpm</span>
          </div>
          <table className="zones">
            <tbody>
              {zones.map((z) => (
                <tr key={z.zone}>
                  <th scope="row">
                    <span className={`zone-dot z${z.zone}`} aria-hidden="true" />
                    {z.zone} · {z.name}
                  </th>
                  <td className="num">
                    {z.lo}–{z.hi}
                  </td>
                  <td className="muted-small">{z.feel}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="muted-small">Based on age {age}. A rough guide; how it feels matters most.</span>
        </section>
      )}
      {weighing && <WeightSheet onClose={() => setWeighing(false)} />}
    </>
  );
}

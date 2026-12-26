import { useEffect, useMemo } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { weekReport } from '../domain/report';
import { focusWeek, hasWeek, nextWeek } from '../domain/weekly';
import { addDays, weekKey, weekStart } from '../domain/week';
import { BodyMap } from '../components/BodyMap';
import { EatingLook } from '../components/EatingLook';
import { WeekDots } from '../components/WeekDots';
import { Icon } from '../components/Icon';

const short = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** One week, looked back on. */
export default function Week() {
  const { key = '' } = useParams();
  const nav = useNavigate();
  const data = useStore((s) => s.data);
  const open = useStore((s) => s.openReport);
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(key);
  const start = m ? weekStart(new Date(+m[1], +m[2] - 1, +m[3]).getTime()) : 0;
  const now = Date.now();
  const ok = !!m && weekKey(start) === key && start <= now;
  const r = useMemo(() => (ok ? weekReport(data, start) : null), [ok, start, data]);
  const over = nextWeek(start) <= now;
  // from Sunday on it counts as read; before that it's just a peek
  const read = ok && (over || new Date(now).getDay() === 0);
  const latest = ok && start >= weekStart(addDays(now, -7));
  useEffect(() => {
    if (r && read && latest) open(key, { week: focusWeek(start), text: r.focus });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!r) return <Navigate to="/progress" replace />;
  const empty = !hasWeek(data, start);
  const focus = data.focus?.week === focusWeek(start) ? data.focus.text : r.focus;
  const facts = [
    r.steps && { label: 'Steps', big: r.steps.average.toLocaleString(), unit: 'avg', note: `Goal reached on ${r.steps.goalDays} day${r.steps.goalDays === 1 ? '' : 's'}` },
    r.mornings !== null && { label: 'Mornings', big: String(r.mornings), unit: r.mornings === 1 ? 'routine' : 'routines', note: 'Any number is a good number' },
  ].filter(Boolean) as { label: string; big: string; unit: string; note: string }[];

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost back-link" onClick={() => nav(-1)}>
          <Icon name="back" size={18} /> Back
        </button>
      </div>
      <header>
        <p className="eyebrow num">
          {short(start)} – {short(addDays(start, 6))}
        </p>
        <h1>{over ? 'Your week' : 'Your week so far'}</h1>
      </header>

      {empty ? (
        <p className="dim">Nothing logged this week. That’s fine. The next one starts fresh.</p>
      ) : (
        <>
          <section className="card hero" aria-label="Biggest win">
            <p className="eyebrow" style={{ color: 'var(--accent)' }}>Biggest win</p>
            <h2>{r.win}</h2>
          </section>

          <section className="card tight" aria-label="Workouts">
            <div className="row between">
              <h3>Workouts</h3>
              <WeekDots count={r.workouts} goal={r.goal} />
            </div>
            {r.workouts ? (
              <div className="sum-row">
                <span><strong className="num">{r.workouts}</strong> of {r.goal}</span>
                <span><strong className="num">{r.sets}</strong> sets</span>
                <span><strong className="num">{r.minutes}</strong> min</span>
                {r.targets.of > 0 && (
                  <span>
                    <strong className="num">{r.targets.hit}</strong> of {r.targets.of} targets hit
                  </span>
                )}
              </div>
            ) : (
              <p className="muted-small" style={{ margin: 0 }}>No workouts this week. Rest is part of it too.</p>
            )}
            {r.bests.length > 0 && (
              <>
                <span className="label">New bests</span>
                <ul className="ticks">
                  {r.bests.slice(0, 5).map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {r.workouts > 0 && (
            <section className="card tight" aria-label="Muscles worked">
              <h3>What you worked</h3>
              <BodyMap sessions={r.sessions} days={7} />
            </section>
          )}

          {facts.length > 0 && (
            <div className="stat-grid" style={facts.length === 1 ? { gridTemplateColumns: '1fr' } : undefined}>
              {facts.map((f) => (
                <div key={f.label} className="stat">
                  <span className="label">{f.label}</span>
                  <span className="big-number num">
                    {f.big}
                    <span className="big-unit">{f.unit}</span>
                  </span>
                  <span className="muted-small">{f.note}</span>
                </div>
              ))}
            </div>
          )}

          {r.eating && (
            <section className="card tight" aria-label="Food">
              <h3>Food</h3>
              <EatingLook e={r.eating} over={over} />
            </section>
          )}
        </>
      )}

      <section className="card tight coach-card" aria-label="One focus">
        <p className="eyebrow" style={{ color: 'var(--accent)' }}>One focus for {over && !latest ? 'the week after' : over ? 'this week' : 'next week'}</p>
        <h2 style={{ fontSize: 18 }}>{focus}</h2>
      </section>
      <button className="btn primary big" onClick={() => nav('/')}>
        Done
      </button>
    </main>
  );
}

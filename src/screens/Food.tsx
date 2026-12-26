import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { addDays, dayKey, daysOfWeek, weekStart, weeksBefore } from '../domain/week';
import { eatingWeek } from '../domain/eating';
import { DayFood } from '../components/DayFood';
import { EatingLook } from '../components/EatingLook';
import { Icon } from '../components/Icon';

const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const short = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Everything you've eaten, day by day, and a look back at each week. */
export default function Food() {
  const nav = useNavigate();
  const data = useStore((s) => s.data);
  const now = Date.now();
  const today = dayKey(now);
  const yesterday = dayKey(addDays(now, -1));
  const [back, setBack] = useState(0);
  const start = weeksBefore(now, back);
  const look = useMemo(() => eatingWeek(data, start), [data.meals, data.daily, data.sessions, data.settings, start]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = daysOfWeek(start).filter((k) => k < today);
  // on a Monday, yesterday belongs to last week but is the day you're most likely to add to
  if (back === 0 && !days.includes(yesterday)) days.push(yesterday);
  days.sort().reverse();
  const first = Math.min(...data.meals.map((m) => dateOf(m.day).getTime()), now);
  const canGoBack = start > weekStart(first) || back < 4;

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost back-link" onClick={() => nav('/')}>
          <Icon name="back" size={18} /> Today
        </button>
      </div>
      <h1>Food</h1>

      {back === 0 && (
        <section className="card tight" aria-label="Today">
          <h3>Today</h3>
          <DayFood day={today} empty="Nothing here yet. Type it like you’d say it: “dal, rice and salad”." />
        </section>
      )}

      <section className="card tight" aria-label="Your week in food">
        <div className="row between">
          <button className="icon-btn" aria-label="Week before" disabled={!canGoBack} onClick={() => setBack((b) => b + 1)}>
            <Icon name="back" size={18} />
          </button>
          <h3 style={{ textAlign: 'center' }}>
            {back === 0 ? 'This week' : back === 1 ? 'Last week' : 'Week'}
            <br />
            <span className="muted-small num">
              {short(start)} – {short(addDays(start, 6))}
            </span>
          </h3>
          <button className="icon-btn" aria-label="Week after" disabled={back === 0} onClick={() => setBack((b) => b - 1)}>
            <Icon name="chevron" size={18} />
          </button>
        </div>
        <EatingLook e={look} over={back > 0} />
      </section>

      {days.length > 0 && <h3>{back === 0 ? 'Earlier' : 'Day by day'}</h3>}
      {days.map((k) => (
        <section key={k} className="card tight" aria-label={k === yesterday ? 'Yesterday' : dateOf(k).toLocaleDateString(undefined, { weekday: 'long' })}>
          <h3>
            {k === yesterday ? 'Yesterday' : dateOf(k).toLocaleDateString(undefined, { weekday: 'long' })}{' '}
            <span className="muted-small">{short(dateOf(k).getTime())}</span>
          </h3>
          <DayFood day={k} />
        </section>
      ))}
    </main>
  );
}

import { dateText } from '../../domain/dates';
import { useState } from 'react';
import { dayKey } from '../../domain/week';
import { useWidth } from './useWidth';

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

/** Consistency calendar: one square per day for the last `weeks` weeks (Mon–Sun columns). */
export function Calendar({ days, easy, weeks = 16, now = Date.now() }: { days: Map<string, number>; /** days with a rest-day stretch */ easy?: ReadonlySet<string>; weeks?: number; now?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<{ key: string; t: number; n: number; cx: number } | null>(null);
  const labelW = 30;
  const gap = 3;
  const cell = Math.max(10, Math.min(22, Math.floor((w - labelW) / weeks) - gap));
  const height = 16 + 7 * (cell + gap);

  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(today.getDate() - dow - 7 * (weeks - 1));

  const cells: { t: number; key: string; n: number; c: number; r: number; future: boolean }[] = [];
  const months: { c: number; label: string }[] = [];
  let trained = 0;
  for (let c = 0; c < weeks; c++)
    for (let r = 0; r < 7; r++) {
      const d = new Date(start);
      d.setDate(start.getDate() + c * 7 + r);
      const key = dayKey(d.getTime());
      const n = days.get(key) ?? 0;
      const future = d.getTime() > today.getTime();
      if (n && !future) trained++;
      cells.push({ t: d.getTime(), key, n, c, r, future });
      if (r === 0 && (d.getDate() <= 7 || c === 0)) months.push({ c, label: dateText(d, { month: 'short' }) });
    }

  const fmt = (t: number) => dateText(t, { weekday: 'short', month: 'short', day: 'numeric' });
  const label = `Consistency calendar: trained on ${trained} of the last ${weeks * 7} days`;

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setActive(null)}>
      <svg width={w} height={height} role="img" aria-label={label}>
        {months.map((m, i) => (
          <text key={i} x={labelW + m.c * (cell + gap)} y={10} className="axis">
            {m.label}
          </text>
        ))}
        {DAY_LABELS.map((l, r) =>
          l ? (
            <text key={r} x={0} y={16 + r * (cell + gap) + cell * 0.8} className="axis">
              {l}
            </text>
          ) : null,
        )}
        {cells.map((d) => {
          const cx = labelW + d.c * (cell + gap);
          return (
            <rect
              key={d.key}
              x={cx}
              y={16 + d.r * (cell + gap)}
              width={cell}
              height={cell}
              rx={3}
              className={'cal' + (d.future ? ' future' : d.n >= 2 ? ' l2' : d.n === 1 ? ' l1' : '') + (d.key === dayKey(now) ? ' today' : '') + (active?.key === d.key ? ' active' : '')}
              onMouseEnter={() => !d.future && setActive({ key: d.key, t: d.t, n: d.n, cx: cx + cell / 2 })}
              onClick={() => !d.future && setActive(active?.key === d.key ? null : { key: d.key, t: d.t, n: d.n, cx: cx + cell / 2 })}
            />
          );
        })}
        {cells.map((d) =>
          easy?.has(d.key) && !d.n && !d.future ? <circle key={`e-${d.key}`} className="cal-easy" cx={labelW + d.c * (cell + gap) + cell / 2} cy={16 + d.r * (cell + gap) + cell / 2} r={cell / 5} /> : null,
        )}
      </svg>
      {active && (
        <div className="tip" style={{ left: Math.min(Math.max(active.cx, 70), w - 70) }} role="status">
          <span className="muted-small">{fmt(active.t)}</span>
          <strong>{active.n ? `${active.n} workout${active.n > 1 ? 's' : ''}` : easy?.has(active.key) ? 'Rest day, stretched' : 'Rest day'}</strong>
        </div>
      )}
      <div className="row muted-small" style={{ gap: 6, justifyContent: 'flex-end' }}>
        {!!easy?.size && (
          <>
            <svg width={12} height={12} aria-hidden="true">
              <rect width={12} height={12} rx={3} className="cal" />
              <circle className="cal-easy" cx={6} cy={6} r={2.6} />
            </svg>
            <span style={{ marginRight: 8 }}>Stretch</span>
          </>
        )}
        <span>Rest</span>
        <svg width={52} height={12} aria-hidden="true">
          <rect x={0} width={12} height={12} rx={3} className="cal" />
          <rect x={18} width={12} height={12} rx={3} className="cal l1" />
          <rect x={36} width={12} height={12} rx={3} className="cal l2" />
        </svg>
        <span>2+ workouts</span>
      </div>
    </div>
  );
}

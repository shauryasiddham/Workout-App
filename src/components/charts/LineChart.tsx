import { dateText } from '../../domain/dates';
import { useState } from 'react';
import { compact, niceMax, useWidth } from './useWidth';

export interface Pt {
  x: number; // timestamp
  y: number;
}

const fmtDate = (t: number) => dateText(t, { month: 'short', day: 'numeric' });

/** Single-series line over time: 2px line, 8px markers, crosshair + tooltip on tap/hover. */
export function LineChart({ points, unit = '', height = 180, label, format = compact }: { points: Pt[]; unit?: string; height?: number; label: string; format?: (n: number) => string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const padL = 36;
  const padR = 10;
  const padB = 22;
  const padT = 12;
  const plotW = w - padL - padR;
  const plotH = height - padB - padT;
  const ys = points.map((p) => p.y);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const min = lo === hi ? Math.max(0, lo - 1) : Math.max(0, lo - (hi - lo) * 0.15);
  const max = min + niceMax(Math.max(1, hi - min) * 1.1);
  const x0 = points[0]?.x ?? 0;
  const x1 = points[points.length - 1]?.x ?? 1;
  const x = (t: number) => padL + (x1 === x0 ? plotW / 2 : ((t - x0) / (x1 - x0)) * plotW);
  const y = (v: number) => padT + plotH - ((v - min) / (max - min)) * plotH;
  const ticks = [min, (min + max) / 2, max];
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const a = active !== null ? points[active] : null;

  const nearest = (clientX: number, el: SVGSVGElement) => {
    const box = el.getBoundingClientRect();
    const px = ((clientX - box.left) * w) / (box.width || w); // correct at any text size
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.x) - px) < Math.abs(x(points[best].x) - px)) best = i;
    });
    setActive(best);
  };

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setActive(null)}>
      <svg
        width={w}
        height={height}
        role="img"
        aria-label={label}
        onMouseMove={(e) => nearest(e.clientX, e.currentTarget)}
        onClick={(e) => nearest(e.clientX, e.currentTarget)}
        style={{ touchAction: 'pan-y' }}
      >
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} className="grid" />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="axis">
              {format(t)}
            </text>
          </g>
        ))}
        {points.length > 0 && (
          <>
            <text x={padL} y={height - 6} className="axis">
              {fmtDate(x0)}
            </text>
            {points.length > 1 && (
              <text x={w - padR} y={height - 6} textAnchor="end" className="axis">
                {fmtDate(x1)}
              </text>
            )}
          </>
        )}
        {a && <line x1={x(a.x)} x2={x(a.x)} y1={padT} y2={padT + plotH} className="crosshair" />}
        <path d={d} className="line" />
        {points.map((p, i) =>
          // Markers on every point only when sparse; otherwise just the latest and the one you tap.
          points.length <= 12 || i === active || i === points.length - 1 ? (
            <circle key={i} cx={x(p.x)} cy={y(p.y)} r={active === i ? 5.5 : 4} className={'dot' + (active === i ? ' active' : '')} />
          ) : null,
        )}
      </svg>
      {a && (
        <div className="tip" style={{ left: Math.min(Math.max(x(a.x), 70), w - 70) }} role="status">
          <span className="muted-small">{fmtDate(a.x)}</span>
          <strong className="num">
            {format(a.y)}
            {unit}
          </strong>
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={i}>
              <th>{fmtDate(p.x)}</th>
              <td>
                {format(p.y)}
                {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

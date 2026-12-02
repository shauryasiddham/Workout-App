import { useState } from 'react';
import { compact, niceMax, useWidth } from './useWidth';

export interface Bar {
  label: string; // axis label (short)
  title: string; // tooltip / table label (long)
  value: number;
  current?: boolean;
}

/**
 * Single-series bar chart. Thin bars with rounded tops anchored to the baseline,
 * recessive grid, optional dashed goal line, tap/hover tooltip, and a hidden table for screen readers.
 */
export function BarChart({ bars, goal, format = compact, unit = '', height = 160, label }: { bars: Bar[]; goal?: number; format?: (n: number) => string; unit?: string; height?: number; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const padL = 34;
  const padB = 22;
  const padT = 8;
  const plotW = w - padL;
  const plotH = height - padB - padT;
  const max = niceMax(Math.max(...bars.map((b) => b.value), goal ?? 0));
  const ticks = [0, max / 2, max];
  const slot = plotW / bars.length;
  const bw = Math.max(4, Math.min(28, slot - 6));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const a = active !== null ? bars[active] : null;
  const step = Math.ceil(bars.length / 5);

  return (
    <div className="chart" ref={ref} onMouseLeave={() => setActive(null)}>
      <svg width={w} height={height} role="img" aria-label={label}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w} y1={y(t)} y2={y(t)} className="grid" />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="axis">
              {format(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = padL + i * slot + (slot - bw) / 2;
          const h = Math.max(0, plotH - (y(b.value) - padT));
          const r = Math.min(4, bw / 2, h);
          const top = y(b.value);
          const base = padT + plotH;
          return (
            <g key={i}>
              {h > 0 && (
                <path
                  className={'bar' + (b.current ? ' current' : '') + (active === i ? ' active' : '')}
                  d={`M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z`}
                />
              )}
              {((i % step === 0 && bars.length - 1 - i >= step) || i === bars.length - 1) && (
                <text x={x + bw / 2} y={height - 6} textAnchor="middle" className="axis">
                  {b.label}
                </text>
              )}
              <rect
                x={padL + i * slot}
                y={0}
                width={slot}
                height={height - padB}
                fill="transparent"
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive(active === i ? null : i)}
              />
            </g>
          );
        })}
        {goal !== undefined && goal > 0 && (
          <g>
            <line x1={padL} x2={w} y1={y(goal)} y2={y(goal)} className="goal-line" />
            <text x={w - 2} y={y(goal) - 5} textAnchor="end" className="axis strong">
              Goal {format(goal)}
            </text>
          </g>
        )}
      </svg>
      {a && (
        <div className="tip" style={{ left: Math.min(Math.max(padL + active! * slot + slot / 2, 70), w - 70) }} role="status">
          <span className="muted-small">{a.title}</span>
          <strong className="num">
            {format(a.value)}
            {unit}
          </strong>
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {bars.map((b, i) => (
            <tr key={i}>
              <th>{b.title}</th>
              <td>
                {format(b.value)}
                {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

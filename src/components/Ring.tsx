import type { ReactNode } from 'react';
import { useGrow } from '../motion';
import { Icon } from './Icon';

/** Progress ring in the accent colour. Shows a check when complete. */
export function Ring({ value, id, size = 84, stroke = 8, done, children, muted }: { value: number; id?: string; size?: number; stroke?: number; done?: boolean; muted?: boolean; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, useGrow(value, id)));
  return (
    <span className={'ring' + (done ? ' done' : '') + (muted ? ' muted' : '')} style={{ width: size }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className={'ring-fill' + (id ? '' : ' live') + (v <= 0 ? ' none' : '')}
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ring-center">{done ? <Icon name="check" size={Math.round(size * 0.34)} stroke={2.8} /> : children}</span>
    </span>
  );
}

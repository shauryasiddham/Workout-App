import { useRef } from 'react';
import { useCount, useGrow } from '../motion';

/** Progress bar (0–1). With an id it fills from where it was last time; `live` follows a running clock exactly. */
export function Bar({ value, id, live }: { value: number; id?: string; live?: boolean }) {
  const v = Math.max(0, Math.min(1, useGrow(value, id) || 0));
  return (
    <span className="bar" aria-hidden="true">
      <span style={{ transform: `translateX(${(v - 1) * 100}%)`, transition: live ? 'none' : undefined }} />
    </span>
  );
}

const whole = (n: number) => n.toLocaleString();

/** A number that counts to its value from the last one you saw. */
export function Count({ value, id, format = whole }: { value: number; id: string; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useCount(ref, value, format, id);
  return <span ref={ref}>{format(value)}</span>;
}

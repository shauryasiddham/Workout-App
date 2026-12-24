import { memo, useEffect, useState } from 'react';
import { Icon } from './Icon';

export const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const fmtRest = (s: number) => (s === 0 ? 'Off' : s < 60 || s % 60 ? (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`) : `${s / 60}m`);

/** −30 / −15 / +15 / +30 for any countdown. Time never drops below 5 seconds. */
export function AdjustButtons({ left, onAdjust }: { left: number; onAdjust: (deltaSeconds: number) => void }) {
  return (
    <div className="adjust-4">
      {[-30, -15, 15, 30].map((d) => (
        <button key={d} className="chip-btn num" onClick={() => onAdjust(d)} disabled={d < 0 && left <= 5} aria-label={`${Math.abs(d)} seconds ${d < 0 ? 'less' : 'more'}`}>
          {d < 0 ? '−' : '+'}
          {Math.abs(d)}s
        </button>
      ))}
    </div>
  );
}

/** Move a countdown's end by `d` seconds, leaving at least 5. */
export const shiftEnd = (end: number, d: number, now = Date.now()) => Math.max(now + 5000, end + d * 1000);

/**
 * Rest countdown between sets. Owns its own ticker so only this panel re-renders each tick.
 * `length` is the rest you'd get now (after any adjusting); `saved` is what this exercise normally uses.
 */
export const RestPanel = memo(function RestPanel({
  end,
  length,
  saved,
  onAdjust,
  onDone,
  onSave,
}: {
  end: number;
  length: number;
  saved: number;
  onAdjust: (deltaSeconds: number) => void;
  onDone: () => void;
  onSave: (seconds: number) => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= end) {
        clearInterval(t);
        try {
          navigator.vibrate?.(200);
        } catch {
          /* no vibration */
        }
        onDone();
      }
    }, 250);
    return () => clearInterval(t);
  }, [end, onDone]);

  const left = Math.max(0, Math.ceil((end - now) / 1000));
  return (
    <div className="rest" role="timer" aria-live="off" aria-label="Rest timer">
      <div className="rest-top">
        <span className="row" style={{ gap: 8 }}>
          <Icon name="timer" size={20} />
          <span>
            Rest <strong className="num rest-clock">{fmtClock(left)}</strong>
          </span>
        </span>
        <button className="btn small ghost" onClick={onDone}>
          Skip rest
        </button>
      </div>
      <div className="rest-adjust" role="group" aria-label="Change rest">
        <AdjustButtons left={left} onAdjust={onAdjust} />
        {length !== saved && length > 0 && (
          <button className="link-btn" onClick={() => onSave(length)}>
            Always rest {fmtRest(length)} here
          </button>
        )}
      </div>
    </div>
  );
});

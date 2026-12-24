import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { AdjustButtons, shiftEnd } from './RestPanel';

/** Big countdown for holds. Logs the set by itself when time is up; Stop logs what you held. */
export function Timer({ seconds, onDone }: { seconds: number; onDone: (held: number) => void }) {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const startedAt = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!endAt) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= endAt) {
        setEndAt(null);
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {}
        done.current(Math.max(1, Math.round((endAt - startedAt.current) / 1000)));
      }
    }, 100);
    return () => clearInterval(t);
  }, [endAt]);

  if (!endAt) {
    return (
      <button
        className="btn outline big num"
        onClick={() => {
          const n = Date.now();
          startedAt.current = n;
          setNow(n);
          setEndAt(n + seconds * 1000);
        }}
      >
        <Icon name="timer" /> Start {seconds} s timer
      </button>
    );
  }

  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  const pct = (now - startedAt.current) / Math.max(1, endAt - startedAt.current);
  return (
    <div className="card tight timer" role="timer" aria-label={`${left} seconds left`}>
      <span className="big-number num timer-count" aria-hidden="true">
        {left}
      </span>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, pct * 100)}%`, transition: 'none' }} />
      </div>
      <AdjustButtons left={left} onAdjust={(d) => setEndAt((e) => (e ? shiftEnd(e, d) : e))} />
      <button
        className="btn small ghost"
        onClick={() => {
          setEndAt(null);
          const held = Math.round((Date.now() - startedAt.current) / 1000);
          if (held > 0) done.current(held);
        }}
      >
        Stop and log {Math.max(0, Math.round((now - startedAt.current) / 1000))} s
      </button>
    </div>
  );
}

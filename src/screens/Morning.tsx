import { useEffect, useRef, useState } from 'react';
import { useFlip } from '../motion';
import { useNav } from '../nav';
import { uid, useStore } from '../store/store';
import { MORNING_SUGGESTIONS, morningMinutes } from '../domain/morning';
import type { MorningMove } from '../domain/types';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Bar';
import { Ring } from '../components/Ring';
import { Celebration } from '../components/Celebration';
import { NumberInput } from '../components/NumberInput';
import { useTraining } from '../wakeLock';
import { LIBRARY } from '../domain/library';
import { MUSCLE_NAMES, stretchOf } from '../domain/muscles';
import { MiniBody } from '../components/body/MiniBody';
import { Sheet } from '../components/Sheet';
import { buzz } from '../haptics';
import { dayKey } from '../domain/week';
import { morningsThisWeek } from '../domain/daily';

/** Morning mobility: build your list, then run it guided one move at a time. */
export default function Morning() {
  const moves = useStore((s) => s.data.morning);
  const [mode, setMode] = useState<'list' | 'run' | 'done'>('list');
  if (mode === 'run' && moves.length) return <Guided moves={moves} onDone={() => setMode('done')} onStop={() => setMode('list')} />;
  if (mode === 'done') return <Finished />;
  return <MoveList onStart={() => setMode('run')} />;
}

function MoveList({ onStart }: { onStart: () => void }) {
  const nav = useNav();
  const moves = useStore((s) => s.data.morning);
  const save = useStore((s) => s.saveMorning);
  const doneToday = useStore((s) => !!s.data.daily[dayKey(Date.now())]?.morningAt);
  const [stretching, setStretching] = useState(false);
  const [custom, setCustom] = useState('');
  const has = new Set(moves.map((m) => m.name.toLowerCase()));

  const listRef = useFlip<HTMLOListElement>(moves.map((m) => m.id).join());
  const add = (m: Omit<MorningMove, 'id'>) => save([...moves, { ...m, id: uid() }]);
  const update = (id: string, patch: Partial<MorningMove>) => save(moves.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const remove = (id: string) => save(moves.filter((m) => m.id !== id));
  const move = (i: number, d: number) => {
    const next = [...moves];
    const [x] = next.splice(i, 1);
    next.splice(i + d, 0, x);
    save(next);
  };

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav.back('/', true)}>
          <Icon name="back" size={20} /> Today
        </button>
        <span className="muted-small" role="status">
          <Icon name="check" size={14} /> Saved automatically
        </span>
      </div>
      <p className="eyebrow">Morning mobility</p>
      <h1>{moves.length ? `${moves.length} moves · about ${morningMinutes(moves)} min` : 'Build your morning routine'}</h1>
      {moves.length > 0 && (
        <button className="btn primary big" onClick={onStart}>
          {doneToday ? 'Do it again' : 'Start morning routine'}
        </button>
      )}

      {moves.length > 0 && (
        <ol ref={listRef} className="list card" aria-label="Your moves" style={{ padding: 0 }}>
          {moves.map((m, i) => (
            <li key={m.id} data-flip={m.id} className="list-item move-row">
              <span className="move-num num" aria-hidden="true">{i + 1}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{m.name}</strong>
                <span className="row" style={{ gap: 6, marginTop: 4 }}>
                  <NumberInput value={m.seconds} min={5} onChange={(v) => update(m.id, { seconds: Math.max(5, Math.round(v)) })} aria-label={`${m.name} seconds`} style={{ width: 64, minHeight: 36 }} />
                  <span className="muted-small">sec</span>
                </span>
              </span>
              <button className="icon-btn" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <Icon name="up" size={20} />
              </button>
              <button className="icon-btn" aria-label={`Move ${m.name} down`} disabled={i === moves.length - 1} onClick={() => move(i, 1)}>
                <Icon name="down" size={20} />
              </button>
              <button className="icon-btn" aria-label={`Remove ${m.name}`} onClick={() => remove(m.id)}>
                <Icon name="trash" size={20} />
              </button>
            </li>
          ))}
        </ol>
      )}

      <section className="card tight" aria-labelledby="add-move">
        <h3 id="add-move">Add a move</h3>
        <div className="chips" role="group" aria-label="Suggested moves">
          {MORNING_SUGGESTIONS.filter((s) => !has.has(s.name.toLowerCase())).map((s) => (
            <button key={s.name} className="chip-btn" onClick={() => add(s)} aria-label={`Add ${s.name}`}>
              + {s.name}
            </button>
          ))}
        </div>
        <button className="btn small outline" onClick={() => setStretching(true)}>
          <Icon name="stretch" size={18} /> Browse all stretches
        </button>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!custom.trim()) return;
            add({ name: custom.trim(), seconds: 45, tips: [] });
            setCustom('');
          }}
        >
          <input className="input" placeholder="Your own move" aria-label="Your own move" value={custom} onChange={(e) => setCustom(e.target.value)} style={{ flex: 1 }} />
          <button className="btn outline" type="submit" disabled={!custom.trim()}>
            Add
          </button>
        </form>
      </section>
      {stretching && (
        <Sheet title="Stretches" onClose={() => setStretching(false)}>
          <div className="list">
            {LIBRARY.filter((e) => e.muscle === 'stretch').map((e) => (
              <button key={e.id} className="list-item" disabled={has.has(e.name.toLowerCase())} onClick={() => add({ name: e.name, seconds: 45, tips: e.tips })} aria-label={`Add ${e.name}`}>
                <MiniBody id={e.id} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{e.name}</strong>
                  <br />
                  <span className="muted-small">{stretchOf(e.id).map((m) => MUSCLE_NAMES[m]).join(', ')}</span>
                </span>
                <Icon name={has.has(e.name.toLowerCase()) ? 'check' : 'plus'} size={20} />
              </button>
            ))}
          </div>
          <button className="btn primary" onClick={() => setStretching(false)}>
            Done
          </button>
        </Sheet>
      )}
    </main>
  );
}

function Guided({ moves, onDone, onStop }: { moves: MorningMove[]; onDone: () => void; onStop: () => void }) {
  useTraining();
  const complete = useStore((s) => s.completeMorning);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(moves[0].seconds * 1000);
  const [paused, setPaused] = useState(false);
  const last = useRef(Date.now());
  const m = moves[i];

  const go = (n: number) => {
    if (n >= moves.length) {
      complete();
      buzz([30, 80, 30, 80, 60]);
      onDone();
      return;
    }
    const k = Math.max(0, n);
    setI(k);
    setLeft(moves[k].seconds * 1000);
    last.current = Date.now();
  };

  useEffect(() => {
    if (paused) return;
    last.current = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      const dt = now - last.current;
      last.current = now;
      setLeft((l) => l - dt);
    }, 100);
    return () => clearInterval(t);
  }, [paused, i]);

  useEffect(() => {
    if (left <= 0) {
      buzz(120);
      go(i + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left <= 0]);

  const secs = Math.max(0, Math.ceil(left / 1000));
  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={onStop}>
          <Icon name="close" size={20} /> Stop
        </button>
        <span className="muted-small num">
          Move {i + 1} of {moves.length}
        </span>
      </div>
      <Bar live value={(i + 1 - left / (m.seconds * 1000)) / moves.length} />
      <section className="card ex-card guided" key={m.id} aria-label={m.name}>
        <h1 style={{ textAlign: 'center' }}>{m.name}</h1>
        <div className="guided-ring" role="timer" aria-label={`${secs} seconds left`}>
          <Ring value={1 - left / (m.seconds * 1000)} size={200} stroke={12}>
            <span className="num guided-secs">{secs}</span>
          </Ring>
        </div>
        {m.tips.length > 0 && (
          <ul className="tips">
            {m.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        {moves[i + 1] && <p className="muted-small" style={{ margin: 0, textAlign: 'center' }}>Next: {moves[i + 1].name}</p>}
      </section>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn outline" style={{ flex: 1 }} disabled={i === 0} onClick={() => go(i - 1)}>
          <Icon name="back" size={18} /> Back
        </button>
        <button className="btn primary" style={{ flex: 1.4 }} onClick={() => setPaused((p) => !p)}>
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button className="btn outline" style={{ flex: 1 }} onClick={() => go(i + 1)}>
          Skip <Icon name="chevron" size={18} />
        </button>
      </div>
    </main>
  );
}

function Finished() {
  const nav = useNav();
  const daily = useStore((s) => s.data.daily);
  const n = morningsThisWeek(daily);
  return (
    <main className="screen full" style={{ justifyContent: 'center' }}>
      <Celebration />
      <h1 style={{ textAlign: 'center' }}>Morning routine done</h1>
      <p className="dim" style={{ textAlign: 'center', margin: 0 }}>
        {n} morning{n === 1 ? '' : 's'} this week. Loose and ready for the day.
      </p>
      <button className="btn primary big" onClick={() => nav.back('/', true)}>
        Done
      </button>
    </main>
  );
}

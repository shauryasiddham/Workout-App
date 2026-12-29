import { dateText } from '../../domain/dates';
import { useEffect, useMemo, useState } from 'react';
import type { Routine, Session } from '../../domain/types';
import { MUSCLE_IDS, MUSCLE_NAMES, muscleLoads, SHADE_WORDS, shadeOf, type MuscleId } from '../../domain/muscles';
import { RECOVERY_WORDS, readyWhen, recovery } from '../../domain/recovery';
import { bodyWeeks } from '../../domain/bodyWeeks';
import { useStore } from '../../store/store';
import { useNav } from '../../nav';
import { Icon } from '../Icon';
import { Figure } from './Figure';

type Shades = Partial<Record<MuscleId, number>>;
type View = 'both' | 'front' | 'back';
const NEXT: Record<View, View> = { both: 'front', front: 'back', back: 'both' };
const NEXT_LABEL: Record<View, string> = { both: 'Look closer at the front', front: 'Turn around', back: 'Show both sides' };

/** Front and back side by side, or one of them big. */
export function BodyView({ shades, active, onPick, small }: { shades: Shades; active?: MuscleId | null; onPick?: (m: MuscleId) => void; small?: boolean }) {
  const [view, setView] = useState<View>('both');
  const [turned, setTurned] = useState(false);
  return (
    <div className={`body-figs ${view}${small ? ' small' : ''}${turned ? ' turned' : ''}`}>
      {view !== 'back' && <Figure key={'f' + view} side="front" label={small ? undefined : 'Front'} shades={shades} active={active} onPick={onPick} />}
      {view !== 'front' && <Figure key={'b' + view} side="back" label={small ? undefined : 'Back'} shades={shades} active={active} onPick={onPick} />}
      {!small && (
        <button
          className="icon-btn body-flip"
          aria-label={NEXT_LABEL[view]}
          onClick={() => {
            setTurned(true);
            setView(NEXT[view]);
          }}
        >
          <Icon name="flip" size={20} />
        </button>
      )}
    </div>
  );
}

const nice = (n: number) => String(+n.toFixed(1));

function Legend({ words }: { words: readonly (readonly [number, string])[] }) {
  return (
    <div className="body-legend muted-small" aria-hidden="true">
      {words.map(([s, w]) => (
        <span key={w}>
          <i className={`muscle-key s${s}`} />
          {w}
        </span>
      ))}
    </div>
  );
}
const WORK_LEGEND = SHADE_WORDS.map((w, i) => [i, w] as const);

function MuscleLink({ m }: { m: MuscleId }) {
  const nav = useNav();
  return (
    <button className="btn small outline" onClick={() => nav(`/muscle/${m}`)}>
      More about {MUSCLE_NAMES[m].toLowerCase()} <Icon name="chevron" size={16} />
    </button>
  );
}

/** Front and back figure shaded by sets per muscle, plus the same thing as text. */
export function BodyMap({ sessions, days = 0 }: { sessions: Session[]; days?: number }) {
  const custom = useStore((s) => s.data.customExercises);
  const loads = useMemo(() => muscleLoads(sessions, custom), [sessions, custom]);
  const [active, setActive] = useState<MuscleId | null>(null);
  const shades = useMemo(() => Object.fromEntries(MUSCLE_IDS.map((m) => [m, shadeOf(loads.get(m)!.sets, days)])) as Shades, [loads, days]);
  const worked = MUSCLE_IDS.filter((m) => loads.get(m)!.sets > 0).sort((a, b) => loads.get(b)!.sets - loads.get(a)!.sets);
  const pick = (m: MuscleId) => setActive((a) => (a === m ? null : m));
  const sel = active ? loads.get(active)! : null;

  return (
    <div className="body-map">
      <BodyView shades={shades} active={active} onPick={pick} />
      <Legend words={WORK_LEGEND} />
      {sel && active && (
        <div className="why reveal body-pick" key={active}>
          <p role="status" style={{ margin: 0 }}>
            <strong>{MUSCLE_NAMES[active]}:</strong>{' '}
            {sel.from.length ? sel.from.map((f) => `${f.name} (${f.sets} set${f.sets === 1 ? '' : 's'}${f.main ? '' : ', helping'})`).join(', ') : 'not worked here'}
          </p>
          <MuscleLink m={active} />
        </div>
      )}
      {worked.length > 0 ? (
        <div className="chips" role="group" aria-label="Muscles worked, in sets">
          {worked.map((m) => (
            <button key={m} className="chip-btn num" aria-pressed={active === m} onClick={() => pick(m)}>
              {MUSCLE_NAMES[m]} {nice(loads.get(m)!.sets)}
            </button>
          ))}
        </div>
      ) : (
        <p className="muted-small" style={{ margin: 0 }}>No sets logged in this stretch yet.</p>
      )}
      {worked.length > 0 && !sel && <p className="muted-small" style={{ margin: 0 }}>Numbers are sets. A muscle that only helps counts as half. Tap any muscle for more.</p>}
    </div>
  );
}

const RECOVERY_SHADE = { ready: 0, recovering: 1, trained: 3 } as const;
const REST_LEGEND = (['ready', 'recovering', 'trained'] as const).map((k) => [RECOVERY_SHADE[k], RECOVERY_WORDS[k]] as const);

/** The same figure, shaded by how recently each muscle worked. */
export function RecoveryMap({ sessions }: { sessions: Session[] }) {
  const custom = useStore((s) => s.data.customExercises);
  const now = useMemo(() => Date.now(), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const rec = useMemo(() => recovery(sessions, custom, now), [sessions, custom, now]);
  const [active, setActive] = useState<MuscleId | null>(null);
  const pick = (m: MuscleId) => setActive((a) => (a === m ? null : m));
  const shades = useMemo(() => Object.fromEntries(MUSCLE_IDS.map((m) => [m, RECOVERY_SHADE[rec.get(m)!.state]])) as Shades, [rec]);
  const busy = MUSCLE_IDS.filter((m) => rec.get(m)!.state !== 'ready').sort((a, b) => rec.get(b)!.readyAt - rec.get(a)!.readyAt);
  return (
    <div className="body-map">
      <BodyView shades={shades} active={active} onPick={pick} />
      <Legend words={REST_LEGEND} />
      {busy.length > 0 && (
        <div className="chips" role="group" aria-label="Muscles still recovering">
          {busy.map((m) => (
            <button key={m} className="chip-btn" aria-pressed={active === m} onClick={() => pick(m)}>
              {MUSCLE_NAMES[m]}
            </button>
          ))}
        </div>
      )}
      <div className={active ? 'why body-pick' : 'muted-small'}>
        <p role="status" style={{ margin: 0 }}>
          {active ? (
            <>
              <strong>{MUSCLE_NAMES[active]}:</strong> {readyWhen(rec.get(active)!, now)}
            </>
          ) : busy.length ? (
            'Everything else is ready. A guide, not a rule: go by how you feel. Tap a muscle for details.'
          ) : (
            'Every muscle is rested and ready.'
          )}
        </p>
        {active && <MuscleLink m={active} />}
      </div>
    </div>
  );
}

/** Slide through the last 12 weeks, or press play and watch them go by. */
export function WeeksMap() {
  const sessions = useStore((s) => s.data.sessions);
  const custom = useStore((s) => s.data.customExercises);
  const weeks = useMemo(() => bodyWeeks(sessions, custom), [sessions, custom]);
  const last = weeks.length - 1;
  const [i, setI] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState<MuscleId | null>(null);
  useEffect(() => {
    if (!playing) return;
    if (i >= last) return setPlaying(false);
    const t = setTimeout(() => setI((n) => n + 1), 800);
    return () => clearTimeout(t);
  }, [playing, i, last]);
  const w = weeks[i];
  const day = dateText(w.start, { month: 'short', day: 'numeric' });
  const title = i === last ? 'This week' : i === last - 1 ? 'Last week' : `Week of ${day}`;
  const top = MUSCLE_IDS.filter((m) => w.sets[m] > 0).sort((a, b) => w.sets[b] - w.sets[a]).slice(0, 3);
  return (
    <div className="body-map by-week">
      <div className="row between">
        <span>
          <strong>{title}</strong>
          <br />
          <span className="muted-small num">{w.workouts ? `${w.workouts} workout${w.workouts === 1 ? '' : 's'}` : 'No workouts'}</span>
        </span>
        <button
          className="btn small outline"
          onClick={() => {
            if (!playing && i >= last) setI(0);
            setPlaying((p) => !p);
          }}
        >
          <Icon name={playing ? 'pause' : 'play'} size={18} /> {playing ? 'Pause' : 'Play 12 weeks'}
        </button>
      </div>
      <BodyView shades={w.shades} active={active} onPick={(m) => setActive((a) => (a === m ? null : m))} />
      <input
        type="range"
        className="weeks-range"
        min={0}
        max={last}
        value={i}
        aria-label="Week"
        aria-valuetext={title}
        style={{ '--at': `${(i / last) * 100}%` } as React.CSSProperties}
        onChange={(e) => {
          setPlaying(false);
          setI(Number(e.target.value));
        }}
      />
      <Legend words={WORK_LEGEND} />
      {active ? (
        <div className="why body-pick">
          <p role="status" style={{ margin: 0 }}>
            <strong>{MUSCLE_NAMES[active]}:</strong> {w.sets[active] ? `${nice(w.sets[active])} sets` : 'not worked'} {i === last ? 'this week' : 'that week'}
          </p>
          <MuscleLink m={active} />
        </div>
      ) : (
        <p className="muted-small" style={{ margin: 0 }}>{top.length ? `Most work: ${top.map((m) => `${MUSCLE_NAMES[m].toLowerCase()} ${nice(w.sets[m])}`).join(', ')} sets` : 'A rest week. Those count too.'}</p>
      )}
    </div>
  );
}

/** What a routine works, all its exercises together. */
export function RoutineCover({ routine }: { routine: Routine }) {
  const custom = useStore((s) => s.data.customExercises);
  const loads = useMemo(
    () => muscleLoads([{ exercises: routine.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: Array(e.sets).fill(null) })) } as unknown as Session], custom),
    [routine, custom],
  );
  const shades = useMemo(() => Object.fromEntries(MUSCLE_IDS.map((m) => [m, shadeOf(loads.get(m)!.sets)])) as Shades, [loads]);
  const by = (s: number) => MUSCLE_IDS.filter((m) => shades[m] === s).map((m) => MUSCLE_NAMES[m].toLowerCase());
  const main = [...by(3), ...by(2)];
  if (![...loads.values()].some((l) => l.sets)) return null;
  return (
    <section className="card tight cover" aria-label="What this routine covers">
      <BodyView shades={shades} small />
      <div className="stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
        <h3>What this covers</h3>
        {main.length > 0 && <p className="muted-small" style={{ margin: 0 }}>Mostly {main.join(', ')}.</p>}
        {by(1).length > 0 && <p className="muted-small" style={{ margin: 0 }}>A little {by(1).join(', ')}.</p>}
      </div>
    </section>
  );
}

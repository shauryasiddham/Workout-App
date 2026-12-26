import { useMemo, useState } from 'react';
import type { Session } from '../domain/types';
import { MUSCLE_IDS, MUSCLE_NAMES, muscleLoads, SHADE_WORDS, shadeOf, type MuscleId } from '../domain/muscles';
import { RECOVERY_WORDS, readyWhen, recovery } from '../domain/recovery';
import { useStore } from '../store/store';

/** Half-figure outlines and muscles (x < 60); the other half is mirrored. */
const OUTLINE =
  'M60 33 L54 34 L53.5 41 C48 45 40 45 35 49 C29 53 27 62 27 70 C25 80 22 92 20 104 L15 128 C13 134 14 141 17 141 C21 141 22 134 24 128 L32 104 C35 94 37 84 38 76 C40 84 43 92 44 100 C42 110 39 118 39 130 C38 150 43 164 44 178 C41 192 44 212 47 228 L42 237 C41 241 45 242 50 242 L55 241 L55 228 C58 212 59 196 57.5 180 C58.5 160 59.5 145 60 126 Z';

// prettier-ignore
const FRONT: [MuscleId, string][] = [
  ['upback', 'M53 42 C49 45 45 46.5 41 47.5 C46 49 53 49 58.5 50 L58 44 Z'],
  ['sdelt', 'M34.5 50.5 C29.5 54 28 61 28.3 68 C30.5 70.5 34 70.5 36 69 C33.2 64 32.6 57 34.5 50.5 Z'],
  ['fdelt', 'M43 49.5 C39 48.5 36.5 49.5 35.5 51.5 C33.8 57 34.6 63.5 37 68.5 C38 62 39.5 55 43 49.5 Z'],
  ['chest', 'M59 52 C53 49.5 46 50 42 54.5 C39 61 40.5 69 46.5 71.5 C51.5 73.5 57 72 59 69 Z'],
  ['biceps', 'M28.6 72 C26.6 79 25.6 86 26.4 92 C29.5 94.5 33 91.5 35 86 C36.8 80 37.2 75 36.3 71 C33.5 73 31 73.2 28.6 72 Z'],
  ['forearms', 'M25.2 95 C22 103 20 112 18.2 123 C20 125 22 125 23.6 122.5 C27 113 31 105 32.8 94.5 C30.5 97 27.5 97.3 25.2 95 Z'],
  ['obliques', 'M49.5 76.5 C45.5 76 42 74 40.3 74.5 C42.5 84 46 92 46.2 100 C45.5 105 44 109 44.8 112.5 C47 114 49 113 49.6 110 Z'],
  ['abs', 'M59 75 C55.5 75 52.5 76 51.3 78.5 L51.3 108 C53 114 56.5 118.5 59 120 Z'],
  ['quads', 'M42.5 124.5 C40 140 42 158 46 172 C49.5 175.5 54.5 174 56 169 C58 153 58.2 140 57 130 C52.5 128.5 47 123 42.5 124.5 Z'],
  ['calves', 'M45.8 184 C43.8 196 45.5 209 48.6 221 C51.5 220 51.6 206 51 196 C50.3 189 48.5 184.5 45.8 184 Z'],
];
// prettier-ignore
const BACK: [MuscleId, string][] = [
  ['lats', 'M41.5 65 C39.5 68 39 71.5 39.6 76 C41.5 86 45 94 48 101.5 C52.5 99.5 56 95 58 90 C54.5 83 52.2 75 51 67 C48 65.5 44.5 64.5 41.5 65 Z'],
  ['upback', 'M59 36 C57.5 42 50 46.5 43.5 49 C47.5 52 50.5 57 52 64.5 C53 73 55.5 81 59 87 Z'],
  ['rdelt', 'M41.5 50 C36 48.5 31.5 52 30 58 C32 63.5 36.5 65.5 41 62.5 C45.5 60 46 54 41.5 50 Z'],
  ['sdelt', 'M29.2 60 C28.2 63 28 66 28.2 69 C30.5 71 33.5 70.5 35.5 68.5 C32.8 66.5 30.5 63.5 29.2 60 Z'],
  ['triceps', 'M28.4 72.5 C26.6 79 25.6 86 26.4 92 C29.5 94.5 33 91.5 35 86 C36.8 80 37.4 74.5 37 69.5 C34.2 72.3 31 73.3 28.4 72.5 Z'],
  ['forearms', 'M25.2 95 C22 103 20 112 18.2 123 C20 125 22 125 23.6 122.5 C27 113 31 105 32.8 94.5 C30.5 97 27.5 97.3 25.2 95 Z'],
  ['lowback', 'M59 92.5 C56 97 51 101.5 47 104 C46.5 108 46 110.5 46 112.5 C51 112 55.5 113.5 59 116 Z'],
  ['glutes', 'M59 119 C53.5 114.5 46 114.5 42.5 119.5 C39.5 128 41 137.5 47 140.5 C53 142 58 139 59 133 Z'],
  ['hams', 'M41.8 141.5 C41.2 153 43 165 46 174 C49.5 176.5 54 175 55.8 170.5 C58 160 58.6 151 58.4 141.5 C53 145.5 46.5 145 41.8 141.5 Z'],
  ['calves', 'M45 182 C42.4 192 43.4 204 47 213 C50 215.5 54 213.5 55.5 208.5 C58 198 58 189 56.4 181 C52.5 184 48.5 184.2 45 182 Z'],
];

function Figure({ parts, label, shade, active, onPick }: { parts: [MuscleId, string][]; label: string; shade: (m: MuscleId) => number; active: MuscleId | null; onPick: (m: MuscleId) => void }) {
  const half = (
    <>
      <path d={OUTLINE} className="body-base" />
      {parts.map(([m, d]) => (
        <path key={m} d={d} className={`muscle s${shade(m)}${active === m ? ' on' : ''}`} onClick={() => onPick(m)} />
      ))}
    </>
  );
  return (
    <figure className="body-fig">
      <svg viewBox="8 2 104 244" aria-hidden="true">
        <ellipse cx="60" cy="19" rx="10.5" ry="13.5" className="body-base" />
        <g>{half}</g>
        <g transform="translate(120 0) scale(-1 1)">{half}</g>
      </svg>
      <figcaption className="muted-small">{label}</figcaption>
    </figure>
  );
}

const nice = (n: number) => String(+n.toFixed(1));

/** Front and back figure shaded by sets per muscle, plus the same thing as text. */
export function BodyMap({ sessions, days = 0 }: { sessions: Session[]; days?: number }) {
  const custom = useStore((s) => s.data.customExercises);
  const loads = useMemo(() => muscleLoads(sessions, custom), [sessions, custom]);
  const [active, setActive] = useState<MuscleId | null>(null);
  const shade = (m: MuscleId) => shadeOf(loads.get(m)!.sets, days);
  const worked = MUSCLE_IDS.filter((m) => loads.get(m)!.sets > 0).sort((a, b) => loads.get(b)!.sets - loads.get(a)!.sets);
  const pick = (m: MuscleId) => setActive((a) => (a === m ? null : m));
  const sel = active ? loads.get(active)! : null;

  return (
    <div className="body-map">
      <div className="body-figs">
        <Figure parts={FRONT} label="Front" shade={shade} active={active} onPick={pick} />
        <Figure parts={BACK} label="Back" shade={shade} active={active} onPick={pick} />
      </div>
      <div className="body-legend muted-small" aria-hidden="true">
        {SHADE_WORDS.map((w, i) => (
          <span key={w}>
            <i className={`muscle-key s${i}`} />
            {w}
          </span>
        ))}
      </div>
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
      {sel && active && (
        <p className="why" role="status">
          <strong>{MUSCLE_NAMES[active]}:</strong>{' '}
          {sel.from.length ? sel.from.map((f) => `${f.name} (${f.sets} set${f.sets === 1 ? '' : 's'}${f.main ? '' : ', helping'})`).join(', ') : 'not worked here'}
        </p>
      )}
      {worked.length > 0 && !sel && <p className="muted-small" style={{ margin: 0 }}>Numbers are sets. A muscle that only helps counts as half. Tap one to see why.</p>}
    </div>
  );
}

const RECOVERY_SHADE = { ready: 0, recovering: 1, trained: 3 } as const;

/** The same figure, shaded by how recently each muscle worked. */
export function RecoveryMap({ sessions }: { sessions: Session[] }) {
  const custom = useStore((s) => s.data.customExercises);
  const now = useMemo(() => Date.now(), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const rec = useMemo(() => recovery(sessions, custom, now), [sessions, custom, now]);
  const [active, setActive] = useState<MuscleId | null>(null);
  const pick = (m: MuscleId) => setActive((a) => (a === m ? null : m));
  const shade = (m: MuscleId) => RECOVERY_SHADE[rec.get(m)!.state];
  const busy = MUSCLE_IDS.filter((m) => rec.get(m)!.state !== 'ready').sort((a, b) => rec.get(b)!.readyAt - rec.get(a)!.readyAt);
  return (
    <div className="body-map">
      <div className="body-figs">
        <Figure parts={FRONT} label="Front" shade={shade} active={active} onPick={pick} />
        <Figure parts={BACK} label="Back" shade={shade} active={active} onPick={pick} />
      </div>
      <div className="body-legend muted-small" aria-hidden="true">
        {(['ready', 'recovering', 'trained'] as const).map((k) => (
          <span key={k}>
            <i className={`muscle-key s${RECOVERY_SHADE[k]}`} />
            {RECOVERY_WORDS[k]}
          </span>
        ))}
      </div>
      {busy.length > 0 && (
        <div className="chips" role="group" aria-label="Muscles still recovering">
          {busy.map((m) => (
            <button key={m} className="chip-btn" aria-pressed={active === m} onClick={() => pick(m)}>
              {MUSCLE_NAMES[m]}
            </button>
          ))}
        </div>
      )}
      <p className={active ? 'why' : 'muted-small'} role="status" style={{ margin: 0 }}>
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
    </div>
  );
}

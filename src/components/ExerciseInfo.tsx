import { useMemo } from 'react';
import type { ExerciseDef, Muscle } from '../domain/types';
import { findExercise } from '../domain/library';
import { needsText, requiresOf } from '../domain/gear';
import { MISTAKES } from '../domain/mistakes';
import { isStretch, MUSCLE_NAMES, stretchOf, workOf, type MuscleId } from '../domain/muscles';
import { plain } from '../domain/review';
import { useStore } from '../store/store';
import { useNav } from '../nav';
import { BodyView } from './body/BodyMap';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** What it works, how to do it, and what usually goes wrong. */
export function ExerciseInfo({ id, tips }: { id: string; tips?: string[] }) {
  const custom = useStore((s) => s.data.customExercises);
  const nav = useNav();
  const def = findExercise(id) ?? custom.find((c) => c.id === id);
  const st = stretchOf(id);
  const w = useMemo(() => workOf(id, custom), [id, custom]);
  const shades = useMemo(() => {
    const s: Partial<Record<MuscleId, number>> = {};
    w.helper.forEach((m) => (s[m] = 1));
    [...w.main, ...stretchOf(id)].forEach((m) => (s[m] = 3));
    return s;
  }, [w, id]);
  const steps = tips?.length ? tips : def?.tips ?? [];
  const wrong = MISTAKES[id] ?? [];
  const needs = def && findExercise(id) && requiresOf(def)[0].length ? needsText(def, []) : '';
  const chip = (m: MuscleId) => (
    <button key={m} className="chip-btn" onClick={() => nav(`/muscle/${m}`)}>
      {MUSCLE_NAMES[m]}
    </button>
  );
  const row = (label: string, list: MuscleId[]) =>
    list.length > 0 && (
      <div className="stack" style={{ gap: 6 }}>
        <span className="label">{label}</span>
        <div className="chips">{list.map(chip)}</div>
      </div>
    );
  return (
    <div className="stack ex-info" style={{ gap: 16 }}>
      <BodyView shades={shades} />
      {row('Loosens', st)}
      {row('Works', w.main)}
      {row('Helps', w.helper)}
      {steps.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h3>How to do it</h3>
          <ol className="steps">
            {steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </div>
      )}
      {wrong.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h3>Watch out for</h3>
          <ul className="watch">
            {wrong.map((t) => (
              <li key={t}>
                <Icon name="close" size={16} stroke={2.6} /> {t}
              </li>
            ))}
          </ul>
        </div>
      )}
      {isStretch(id) && <p className="muted-small" style={{ margin: 0 }}>Ease in until you feel a gentle pull, then breathe. Do both sides if it has them. It should never hurt.</p>}
      {needs && <p className="muted-small" style={{ margin: 0 }}>You need: {needs}</p>}
    </div>
  );
}

export function InfoSheet({ e, tips, onClose, action }: { e: Pick<ExerciseDef, 'id' | 'name'> & { muscle?: Muscle }; tips?: string[]; onClose: () => void; action?: { label: string; run: () => void } }) {
  return (
    <Sheet title={plain(e.name)} onClose={onClose}>
      <ExerciseInfo id={e.id} tips={tips} />
      {action && (
        <button className="btn primary" onClick={action.run}>
          {action.label}
        </button>
      )}
    </Sheet>
  );
}

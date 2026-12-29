import { useMemo, useState } from 'react';
import type { ExerciseDef, Feel, Session } from '../domain/types';
import { alternatives, differentFrom, easierThan, harderThan, usableGear } from '../domain/ladders';
import { painful, plain } from '../domain/review';
import { isStretch, MUSCLE_NAMES, stretchOf, workOf } from '../domain/muscles';
import { useStore } from '../store/store';
import { MiniBody } from './body/MiniBody';
import { Sheet } from './Sheet';
import { Toggle } from './Toggle';

const WHY: { id: Feel | 'other'; label: string }[] = [
  { id: 'hard', label: 'Too hard' },
  { id: 'easy', label: 'Too easy' },
  { id: 'pain', label: 'It hurts' },
  { id: 'other', label: 'Just a change' },
];

/** Swap the exercise you're on. Sets you've logged stay in the workout. */
export function SwapSheet({ session, index, onClose }: { session: Session; index: number; onClose: () => void }) {
  const data = useStore((s) => s.data);
  const swap = useStore((s) => s.swapInWorkout);
  const ex = session.exercises[index];
  const [why, setWhy] = useState<Feel | 'other'>('other');
  const [routineToo, setRoutineToo] = useState(false);
  const inRoutine = data.routines.find((r) => r.id === session.routineId)?.exercises.some((e) => e.exerciseId === ex.exerciseId);

  const list = useMemo(() => {
    const gear = usableGear(data);
    const avoid = painful(data.sessions);
    const all = alternatives(ex.exerciseId, gear, data.customExercises).filter((e) => !avoid.has(e.id));
    const best =
      why === 'hard' ? easierThan(ex.exerciseId, gear, avoid) : why === 'easy' ? harderThan(ex.exerciseId, gear, avoid) : why === 'pain' ? differentFrom(ex.exerciseId, gear, avoid, data.customExercises) : null;
    const harder = why === 'hard' || why === 'pain' ? harderThan(ex.exerciseId, gear)?.id : undefined;
    return { best, rest: all.filter((e) => e.id !== best?.id && e.id !== harder).slice(0, 8) };
  }, [why, data, ex.exerciseId]);

  const pick = (e: ExerciseDef) => {
    swap(index, e, { feel: why === 'other' ? undefined : why, routineToo: routineToo && inRoutine });
    onClose();
  };
  const row = (e: ExerciseDef, tag?: string) => (
    <button key={e.id} className="list-item" onClick={() => pick(e)} aria-label={`Swap to ${plain(e.name)}`}>
      <MiniBody id={e.id} />
      <span style={{ flex: 1 }}>
        <strong>{plain(e.name)}</strong>
        <br />
        <span className="muted-small">{(isStretch(e.id) ? stretchOf(e.id) : workOf(e.id).main).map((m) => MUSCLE_NAMES[m]).join(', ')}</span>
      </span>
      {tag && <span className="pill">{tag}</span>}
    </button>
  );

  return (
    <Sheet title={`Swap ${plain(ex.name)}`} onClose={onClose}>
      <span className="label">What’s up with it?</span>
      <div className="chips" role="group" aria-label="Reason">
        {WHY.map((w) => (
          <button key={w.id} className="chip-btn" aria-pressed={why === w.id} onClick={() => setWhy(w.id)}>
            {w.label}
          </button>
        ))}
      </div>
      {why === 'pain' && <p className="muted-small" style={{ margin: 0 }}>Stop this one for today. If the pain sticks around, see a doctor or physio.</p>}
      {list.best || list.rest.length ? (
        <div className="list">
          {list.best && row(list.best, 'Best fit')}
          {list.rest.map((e) => row(e))}
        </div>
      ) : (
        <p className="muted-small">Nothing else fits your equipment for this one. You can skip it instead.</p>
      )}
      {inRoutine && <Toggle label="Change my routine too" hint="Otherwise it’s just for this workout" checked={routineToo} onChange={setRoutineToo} />}
      {ex.sets.length > 0 && <p className="muted-small" style={{ margin: 0 }}>The {ex.sets.length} set{ex.sets.length === 1 ? '' : 's'} you logged will be kept.</p>}
    </Sheet>
  );
}

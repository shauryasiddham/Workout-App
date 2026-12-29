import { useMemo, useState } from 'react';
import type { Feel, Session } from '../domain/types';
import { nextStep, type NextStep } from '../domain/review';
import type { IconName } from '../domain/icons';
import { Icon } from './Icon';
import { useStore } from '../store/store';

export const FEELS: { id: Feel; label: string; icon: IconName }[] = [
  { id: 'easy', label: 'Too easy', icon: 'easy' },
  { id: 'right', label: 'Just right', icon: 'right' },
  { id: 'hard', label: 'Too hard', icon: 'hard' },
  { id: 'pain', label: 'Hurts', icon: 'hurt' },
];

export function FeelPicker({ value, name, onChange }: { value: Feel | undefined; name: string; onChange: (f: Feel | undefined) => void }) {
  return (
    <div className="feels" role="group" aria-label={`How did ${name} feel?`}>
      {FEELS.map((f) => (
        <button key={f.id} className="feel" aria-pressed={value === f.id} onClick={() => onChange(value === f.id ? undefined : f.id)}>
          <Icon name={f.icon} size={24} stroke={1.8} />
          {f.label}
        </button>
      ))}
    </div>
  );
}

/** One suggestion with its button. Applying it changes the routine; the toast offers undo. */
export function StepAction({ step, routineId }: { step: NextStep; routineId: string }) {
  const apply = useStore((s) => s.applyChange);
  const routine = useStore((s) => s.data.routines.find((r) => r.id === routineId));
  const entry = routine?.exercises.find((e) => e.exerciseId === step.exerciseId);
  if (!step.action || !routine) return null;
  const { change, label } = step.action;
  const done =
    change.kind === 'swap'
      ? !entry && routine.exercises.some((e) => e.exerciseId === change.to.id)
      : !!entry && Object.entries(change.patch).every(([k, v]) => entry[k as 'reps'] === v);
  if (done) return <span className="muted-small" role="status"><Icon name="check" size={15} /> In {routine.name} for next time</span>;
  if (!entry) return null;
  return (
    <button className="btn small outline" onClick={() => apply(routineId, step.exerciseId, change)}>
      {label}
    </button>
  );
}

/** Optional one-tap rating after the last set, with a suggestion when it wasn't quite right. */
export function FeelCard({ session, index }: { session: Session; index: number }) {
  const setFeel = useStore((s) => s.setFeel);
  const data = useStore((s) => s.data);
  const ex = session.exercises[index];
  const coached = !!data.routines.find((r) => r.id === session.routineId)?.coach && !!ex.path;
  // The suggestion stays the same after you accept it, so the button can turn into "done".
  const [rated, setRated] = useState(ex.feel);
  const step = useMemo(() => (rated && rated !== 'right' ? nextStep({ ...ex, feel: rated }, index, data, coached, Date.now(), session.readiness) : null), [rated, ex]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card tight" aria-label="Rate this exercise">
      <span className="label">How did it feel? (optional)</span>
      <FeelPicker
        value={ex.feel}
        name={ex.name}
        onChange={(f) => {
          setFeel(null, index, f);
          setRated(f);
        }}
      />
      {ex.feel === 'right' && <p className="muted-small" style={{ margin: 0 }}>Good, that’s the sweet spot.</p>}
      {step && ex.feel === rated && (
        <>
          <p style={{ margin: 0 }}>{step.text}</p>
          <StepAction step={step} routineId={session.routineId} />
        </>
      )}
    </section>
  );
}

import { useState } from 'react';
import { Sheet } from './Sheet';
import { NumberInput } from './NumberInput';
import { useStore } from '../store/store';
import { buzz } from '../haptics';
import { dayKey } from '../domain/week';

/** Type today's steps from your phone's step counter. */
export function StepsSheet({ onClose }: { onClose: () => void }) {
  const { daily, settings } = useStore((s) => s.data);
  const setSteps = useStore((s) => s.setSteps);
  const key = dayKey(Date.now());
  const [v, setV] = useState(daily[key]?.steps ?? 0);
  const save = (n: number) => {
    setV(n);
    setSteps(n, key);
    if (n >= settings.stepGoal && (daily[key]?.steps ?? 0) < settings.stepGoal) buzz([20, 60, 20]);
  };
  return (
    <Sheet title="Today’s steps" onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>
        Check your phone’s step counter (e.g. the Health app) and type the number. Saved as you type.
      </p>
      <div className="stepper-value" style={{ justifyContent: 'center' }}>
        <NumberInput className="big-input num" value={v} onChange={save} aria-label="Steps today" onEnter={onClose} />
        <span className="big-unit">steps</span>
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.min(100, (v / settings.stepGoal) * 100)}%` }} />
      </div>
      <p className="muted-small num" style={{ margin: 0, textAlign: 'center' }}>
        {v >= settings.stepGoal ? 'Daily goal reached 🎉' : `${(settings.stepGoal - v).toLocaleString()} to go · goal ${settings.stepGoal.toLocaleString()}`}
      </p>
      <div className="chips" role="group" aria-label="Quick add" style={{ justifyContent: 'center' }}>
        {[1000, 2500].map((n) => (
          <button key={n} className="chip-btn num" onClick={() => save(v + n)}>
            +{n.toLocaleString()}
          </button>
        ))}
        <button className="chip-btn" onClick={() => save(Math.max(v, settings.stepGoal))}>
          Hit {settings.stepGoal.toLocaleString()}
        </button>
      </div>
      <button className="btn primary big" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

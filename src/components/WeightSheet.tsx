import { dateText } from '../domain/dates';
import { useState } from 'react';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';
import { Icon } from './Icon';
import { useStore } from '../store/store';
import { currentWeight, fromDisplayWeight, toDisplayWeight } from '../domain/body';

const fmtDay = (t: number) => dateText(t, { month: 'short', day: 'numeric', year: 'numeric' });

/** Log today's weight. Private: it stays on this device and is only used for estimates. */
export function WeightSheet({ onClose }: { onClose: () => void }) {
  const body = useStore((s) => s.data.body);
  const units = useStore((s) => s.data.settings.units);
  const logWeight = useStore((s) => s.logWeight);
  const deleteWeight = useStore((s) => s.deleteWeight);
  const kg = currentWeight(body);
  const [v, setV] = useState(kg ? toDisplayWeight(kg, units) : units === 'lb' ? 150 : 70);
  const recent = [...body.weights].reverse().slice(0, 6);
  return (
    <Sheet title="Log weight" onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>
        Private: stays on this phone and is only used for calorie estimates and your own trend.
      </p>
      <Stepper label="Today" value={v} unit={units} step={units === 'lb' ? 0.5 : 0.1} min={20} decimal onChange={setV} />
      <button
        className="btn primary"
        onClick={() => {
          logWeight(fromDisplayWeight(v, units));
          onClose();
        }}
      >
        Save
      </button>
      {recent.length > 0 && (
        <div className="list compact">
          {recent.map((w) => (
            <div key={w.at} className="list-item static">
              <span style={{ flex: 1 }} className="num">
                {toDisplayWeight(w.kg, units)} {units}
              </span>
              <span className="muted-small">{fmtDay(w.at)}</span>
              <button className="icon-btn" aria-label={`Remove entry from ${fmtDay(w.at)}`} onClick={() => deleteWeight(w.at)}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

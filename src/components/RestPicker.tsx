import { Stepper } from './Stepper';
import { fmtRest } from './RestPanel';

const PRESETS = [0, 15, 30, 45, 60, 90, 120];

/**
 * Rest time between sets: quick presets plus a fine stepper (5 s steps, down to 5 s).
 * With `fallback`, a "Default" chip clears the value (undefined = use the default).
 */
export function RestPicker({ value, fallback, label = 'Rest timer', onChange }: { value: number | undefined; fallback?: number; label?: string; onChange: (v: number | undefined) => void }) {
  const shown = value ?? fallback ?? 0;
  return (
    <div className="rest-picker">
      <div className="chips" role="group" aria-label={label}>
        {fallback !== undefined && (
          <button className="chip-btn" aria-pressed={value === undefined} onClick={() => onChange(undefined)}>
            Default ({fmtRest(fallback)})
          </button>
        )}
        {PRESETS.map((s) => (
          <button key={s} className="chip-btn num" aria-pressed={value === s} onClick={() => onChange(s)}>
            {fmtRest(s)}
          </button>
        ))}
      </div>
      {shown > 0 && (
        <Stepper
          label="Rest between sets"
          value={shown}
          unit="sec"
          step={5}
          min={5}
          onChange={(v) => onChange(Math.min(600, Math.max(5, Math.round(v))))}
        />
      )}
    </div>
  );
}

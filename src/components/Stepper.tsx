import { NumberInput } from './NumberInput';

/** Big number you can tap to type, with − / + either side. */
export function Stepper({
  label,
  value,
  unit,
  step,
  min = 0,
  decimal = false,
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step: number;
  min?: number;
  decimal?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="stepper-row">
        <button className="step" aria-label={`Less ${label.toLowerCase()}`} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
          −
        </button>
        <span className="stepper-value">
          <NumberInput className="big-input num" style={{ width: `${Math.max(3.2, String(value).length + 0.8)}ch` }} value={value} onChange={onChange} decimal={decimal} min={min} aria-label={label} />
          {unit && <span className="big-unit">{unit}</span>}
        </span>
        <button className="step" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(+(value + step).toFixed(2))}>
          +
        </button>
      </div>
    </div>
  );
}

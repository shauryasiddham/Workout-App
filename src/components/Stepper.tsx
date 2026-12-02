export function Stepper({
  label,
  value,
  unit,
  step,
  min = 0,
  onChange,
}: {
  label: string;
  value: number;
  unit?: string;
  step: number;
  min?: number;
  onChange: (v: number) => void;
}) {
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="stepper-row">
        <button className="step" aria-label={`Less ${label.toLowerCase()}`} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
          −
        </button>
        <span className="big-number num value" aria-live="polite">
          {fmt(value)}
          {unit && <span className="big-unit">{unit}</span>}
        </span>
        <button className="step" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(+(value + step).toFixed(2))}>
          +
        </button>
      </div>
    </div>
  );
}

import { Stepper } from './Stepper';
import { fromLevel, toLevel } from '../domain/load';

/** Weight in kg/lb, or machine level (stored as kg) when `levelKg` is given. */
export function WeightStepper({ weight, levelKg, units, onChange }: { weight: number; levelKg?: number; units: string; onChange: (kg: number) => void }) {
  if (levelKg) return <Stepper label="Level" value={toLevel(weight, levelKg)} step={1} min={0} decimal onChange={(v) => onChange(fromLevel(v, levelKg))} />;
  return <Stepper label="Weight" value={weight} unit={units} step={units === 'kg' ? 2.5 : 5} min={0} decimal onChange={onChange} />;
}

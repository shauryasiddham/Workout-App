import type { IconName } from './icons';
import type { Equipment, ExerciseDef } from './types';

export type Gear =
  | 'floor'
  | 'wall'
  | 'table'
  | 'chairs'
  | 'step'
  | 'bench'
  | 'door'
  | 'bands'
  | 'dumbbells'
  | 'kettlebell'
  | 'barbell'
  | 'bar'
  | 'rings'
  | 'lat-pulldown'
  | 'cable'
  | 'machines';

export const GEAR: { id: Gear; label: string; hint?: string; icon: IconName }[] = [
  { id: 'floor', label: 'Floor & a wall', hint: 'Always included', icon: 'mat' },
  { id: 'table', label: 'Sturdy table', hint: 'For rows underneath', icon: 'table' },
  { id: 'chairs', label: 'Two chairs or parallel bars', hint: 'For dips and L-sits', icon: 'chair' },
  { id: 'step', label: 'Step or box', icon: 'box' },
  { id: 'bench', label: 'Bench', icon: 'bench' },
  { id: 'door', label: 'Doorway + towel', hint: 'For door rows and balance', icon: 'door' },
  { id: 'bands', label: 'Resistance bands', icon: 'band' },
  { id: 'dumbbells', label: 'Dumbbells', icon: 'dumbbell' },
  { id: 'kettlebell', label: 'Kettlebell', icon: 'kettlebell' },
  { id: 'barbell', label: 'Barbell & rack', icon: 'barbell' },
  { id: 'bar', label: 'Pull-up bar', icon: 'bar' },
  { id: 'rings', label: 'Gymnastic rings', icon: 'rings' },
  { id: 'lat-pulldown', label: 'Lat pulldown', icon: 'pulldown' },
  { id: 'cable', label: 'Cable machine', icon: 'cable' },
  { id: 'machines', label: 'Other gym machines', hint: 'Leg press, chest press…', icon: 'machine' },
];

/** Everyone has these. */
const ALWAYS: Gear[] = ['floor', 'wall'];

export const gearLabel = (g: Gear) => GEAR.find((x) => x.id === g)?.label ?? g;

/** What an exercise needs when nothing more specific is set, from its picker category. */
export function defaultRequires(eq: Equipment): Gear[][] {
  switch (eq) {
    case 'none':
      return [[]];
    case 'dumbbell':
      return [['dumbbells']];
    case 'barbell':
      return [['barbell']];
    case 'kettlebell':
      return [['kettlebell']];
    case 'machine':
      return [['machines']];
    case 'cable':
      return [['cable']];
    case 'band':
      return [['bands']];
    case 'bench-bar':
      return [['bar']];
  }
}

export const requiresOf = (e: Pick<ExerciseDef, 'requires' | 'equipment'>): Gear[][] => e.requires ?? defaultRequires(e.equipment);

/** True if any one of the exercise's options is fully covered by the gear you have. Floor is always available. */
export function canDo(e: Pick<ExerciseDef, 'requires' | 'equipment'>, gear: readonly Gear[]): boolean {
  const have = new Set<Gear>([...gear, ...ALWAYS]);
  return requiresOf(e).some((opt) => opt.every((g) => have.has(g)));
}

/** Plain-words list of what's missing, e.g. "Pull-up bar or Gymnastic rings". */
export function needsText(e: Pick<ExerciseDef, 'requires' | 'equipment'>, gear: readonly Gear[]): string {
  const have = new Set<Gear>([...gear, ...ALWAYS]);
  return requiresOf(e)
    .map((opt) => opt.filter((g) => !have.has(g)).map(gearLabel).join(' + '))
    .filter(Boolean)
    .join(' or ');
}

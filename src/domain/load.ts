import type { Load } from './types';

export const toLevel = (kg: number, levelKg: number) => Math.round((kg / levelKg) * 10) / 10;
export const fromLevel = (level: number, levelKg: number) => Math.round(level * levelKg * 100) / 100;

/** "Level 3", "12.5 kg", or "" for bodyweight. */
export function fmtLoad(weight: number, load: Load | undefined, levelKg: number, units: string): string {
  if (!weight) return '';
  return load === 'level' ? `Level ${toLevel(weight, levelKg)}` : `${weight} ${units}`;
}

/** "8–12" or "10". */
export const fmtReps = (reps: number, repsMax?: number) => (repsMax && repsMax > reps ? `${reps}–${repsMax}` : `${reps}`);

import { remember } from './remember';
import type { AppData, ExerciseDef, SessionExercise } from './types';
import { aimFor, isEased, isHold, planOf, usual, weightStep } from './aim';
import { alternatives, usableGear } from './ladders';
import { isStretch } from './muscles';
import { fmtLoad, fmtReps } from './load';
import { painful, plain, type Change } from './review';

const DAY = 86_400_000;
const WORKOUTS = 4;
const SPAN = 14 * DAY;

export interface Stuck {
  exerciseId: string;
  name: string;
  routineId: string;
  /** workouts in a row at the same level */
  times: number;
  since: number;
  best: string;
  fixes: { reps?: { label: string; change: Change }; swap?: ExerciseDef };
}

/**
 * Exercises that haven't improved over 4 workouts and 2 weeks. Tired days don't count, and the
 * count starts again after a lighter week or a changed plan. Skills the coach levels are left to it.
 */
export const stuckOnes = remember(function stuckOnes(d: AppData, now: number = Date.now()): Stuck[] {
  const gear = usableGear(d);
  const { levelKg, units } = d.settings;
  const avoid = painful(d.sessions);
  const out: Stuck[] = [];
  const seen = new Set<string>();
  const ordered = [...d.sessions].filter((s) => s.finishedAt).sort((a, b) => a.finishedAt! - b.finishedAt!);

  for (const r of d.routines.filter((x) => !x.rest))
    for (const p of r.exercises) {
      if (seen.has(p.exerciseId) || p.path || isStretch(p.exerciseId) || isEased(p.exerciseId, { easing: d.easing, now })) continue;
      seen.add(p.exerciseId);
      let run: { e: SessionExercise; at: number }[] = [];
      let best = { weight: -1, reps: 0, total: 0 };
      let key = '';
      for (const s of ordered) {
        if (s.readiness === 'tired') continue;
        const e = s.exercises.find((x) => x.exerciseId === p.exerciseId && x.sets.length);
        if (!e) continue;
        const k = `${e.targetSets}/${e.targetReps}/${e.targetRepsMax ?? 0}`;
        if (e.eased || k !== key) {
          run = [];
          best = { weight: -1, reps: 0, total: 0 };
          key = k;
          if (e.eased) continue;
        }
        const weight = usual(e).weight;
        const at = e.sets.filter((x) => x.weight === weight);
        const reps = Math.max(...at.map((x) => x.reps));
        const total = at.reduce((n, x) => n + x.reps, 0);
        const better = weight > best.weight || (weight === best.weight && (reps > best.reps || total > best.total));
        if (better) {
          run = [];
          best = { weight, reps: Math.max(reps, weight === best.weight ? best.reps : 0), total };
        }
        run.push({ e, at: s.finishedAt! });
      }
      const last = run[run.length - 1];
      if (run.length < WORKOUTS || last.at - run[0].at < SPAN || now - last.at > 21 * DAY) continue;
      // the plan has changed since: give it a chance
      if (`${p.sets}/${p.reps}/${p.repsMax ?? 0}` !== key || p.weight !== last.e.targetWeight) continue;
      // already at the top: that's "ready to go up", not stuck
      if (aimFor(planOf(last.e), { sessions: d.sessions, levelKg, units, gear, now }).kind === 'top') continue;

      const hold = isHold(p);
      const w = Math.max(best.weight, 0);
      const inc = weightStep(p.load, levelKg, units);
      const top = Math.max(p.reps, p.repsMax ?? 0);
      let reps: Stuck['fixes']['reps'];
      if (w > 0 && top >= 10 && best.reps >= p.reps) {
        const nw = +(w + inc).toFixed(2);
        reps = { label: `Heavier, fewer reps: 6–8 @ ${fmtLoad(nw, p.load, levelKg, units)}`, change: { kind: 'set', patch: { reps: 6, repsMax: 8, weight: nw } } };
      } else if (w > inc) {
        const nw = +(w - inc).toFixed(2);
        reps = { label: `Lighter, more reps: 10–12 @ ${fmtLoad(nw, p.load, levelKg, units)}`, change: { kind: 'set', patch: { reps: 10, repsMax: 12, weight: nw } } };
      } else {
        const fewer = Math.max(hold ? 10 : 2, Math.round((best.reps * 0.7) / (hold ? 5 : 1)) * (hold ? 5 : 1));
        reps = { label: `One more set, ${hold ? 'shorter' : 'fewer reps'}: ${p.sets + 1} × ${fmtReps(fewer)}${hold ? ' s' : ''}`, change: { kind: 'set', patch: { sets: p.sets + 1, reps: fewer, repsMax: Math.max(fewer + 1, best.reps) } } };
      }
      const inUse = new Set(r.exercises.map((e) => e.exerciseId));
      out.push({
        exerciseId: p.exerciseId,
        name: plain(p.name),
        routineId: r.id,
        times: run.length,
        since: run[0].at,
        best: `${best.reps} ${hold ? 's' : 'reps'}${w ? ` @ ${fmtLoad(w, p.load, levelKg, units)}` : ''}`,
        fixes: { reps, swap: alternatives(p.exerciseId, gear, d.customExercises).find((e) => !inUse.has(e.id) && !avoid.has(e.id)) },
      });
    }
  return out;
});

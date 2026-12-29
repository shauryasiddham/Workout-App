import { useMemo } from 'react';
import type { Routine } from '../domain/types';
import { MUSCLE_NAMES, stretchOf, workOf, type MuscleId } from '../domain/muscles';
import { routineMinutes } from '../domain/restDay';
import { dayKey } from '../domain/week';
import { nextRoutine, readyRoutines, uid, useStore } from '../store/store';
import { useNav } from '../nav';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const ago = (t: number | undefined, now: number) => {
  if (!t) return 'not done yet';
  const n = Math.round((new Date(dayKey(now)).getTime() - new Date(dayKey(t)).getTime()) / 86_400_000);
  return n <= 0 ? 'done today' : n === 1 ? 'yesterday' : `${n} days ago`;
};

/** Every workout you have. Tapping one makes it today's; nothing starts until you press Start. */
export function ChooseWorkout({ now, onClose }: { now: number; onClose: () => void }) {
  const nav = useNav();
  const data = useStore((s) => s.data);
  const pick = useStore((s) => s.pickWorkout);
  const startRest = useStore((s) => s.startRest);
  const list = readyRoutines(data.routines);
  const rest = data.routines.filter((r) => r.rest && r.exercises.length);
  const today = data.picked?.day === dayKey(now) ? nextRoutine(data, now)?.id : undefined;
  const upNext = nextRoutine({ ...data, picked: undefined }, now)?.id;
  const facts = useMemo(() => {
    const m = new Map<string, { muscles: string; last?: number }>();
    for (const r of data.routines) {
      const n = new Map<MuscleId, number>();
      for (const e of r.exercises) for (const x of r.rest ? stretchOf(e.exerciseId) : workOf(e.exerciseId, data.customExercises).main) n.set(x, (n.get(x) ?? 0) + e.sets);
      const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([x]) => MUSCLE_NAMES[x]);
      const done = [...data.sessions, ...data.restLog].filter((s) => s.routineId === r.id).map((s) => s.finishedAt ?? 0);
      m.set(r.id, { muscles: top.join(', '), last: done.length ? Math.max(...done) : undefined });
    }
    return m;
  }, [data]);

  const row = (r: Routine, tap: () => void) => {
    const f = facts.get(r.id)!;
    const tag = r.id === today ? 'Today' : r.id === upNext ? 'Next in line' : '';
    return (
      <button key={r.id} className="list-item" aria-pressed={r.rest ? undefined : r.id === today} onClick={tap}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong>{r.name}</strong>
          {tag && <span className="tag-soft">{tag}</span>}
          <br />
          {f.muscles && <span className="muted-small" style={{ display: 'block' }}>{f.muscles}</span>}
          <span className="muted-small num">
            {r.exercises.length} exercise{r.exercises.length === 1 ? '' : 's'} · about {routineMinutes(r.exercises)} min · {ago(f.last, now)}
          </span>
        </span>
        <Icon name={r.id === today ? 'check' : r.rest ? 'play' : 'chevron'} size={20} />
      </button>
    );
  };

  return (
    <Sheet title="Choose workout" onClose={onClose}>
      {list.length > 0 ? (
        <div className="list">
          {list.map((r) =>
            row(r, () => {
              pick(r.id);
              onClose();
            }),
          )}
        </div>
      ) : (
        <p className="dim" style={{ margin: 0 }}>No workouts yet. Make one and it shows up here.</p>
      )}
      {today && (
        <button
          className="btn ghost"
          onClick={() => {
            pick(null);
            onClose();
          }}
        >
          Go back to the usual plan
        </button>
      )}
      {rest.length > 0 && (
        <>
          <span className="label">Rest-day stretches · start right away</span>
          <div className="list">
            {rest.map((r) =>
              row(r, () => {
                startRest(r);
                onClose();
                nav('/workout');
              }),
            )}
          </div>
        </>
      )}
      <button
        className="btn outline"
        onClick={() => {
          onClose();
          nav(`/routine/${uid()}`);
        }}
      >
        <Icon name="plus" size={18} /> New routine
      </button>
    </Sheet>
  );
}

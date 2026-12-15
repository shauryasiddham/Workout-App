import { useMemo, useState } from 'react';
import { useStore } from '../store/store';
import type { ExerciseDef, Goal, Load } from '../domain/types';
import { findExercise, LIBRARY } from '../domain/library';
import { goalProgress, nextGoal } from '../domain/goals';
import { achievements } from '../domain/achievements';
import { fmtLoad, fromLevel, toLevel } from '../domain/load';
import { Sheet } from '../components/Sheet';
import { Stepper } from '../components/Stepper';
import { Toggle } from '../components/Toggle';
import { Icon } from '../components/Icon';
import { Celebration } from '../components/Celebration';
import { buzz } from '../haptics';

export const goalLine = (g: Pick<Goal, 'reps' | 'weight' | 'load' | 'kind'>, levelKg: number, units: string) =>
  [`${g.reps} clean ${g.kind === 'time' ? 'seconds' : g.reps === 1 ? 'rep' : 'reps'}`, fmtLoad(g.weight, g.load, levelKg, units)].filter(Boolean).join(' @ ');

export default function Goals() {
  const data = useStore((s) => s.data);
  const deleteGoal = useStore((s) => s.deleteGoal);
  const goalFlash = useStore((s) => s.goalFlash);
  const { goals, sessions, attempts, settings } = data;
  const [sheet, setSheet] = useState<{ kind: 'add' } | { kind: 'edit'; goal: Goal } | { kind: 'attempt'; goal: Goal } | null>(null);
  const [seenFlash, setSeenFlash] = useState<number | null>(goalFlash?.id ?? null);
  const active = goals.filter((g) => !g.achievedAt);
  const recent = goals.filter((g) => g.achievedAt && Date.now() - g.achievedAt < 14 * 86_400_000 && !active.some((a) => a.exerciseId === g.exerciseId));
  const timeline = useMemo(() => achievements(data), [data]);
  const flashGoal = goalFlash && goalFlash.id !== seenFlash ? goals.find((g) => g.id === goalFlash.goalId) : null;

  return (
    <main className="screen">
      <p className="eyebrow">Goals</p>
      <h1>{active.length ? 'What you’re working toward' : 'Set something to aim for'}</h1>

      <button className="btn primary" onClick={() => setSheet({ kind: 'add' })}>
        <Icon name="plus" size={20} /> Add a goal
      </button>

      {active.length === 0 && (
        <div className="card empty">
          <div style={{ fontSize: 40 }} aria-hidden="true">🎯</div>
          <p className="dim" style={{ margin: 0 }}>
            For example “15 clean squats @ 5 kg”, “1 clean push-up” or “15 clean reps @ Level 3” on the chest press. Every good-form set you log counts toward it.
          </p>
        </div>
      )}

      {active.map((g) => {
        const p = goalProgress(g, sessions, attempts);
        return (
          <section key={g.id} className="card tight goal-card" aria-label={`Goal: ${g.name}`}>
            <div className="row between" style={{ alignItems: 'flex-start' }}>
              <span>
                <strong>{g.name}</strong>
                <br />
                <span className="muted-small">{goalLine(g, settings.levelKg, settings.units)}</span>
              </span>
              <span className="goal-pct num">{Math.round(p.pct * 100)}%</span>
            </div>
            <div className="bar" aria-hidden="true">
              <span style={{ width: `${p.pct * 100}%` }} />
            </div>
            <span className="muted-small num">
              {p.best ? `Best so far: ${p.best} clean at this weight or more · ${Math.max(0, g.reps - p.best)} to go` : 'No clean sets at this weight yet. You’ll get there.'}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn outline small" onClick={() => setSheet({ kind: 'attempt', goal: g })}>
                Log an attempt
              </button>
              <button className="btn ghost small" onClick={() => setSheet({ kind: 'edit', goal: g })}>
                <Icon name="edit" size={16} /> Edit
              </button>
              <button className="btn ghost small" aria-label={`Delete goal ${g.name}`} onClick={() => deleteGoal(g.id)}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          </section>
        );
      })}

      {recent.map((g) => (
        <NextGoalCard key={g.id} goal={g} />
      ))}

      <section className="stack" aria-labelledby="ach">
        <h2 id="ach" style={{ fontSize: 20 }}>Achievements</h2>
        {timeline.length === 0 ? (
          <p className="muted-small">Your goals reached, new bests, step days and morning routines will collect here.</p>
        ) : (
          <ol className="timeline card tight" style={{ margin: 0 }}>
            {timeline.slice(0, 40).map((a) => (
              <li key={a.id}>
                <span className="emoji" aria-hidden="true">{a.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{a.title}</strong>
                  {a.detail && (
                    <>
                      <br />
                      <span className="muted-small">{a.detail}</span>
                    </>
                  )}
                </span>
                <span className="muted-small num">{new Date(a.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {sheet?.kind === 'add' && <GoalSheet onClose={() => setSheet(null)} />}
      {sheet?.kind === 'edit' && <GoalSheet goal={sheet.goal} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'attempt' && <AttemptSheet goal={sheet.goal} onClose={() => setSheet(null)} />}
      {flashGoal && <GoalReached goal={flashGoal} onClose={() => setSeenFlash(goalFlash!.id)} />}
    </main>
  );
}

function NextGoalCard({ goal }: { goal: Goal }) {
  const settings = useStore((s) => s.data.settings);
  const addGoal = useStore((s) => s.addGoal);
  const next = nextGoal(goal, settings.levelKg);
  return (
    <section className="card tight coach-card" aria-label={`Reached: ${goal.name}`}>
      <span>
        <strong>🎯 Reached: {goal.name}</strong>
        <br />
        <span className="muted-small">{goalLine(goal, settings.levelKg, settings.units)}</span>
      </span>
      <button className="btn outline small" onClick={() => addGoal({ ...goal, ...next, achievedAt: undefined })}>
        Next: {goalLine({ ...goal, ...next }, settings.levelKg, settings.units)}
      </button>
    </section>
  );
}

export function GoalReached({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const settings = useStore((s) => s.data.settings);
  const addGoal = useStore((s) => s.addGoal);
  const next = nextGoal(goal, settings.levelKg);
  return (
    <Sheet title="Goal reached!" onClose={onClose}>
      <Celebration />
      <p style={{ textAlign: 'center', margin: 0 }}>
        <strong>{goal.name}</strong>
        <br />
        <span className="dim">{goalLine(goal, settings.levelKg, settings.units)}</span>
      </p>
      <button
        className="btn primary big"
        onClick={() => {
          addGoal({ ...goal, ...next, achievedAt: undefined });
          onClose();
        }}
      >
        Next goal: {goalLine({ ...goal, ...next }, settings.levelKg, settings.units)}
      </button>
      <button className="btn ghost" onClick={onClose}>
        Not now
      </button>
    </Sheet>
  );
}

type LoadUi = 'bw' | 'kg' | 'level';
const defaultLoad = (e?: ExerciseDef): LoadUi => (!e || e.bodyweight || e.kind === 'time' ? 'bw' : e.equipment === 'machine' || e.equipment === 'cable' ? 'level' : 'kg');

function GoalSheet({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const settings = useStore((s) => s.data.settings);
  const custom = useStore((s) => s.data.customExercises);
  const addGoal = useStore((s) => s.addGoal);
  const editGoal = useStore((s) => s.editGoal);
  const [ex, setEx] = useState<ExerciseDef | undefined>(() => (goal ? findExercise(goal.exerciseId) ?? custom.find((c) => c.id === goal.exerciseId) : undefined));
  const [q, setQ] = useState('');
  const [reps, setReps] = useState(goal?.reps ?? 15);
  const [load, setLoad] = useState<LoadUi>(goal ? (goal.weight ? goal.load : 'bw') : 'bw');
  const [amount, setAmount] = useState(goal ? (goal.load === 'level' ? toLevel(goal.weight, settings.levelKg) : goal.weight) : 0);

  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return [...custom, ...LIBRARY].filter((e) => words.every((w) => e.name.toLowerCase().includes(w))).slice(0, 8);
  }, [q, custom]);

  const pick = (e: ExerciseDef) => {
    setEx(e);
    setQ('');
    const l = defaultLoad(e);
    setLoad(l);
    setAmount(l === 'level' ? 2 : l === 'kg' ? 5 : 0);
    setReps(e.kind === 'time' ? 60 : 15);
  };

  const save = () => {
    if (!ex) return;
    const weight = load === 'bw' ? 0 : load === 'level' ? fromLevel(amount, settings.levelKg) : amount;
    const fields = { exerciseId: ex.id, name: ex.name.replace(/ \(seconds\)$/, ''), reps: Math.max(1, reps), weight, load: (load === 'level' ? 'level' : 'kg') as Load, kind: ex.kind };
    if (goal) editGoal(goal.id, fields);
    else addGoal(fields);
    onClose();
  };

  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      {ex ? (
        <div className="row between">
          <span>
            <span className="label">Exercise</span>
            <br />
            <strong>{ex.name}</strong>
          </span>
          <button className="btn small outline" onClick={() => setEx(undefined)}>
            Change
          </button>
        </div>
      ) : (
        <>
          <input className="input" type="search" autoFocus placeholder="Which exercise? e.g. push-up" aria-label="Goal exercise" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="list">
            {results.map((e) => (
              <button key={e.id} className="list-item" onClick={() => pick(e)} aria-label={`Choose ${e.name}`}>
                {e.name}
              </button>
            ))}
          </div>
        </>
      )}
      {ex && (
        <>
          <Stepper label={ex.kind === 'time' ? 'Clean seconds' : 'Clean reps'} value={reps} step={ex.kind === 'time' ? 5 : 1} min={1} onChange={setReps} />
          <span className="label">Weight</span>
          <div className="segmented" role="group" aria-label="Goal weight type">
            {(['bw', 'kg', 'level'] as LoadUi[]).map((l) => (
              <button
                key={l}
                aria-pressed={load === l}
                onClick={() => {
                  setLoad(l);
                  if (l === 'level' && load !== 'level') setAmount(Math.max(1, Math.round(amount / settings.levelKg) || 1));
                  if (l === 'kg' && load === 'level') setAmount(fromLevel(amount, settings.levelKg));
                }}
              >
                {l === 'bw' ? 'Bodyweight' : l === 'kg' ? settings.units : 'Machine level'}
              </button>
            ))}
          </div>
          {load !== 'bw' && (
            <Stepper
              label={load === 'level' ? 'Level' : 'Weight'}
              value={amount}
              unit={load === 'level' ? undefined : settings.units}
              step={load === 'level' ? 1 : settings.units === 'kg' ? 2.5 : 5}
              decimal={load !== 'level'}
              min={0}
              onChange={setAmount}
            />
          )}
          {load === 'level' && <span className="muted-small">1 level = {settings.levelKg} kg (change in Settings)</span>}
          <button className="btn primary big" onClick={save}>
            {goal ? 'Save goal' : 'Add goal'}
          </button>
        </>
      )}
    </Sheet>
  );
}

function AttemptSheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const settings = useStore((s) => s.data.settings);
  const logAttempt = useStore((s) => s.logAttempt);
  const level = goal.load === 'level';
  const [reps, setReps] = useState(Math.max(1, Math.round(goal.reps / 2)));
  const [amount, setAmount] = useState(level ? toLevel(goal.weight, settings.levelKg) : goal.weight);
  const [good, setGood] = useState(true);
  return (
    <Sheet title={`Attempt: ${goal.name}`} onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>
        A quick test set outside a workout. Only good-form sets count toward the goal.
      </p>
      <Stepper label={goal.kind === 'time' ? 'Seconds' : 'Reps'} value={reps} step={goal.kind === 'time' ? 5 : 1} min={0} onChange={setReps} />
      {goal.weight > 0 && (
        <Stepper label={level ? 'Level' : 'Weight'} value={amount} unit={level ? undefined : settings.units} step={level ? 1 : 2.5} decimal={!level} min={0} onChange={setAmount} />
      )}
      <Toggle label="Good form" checked={good} onChange={setGood} />
      <button
        className="btn primary big"
        onClick={() => {
          const reached = logAttempt(goal.exerciseId, { reps, weight: level ? fromLevel(amount, settings.levelKg) : amount, goodForm: good, at: Date.now() });
          if (reached.length) buzz([30, 80, 30, 80, 60]);
          onClose();
        }}
      >
        Log attempt
      </button>
    </Sheet>
  );
}

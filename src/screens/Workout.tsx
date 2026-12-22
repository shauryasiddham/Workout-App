import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { findExercise } from '../domain/library';
import { historyFor, isRepPB, lastResult } from '../domain/records';
import type { Session, SetLog } from '../domain/types';
import { Stepper } from '../components/Stepper';
import { Toggle } from '../components/Toggle';
import { Icon } from '../components/Icon';
import { Celebration } from '../components/Celebration';
import { finishMessage } from '../domain/messages';
import { thisWeekCount } from '../domain/week';
import { WeekDots } from '../components/WeekDots';
import { Sheet } from '../components/Sheet';
import { Timer } from '../components/Timer';
import { WARMUP } from '../domain/coach';
import { levelName, pathById, resolveLevel } from '../domain/paths';
import { sessionXp } from '../domain/xp';
import { WeightStepper } from '../components/WeightStepper';
import { fmtLoad, fmtReps, toLevel } from '../domain/load';
import { rangeTopped } from '../domain/goals';
import { buzz } from '../haptics';
import { RestPanel } from '../components/RestPanel';
import { currentWeight, workoutCalories } from '../domain/body';

function fmtSet(s: { reps: number; weight: number }, units: string, timed = false, levelKg?: number) {
  const r = timed ? `${s.reps} s` : null;
  if (s.weight) return `${r ?? s.reps} × ${levelKg ? `Level ${toLevel(s.weight, levelKg)}` : `${s.weight} ${units}`}`;
  return r ?? `${s.reps} reps`;
}

const chipText = (s: { reps: number; weight: number }, timed: boolean, levelKg?: number) =>
  s.weight ? `${s.reps}×${levelKg ? `L${toLevel(s.weight, levelKg)}` : s.weight}` : timed ? `${s.reps}s` : `${s.reps}`;

function EditSetSheet({ set, index, units, timed, levelKg, onSave, onRemove, onClose }: { set: SetLog; index: number; units: string; timed: boolean; levelKg?: number; onSave: (p: Partial<SetLog>) => void; onRemove: () => void; onClose: () => void }) {
  const [reps, setReps] = useState(set.reps);
  const [weight, setWeight] = useState(set.weight);
  const [goodForm, setGoodForm] = useState(set.goodForm);
  return (
    <Sheet title={`Set ${index + 1}`} onClose={onClose}>
      <div className="stack">
        <Stepper label={timed ? 'Seconds' : 'Reps'} value={reps} step={timed ? 5 : 1} onChange={setReps} />
        <WeightStepper weight={weight} levelKg={levelKg} units={units} onChange={setWeight} />
      </div>
      <Toggle label="Good form" checked={goodForm} onChange={setGoodForm} />
      <button className="btn primary" onClick={() => { onSave({ reps, weight, goodForm }); onClose(); }}>
        Save set
      </button>
      <button className="btn ghost danger" onClick={() => { onRemove(); onClose(); }}>
        <Icon name="trash" size={18} /> Remove this set
      </button>
    </Sheet>
  );
}

export default function Workout() {
  const nav = useNavigate();
  const active = useStore((s) => s.data.active);
  const [finished, setFinished] = useState<Session | null>(null);

  if (finished) return <FinishView session={finished} onDone={() => nav('/')} />;
  if (!active) return <Navigate to="/" replace />;
  if (active.warmup) return <Warmup />;
  return <ActiveWorkout session={active} onFinish={setFinished} />;
}

function Warmup() {
  const nav = useNavigate();
  const end = useStore((s) => s.endWarmup);
  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav('/')}>
          <Icon name="back" size={20} /> Save & exit
        </button>
        <span className="muted-small">About 2 minutes</span>
      </div>
      <section className="card ex-card" aria-label="Warm-up">
        <p className="eyebrow" style={{ color: 'var(--accent)' }}>First</p>
        <h1>Quick warm-up</h1>
        <p className="dim" style={{ margin: 0 }}>
          Easy and loose. Just get warm, nothing to log.
        </p>
        <ul className="plan-list">
          {WARMUP.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      </section>
      <button className="btn primary big" onClick={end}>
        <Icon name="check" /> Warmed up, let’s go
      </button>
      <button className="btn ghost" onClick={end}>
        Skip warm-up
      </button>
    </main>
  );
}

function ActiveWorkout({ session, onFinish }: { session: Session; onFinish: (s: Session) => void }) {
  const nav = useNavigate();
  const sessions = useStore((s) => s.data.sessions);
  const routines = useStore((s) => s.data.routines);
  const settings = useStore((s) => s.data.settings);
  const logSet = useStore((s) => s.logSet);
  const setCursor = useStore((s) => s.setCursor);
  const finishWorkout = useStore((s) => s.finishWorkout);
  const discard = useStore((s) => s.discardWorkout);
  const pbFlash = useStore((s) => s.pbFlash);
  const flashPB = useStore((s) => s.flashPB);

  const i = Math.min(session.cursor, session.exercises.length - 1);
  const ex = session.exercises[i];
  const total = session.exercises.length;
  const setNo = ex.sets.length; // 0-based index of next set
  const allDone = setNo >= ex.targetSets;
  const isLast = i === total - 1;

  const last = useMemo(() => lastResult(sessions, ex.exerciseId), [sessions, ex.exerciseId]);
  const tips = useMemo(() => {
    const fromRoutine = routines.find((r) => r.id === session.routineId)?.exercises.find((e) => e.exerciseId === ex.exerciseId)?.tips;
    return fromRoutine?.length ? fromRoutine : findExercise(ex.exerciseId)?.tips ?? [];
  }, [routines, session.routineId, ex.exerciseId]);

  // Pre-fill: previous set this session → same set last time → target.
  const suggested = useMemo(() => {
    const prev = ex.sets[setNo - 1];
    if (prev) return { reps: prev.reps, weight: prev.weight };
    const lastSame = last?.[setNo] ?? last?.[last.length - 1];
    if (lastSame && lastSame.weight >= ex.targetWeight) return { reps: Math.max(lastSame.reps, ex.targetReps), weight: lastSame.weight };
    return { reps: ex.targetReps, weight: ex.targetWeight };
  }, [ex, setNo, last]);

  const [reps, setReps] = useState(suggested.reps);
  const [weight, setWeight] = useState(suggested.weight);
  const [goodForm, setGoodForm] = useState(true);
  const [adjust, setAdjust] = useState(false);
  // rest between sets: when it ends and how long it is (after any ±15 s)
  const [rest, setRest] = useState<{ end: number; length: number } | null>(null);
  const setExerciseRest = useStore((s) => s.setExerciseRest);
  const restFor = ex.restSeconds ?? settings.restSeconds;
  const endRest = useCallback(() => setRest(null), []);
  const adjustRest = useCallback(
    (d: number) => setRest((r) => (r ? { end: Math.max(Date.now() + 5000, r.end + d * 1000), length: Math.max(5, r.length + d) } : r)),
    [],
  );

  useEffect(() => {
    setReps(suggested.reps);
    setWeight(suggested.weight);
    setGoodForm(true);
  }, [suggested.reps, suggested.weight, i, setNo]);

  useEffect(() => {
    setAdjust(false);
  }, [i]);


  const step = settings.units === 'kg' ? 2.5 : 5;
  const timed = ex.kind === 'time' || findExercise(ex.exerciseId)?.kind === 'time';
  const [editSet, setEditSet] = useState<number | null>(null);
  const editSetFn = useStore((s) => s.editSet);
  const units = settings.units;
  const lk = ex.load === 'level' ? settings.levelKg : undefined;

  const doLog = (heldReps?: number) => {
    const r = heldReps ?? reps;
    const set: SetLog = { reps: r, weight, goodForm, at: Date.now() };
    const hist = historyFor(sessions, ex.exerciseId, ex.sets);
    if (isRepPB(hist, set)) flashPB(`New best: ${r} ${timed ? 's' : 'reps'}${weight ? ` at ${fmtLoad(weight, ex.load, settings.levelKg, units)}` : ''}!`);
    buzz(15);
    logSet(i, set);
    const finishedAll = isLast && setNo + 1 >= ex.targetSets;
    if (restFor > 0 && !finishedAll) setRest({ end: Date.now() + restFor * 1000, length: restFor });
  };

  const goTo = (n: number) => {
    setRest(null);
    setCursor(n);
  };

  const finish = () => {
    const s = finishWorkout();
    if (s) onFinish(s);
  };

  const [showPB, setShowPB] = useState(false);
  useEffect(() => {
    if (!pbFlash) return;
    setShowPB(true);
    const t = setTimeout(() => setShowPB(false), 4000);
    return () => clearTimeout(t);
  }, [pbFlash]);

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav('/')}>
          <Icon name="back" size={20} /> Save & exit
        </button>
        <span className="muted-small num">
          Exercise {i + 1} of {total}
        </span>
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${((i + (allDone ? 1 : setNo / Math.max(1, ex.targetSets))) / total) * 100}%` }} />
      </div>

      <section className="card ex-card" key={i} aria-label={ex.name}>
        <h1>{ex.name}</h1>
        <p className="dim num" style={{ margin: 0 }}>
          Target: {ex.targetSets} sets × {fmtReps(ex.targetReps, ex.targetRepsMax)} {timed ? 'seconds' : 'reps'}
          {ex.targetWeight ? ` @ ${fmtLoad(ex.targetWeight, ex.load, settings.levelKg, units)}` : ''}
        </p>
        <p className="muted-small num" style={{ margin: 0 }}>
          {last
            ? `Last time: ${last.map((s) => chipText(s, false, lk)).join(', ')}${last.some((s) => s.weight) ? (lk ? '' : ` ${units}`) : timed ? ' sec' : ' reps'}`
            : 'First time — have fun with it.'}
        </p>

        <div className="sets" aria-label="Sets">
          {Array.from({ length: Math.max(ex.targetSets, ex.sets.length) }, (_, k) => {
            const s = ex.sets[k];
            return (
              s ? (
                <button key={k} className="set-chip num done" onClick={() => setEditSet(k)} aria-label={`Set ${k + 1}: ${fmtSet(s, units, timed, lk)}. Tap to change`}>
                  {chipText(s, timed, lk)}
                </button>
              ) : (
                <div key={k} className={'set-chip num' + (k === setNo ? ' current' : '')}>
                  Set {k + 1}
                </div>
              )
            );
          })}
        </div>

        {ex.why && (
          <p className="why">
            <span aria-hidden="true">★ </span>
            {ex.why}
          </p>
        )}

        {tips.length > 0 && (
          <details className="tips-box" open>
            <summary>
              <span className="chev" aria-hidden="true">›</span> Form tips
            </summary>
            <ul className="tips">
              {tips.map((t, k) => (
                <li key={k}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {showPB && pbFlash && (
        <div className="pill pb-flash" key={pbFlash.id} role="status">
          🎉 {pbFlash.text}
        </div>
      )}

      {rest && (
        <RestPanel
          end={rest.end}
          length={rest.length}
          saved={restFor}
          onAdjust={adjustRest}
          onDone={endRest}
          onSave={(sec) => setExerciseRest(session.routineId, ex.exerciseId, sec)}
        />
      )}

      {!allDone ? (
        <>
          {adjust && (
            <div className="card tight">
              <div className="stack">
                <Stepper label={timed ? 'Seconds' : 'Reps'} value={reps} step={timed ? 5 : 1} min={0} onChange={setReps} />
                <WeightStepper weight={weight} levelKg={lk} units={units} onChange={setWeight} />
                {!lk && <div className="chips" role="group" aria-label="Quick weight change" style={{ justifyContent: 'center' }}>
                  {(units === 'kg' ? [-2.5, 2.5, 5] : [-5, 5, 10]).map((d) => (
                    <button key={d} className="chip-btn num" onClick={() => setWeight((w) => Math.max(0, +(w + d).toFixed(2)))}>
                      {d > 0 ? '+' : '−'}
                      {Math.abs(d)} {units}
                    </button>
                  ))}
                </div>}
              </div>
              <Toggle label="Good form" hint="Only good-form sets count toward new bests" checked={goodForm} onChange={setGoodForm} />
            </div>
          )}
          {timed && <Timer key={`${i}-${setNo}`} seconds={ex.targetReps || reps} onDone={(held) => doLog(held)} />}
          <button className={'btn big num ' + (timed ? 'outline' : 'primary')} onClick={() => doLog()}>
            <Icon name="check" /> Log set {setNo + 1} — {fmtSet({ reps, weight }, units, timed, lk)}
          </button>
          <div className="row">
            <button className="btn outline" style={{ flex: 1 }} onClick={() => setAdjust((a) => !a)} aria-expanded={adjust}>
              {adjust ? 'Hide changes' : 'Change reps or weight'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="dim" style={{ textAlign: 'center', margin: 0 }}>
            {isLast ? 'All sets done. Nice work!' : 'All sets done for this one.'}
          </p>
          {rangeTopped(ex.sets, ex.targetSets, ex.targetRepsMax) && (
            <p className="why" role="status">
              💪 Top of the range on every set with good form. Ready to go up {lk ? 'a level' : 'in weight'} next time.
            </p>
          )}
          {isLast ? (
            <button className="btn primary big" onClick={finish}>
              <Icon name="check" /> Finish workout
            </button>
          ) : (
            <button className="btn primary big" onClick={() => goTo(i + 1)}>
              Next exercise <Icon name="chevron" />
            </button>
          )}
        </>
      )}

      <div className="row between" style={{ marginTop: 'auto' }}>
        <button className="btn small ghost" disabled={i === 0} onClick={() => goTo(i - 1)}>
          <Icon name="back" size={18} /> Previous
        </button>
        {!allDone && !isLast && (
          <button className="btn small ghost" onClick={() => goTo(i + 1)}>
            Skip exercise <Icon name="chevron" size={18} />
          </button>
        )}
        {!allDone && isLast && (
          <button className="btn small ghost" onClick={finish}>
            Finish early
          </button>
        )}
        {allDone && (
          <button className="btn small ghost" onClick={() => logSet(i, { reps: suggested.reps, weight: suggested.weight, goodForm: true, at: Date.now() })}>
            <Icon name="plus" size={18} /> Extra set
          </button>
        )}
      </div>
      {editSet !== null && ex.sets[editSet] && (
        <EditSetSheet
          key={`${i}-${editSet}`}
          set={ex.sets[editSet]}
          index={editSet}
          units={units}
          timed={timed}
          levelKg={lk}
          onSave={(p) => editSetFn(i, editSet, p)}
          onRemove={() => editSetFn(i, editSet, null)}
          onClose={() => setEditSet(null)}
        />
      )}
      <button
        className="btn small ghost"
        onClick={() => {
          discard();
          nav('/');
        }}
      >
        Discard this workout
      </button>
    </main>
  );
}

function FinishView({ session, onDone }: { session: Session; onDone: () => void }) {
  const sessions = useStore((s) => s.data.sessions);
  const goal = useStore((s) => s.data.settings.weeklyGoal);
  const units = useStore((s) => s.data.settings.units);
  const levelKgFin = useStore((s) => s.data.settings.levelKg);
  const count = thisWeekCount(sessions);
  const sets = session.exercises.reduce((a, e) => a + e.sets.length, 0);
  const mins = Math.max(1, Math.round(((session.finishedAt ?? Date.now()) - session.startedAt) / 60000));
  const volume = session.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.reps * s.weight, 0), 0);
  const coach = useStore((s) => s.coachResult);
  const profile = useStore((s) => s.data.profile);
  const stepBack = useStore((s) => s.stepBack);
  const [steppedBack, setSteppedBack] = useState<string[]>([]);
  const review = coach?.sessionId === session.id ? coach : null;
  const goals = useStore((s) => s.data.goals);
  const reachedGoals = goals.filter((g) => review?.goalsReached.includes(g.id));
  const nav = useNavigate();
  const kg = useStore((s) => currentWeight(s.data.body));
  const kcal = kg ? workoutCalories(session, kg) : 0;

  return (
    <main className="screen full" style={{ justifyContent: 'center' }}>
      <Celebration />
      <h1 style={{ textAlign: 'center' }}>{reachedGoals.length ? 'Goal reached!' : review?.ups.length ? 'Level up!' : finishMessage(session.startedAt)}</h1>
      <p className="dim" style={{ textAlign: 'center', margin: 0 }}>
        {session.routineName} complete
        {profile?.coach ? <span className="num"> · +{sessionXp(session) + (review?.ups.length ?? 0) * 100} XP</span> : null}
      </p>
      {reachedGoals.map((g) => (
        <div key={g.id} className="card tight level-up" role="status">
          <span className="emoji" aria-hidden="true">🎯</span>
          <span style={{ flex: 1 }}>
            <strong>Goal reached: {g.name}</strong>
            <br />
            <span className="muted-small">
              {g.reps} clean reps{g.weight ? ` @ ${fmtLoad(g.weight, g.load, levelKgFin, units)}` : ''}
            </span>
          </span>
          <button className="btn small outline" onClick={() => nav('/goals')}>
            Next goal
          </button>
        </div>
      ))}
      {profile &&
        review?.ups.map((u) => {
          const p = pathById(u.path);
          const next = p.levels[u.to];
          return (
            <div key={u.path} className="card tight level-up" role="status">
              <span className="emoji" aria-hidden="true">{p.icon}</span>
              <span>
                <strong>{p.goal}: level passed</strong>
                <br />
                <span className="muted-small">
                  {next && resolveLevel(next, profile.gear)
                    ? `Next: ${levelName(next, profile.gear)}, ${next.sets} × ${next.target}${resolveLevel(next, profile.gear)!.kind === 'time' ? ' s' : ''}. Your plan is updated.`
                    : u.to >= p.levels.length
                      ? `${p.doneTitle} 🎉`
                      : `${p.readyTitle ?? 'Ready'}: add more gear to keep going.`}
                </span>
              </span>
            </div>
          );
        })}
      {profile &&
        review?.tooHard
          .filter((pid) => !steppedBack.includes(pid))
          .map((pid) => (
            <div key={pid} className="card tight" role="status">
              <span>
                <strong>{pathById(pid).goal}</strong>
                <br />
                <span className="muted-small">This level has been a big step. Want to try the easier version for a bit? Totally normal.</span>
              </span>
              <div className="row">
                <button
                  className="btn outline small"
                  onClick={() => {
                    stepBack(pid);
                    setSteppedBack((x) => [...x, pid]);
                  }}
                >
                  Try the easier version
                </button>
                <button className="btn ghost small" onClick={() => setSteppedBack((x) => [...x, pid])}>
                  Keep going
                </button>
              </div>
            </div>
          ))}
      <div className="stat-grid">
        <div className="stat">
          <span className="label">Sets</span>
          <span className="big-number num">{sets}</span>
        </div>
        <div className="stat">
          <span className="label">Minutes</span>
          <span className="big-number num">{mins}</span>
        </div>
      </div>
      {(volume > 0 || kcal > 0) && (
        <p className="muted-small num" style={{ textAlign: 'center', margin: 0 }}>
          {volume > 0 && <>Total lifted: {Math.round(volume).toLocaleString()} {units}</>}
          {volume > 0 && kcal > 0 && ' · '}
          {kcal > 0 && <>≈ {kcal} kcal</>}
        </p>
      )}
      <div className="card tight">
        <div className="row between">
          <span>
            <span className="label">This week</span>
            <br />
            <strong className="num" style={{ fontSize: 22 }}>
              {count} of {goal}
            </strong>
          </span>
          <WeekDots count={count} goal={goal} />
        </div>
        <span className="muted-small">{count >= goal ? 'Weekly goal reached. Enjoy your rest days!' : `${goal - count} more this week to hit your goal.`}</span>
      </div>
      <button className="btn primary big" onClick={onDone}>
        Done
      </button>
    </main>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useNav } from '../nav';
import { aimContext, useStore } from '../store/store';
import { aimFor, aimHit, aimText, aimWhy, planOf, setAim, weightStep } from '../domain/aim';
import { ReadyPicker } from '../components/ReadyPicker';
import { findExercise } from '../domain/library';
import { historyFor, isRepPB, lastResult } from '../domain/records';
import type { Session, SetLog } from '../domain/types';
import { Stepper } from '../components/Stepper';
import { Toggle } from '../components/Toggle';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Bar';
import { Sheet } from '../components/Sheet';
import { Timer } from '../components/Timer';
import { WARMUP } from '../domain/coach';
import { WeightStepper } from '../components/WeightStepper';
import { isStretch } from '../domain/muscles';
import { fmtLoad, fmtReps, toLevel } from '../domain/load';
import { rangeTopped } from '../domain/goals';
import { useTraining } from '../wakeLock';
import { buzz } from '../haptics';
import { RestDone } from '../components/RestDone';
import { Whose } from '../components/People';
import { FinishView } from '../components/WorkoutReview';
import { FeelCard } from '../components/FeelPicker';
import { InfoSheet } from '../components/ExerciseInfo';
import { MiniBody } from '../components/body/MiniBody';
import { SwapSheet } from '../components/SwapSheet';
import { RestPanel, shiftEnd } from '../components/RestPanel';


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
  const nav = useNav();
  const active = useStore((s) => s.data.active);
  const [finished, setFinished] = useState<Session | null>(null);

  if (finished?.rest) return <RestDone session={finished} onDone={() => nav.back('/', true)} />;
  if (finished) return <FinishView sessionId={finished.id} onDone={() => nav.back('/', true)} />;
  if (!active) return <Navigate to="/" replace />;
  if (active.warmup) return <Warmup />;
  return <ActiveWorkout session={active} onFinish={setFinished} />;
}

function Warmup() {
  const nav = useNav();
  const end = useStore((s) => s.endWarmup);
  useTraining();
  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav.back('/', true)}>
          <Icon name="back" size={20} /> Save & exit
        </button>
        <Whose />
        <span className="muted-small">About 2 minutes</span>
      </div>
      <section className="card ex-card" aria-label="Warm-up">
        <p className="eyebrow">First</p>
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
  useTraining();
  const nav = useNav();
  const sessions = useStore((s) => (session.rest ? s.data.restLog : s.data.sessions));
  const routines = useStore((s) => s.data.routines);
  const settings = useStore((s) => s.data.settings);
  const logSet = useStore((s) => s.logSet);
  const setCursor = useStore((s) => s.setCursor);
  const finishWorkout = useStore((s) => s.finishWorkout);
  const discard = useStore((s) => s.discardWorkout);
  const pbFlash = useStore((s) => s.pbFlash);
  const flashPB = useStore((s) => s.flashPB);
  const goUp = useStore((s) => s.goUpToday);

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

  // Workouts started before targets existed get theirs here.
  const aim = useMemo(() => ex.aim ?? aimFor(planOf(ex), aimContext(useStore.getState().data, session.readiness)), [ex, session.readiness]);
  // At a new weight, set 1 is a test and the other sets follow from it.
  const now = setAim(ex, aim, ex.targetSets > 1 ? setNo : 0);
  const testing = !!now.test;
  // Pre-fill: always today's target. Only a changed weight carries on to the next set
  // (first time ever, there's nothing to aim for yet, so reps do too).
  const suggested = useMemo(() => {
    const prev = ex.sets[setNo - 1];
    return { reps: prev && aim.kind === 'first' ? prev.reps : now.reps, weight: prev ? prev.weight : aim.weight };
  }, [ex, setNo, aim, now.reps]);

  const [reps, setReps] = useState(suggested.reps);
  const [weight, setWeight] = useState(suggested.weight);
  const [goodForm, setGoodForm] = useState(true);
  const [adjust, setAdjust] = useState(false);
  const [info, setInfo] = useState(false);
  const custom = useStore((s) => s.data.customExercises);
  const [swapping, setSwapping] = useState(false);
  // rest between sets: when it ends and how long it is (after adjusting)
  const [rest, setRest] = useState<{ end: number; length: number } | null>(null);
  const setExerciseRest = useStore((s) => s.setExerciseRest);
  const restFor = ex.restSeconds ?? settings.restSeconds;
  const endRest = useCallback(() => setRest(null), []);
  const adjustRest = useCallback(
    (d: number) =>
      setRest((r) => {
        if (!r) return r;
        const end = shiftEnd(r.end, d);
        // what you really ended up resting, to the nearest 5 s
        return { end, length: Math.max(5, Math.round((r.length + (end - r.end) / 1000) / 5) * 5) };
      }),
    [],
  );

  useEffect(() => {
    setReps(suggested.reps);
    setWeight(suggested.weight);
    setGoodForm(true);
  }, [suggested.reps, suggested.weight, i, setNo]);

  useEffect(() => {
    // you can't know the number of a test set beforehand, so the steppers are ready
    setAdjust(testing && setNo === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, testing]);


  const stretch = isStretch(ex.exerciseId);
  const timed = ex.kind === 'time' || findExercise(ex.exerciseId)?.kind === 'time';
  const [editSet, setEditSet] = useState<number | null>(null);
  const editSetFn = useStore((s) => s.editSet);
  const units = settings.units;
  // new or recent weight: the target sits below the range on purpose
  const building = aim.weight > 0 && now.reps < ex.targetReps && !['first', 'light', 'tired'].includes(aim.kind);
  const lk = ex.load === 'level' ? settings.levelKg : undefined;

  // the set just logged fills in; the others stay put
  const [fresh, setFresh] = useState<number | null>(null);
  const doLog = (heldReps?: number) => {
    const r = heldReps ?? reps;
    const set: SetLog = { reps: r, weight, goodForm, at: Date.now() };
    const hist = historyFor(sessions, ex.exerciseId, ex.sets);
    if (!stretch && !session.rest && isRepPB(hist, set)) flashPB(`New best: ${r} ${timed ? 's' : 'reps'}${weight ? ` at ${fmtLoad(weight, ex.load, settings.levelKg, units)}` : ''}!`);
    buzz(15);
    logSet(i, set);
    setFresh(setNo);
    const finishedAll = isLast && setNo + 1 >= ex.targetSets;
    if (restFor > 0 && !finishedAll) setRest({ end: Date.now() + restFor * 1000, length: restFor });
  };

  const [dir, setDir] = useState<'forward' | 'back'>('forward');
  const goTo = (n: number) => {
    setDir(n < i ? 'back' : 'forward');
    setFresh(null);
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
        <button className="btn small ghost" onClick={() => nav.back('/', true)}>
          <Icon name="back" size={20} /> Save & exit
        </button>
        <Whose />
        <span className="muted-small num">
          Exercise {i + 1} of {total}
        </span>
      </div>
      <Bar id={`workout:${session.id}`} value={(i + (allDone ? 1 : setNo / Math.max(1, ex.targetSets))) / total} />

      <section className="card ex-card" data-dir={dir} key={`ex-${i}-${ex.exerciseId}`} aria-label={ex.name}>
        <div className="ex-head">
          <h1>{ex.name}</h1>
          <button className="ex-pic" aria-label={`How to do ${ex.name}`} onClick={() => setInfo(true)}>
            <MiniBody id={ex.exerciseId} muscle={custom.find((c) => c.id === ex.exerciseId)?.muscle} size={64} />
            <Icon name="info" size={16} />
          </button>
        </div>
        <div className="aim" aria-label="Today’s target">
          <span className="label">{testing ? `Test set · ${fmtLoad(now.weight, ex.load, settings.levelKg, units)}` : 'Today’s target'}</span>
          <strong className="num">
            {testing ? (
              'As many clean reps as you can'
            ) : (
              <>
                {now.reps} {timed ? 's' : now.reps === 1 ? 'rep' : 'reps'} × {now.from === undefined ? ex.targetSets : ex.targetSets - 1}
                {now.weight ? ` @ ${fmtLoad(now.weight, ex.load, settings.levelKg, units)}` : ''}
              </>
            )}
          </strong>
          <span className="muted-small">{aimWhy(now, timed)}</span>
        </div>
        <p className="muted-small num" style={{ margin: 0 }}>
          {last
            ? `Last time: ${last.map((s) => chipText(s, false, lk)).join(', ')}${last.some((s) => s.weight) ? (lk ? '' : ` ${units}`) : timed ? ' sec' : ' reps'}`
            : 'First time — have fun with it.'}
          {ex.targetRepsMax && ex.targetRepsMax > ex.targetReps ? ` · ${building ? 'Building up to' : 'Range'} ${fmtReps(ex.targetReps, ex.targetRepsMax)}` : ''}
        </p>

        <div className="sets" aria-label="Sets">
          {Array.from({ length: Math.max(ex.targetSets, ex.sets.length) }, (_, k) => {
            const s = ex.sets[k];
            return (
              s ? (
                <button key={k} className={'set-chip num done' + (k === fresh ? ' fresh' : '')} onClick={() => setEditSet(k)} aria-label={`Set ${k + 1}: ${fmtSet(s, units, timed, lk)}. Tap to change`}>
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

        {aim.kind === 'top' && aim.weight > 0 && setNo === 0 && !ex.path && (
          <button className="btn small outline" onClick={() => goUp(i)}>
            Ready for {fmtLoad(+(aim.weight + weightStep(ex.load, settings.levelKg, units)).toFixed(2), ex.load, settings.levelKg, units)} · Use it today
          </button>
        )}

        {ex.why && (
          <p className="why">
            <Icon name="sparkle" size={16} />{' '}
            {ex.why}
          </p>
        )}

        {tips.length > 0 && (
          <details className="tips-box" open>
            <summary>
              <Icon name="chevron" size={16} stroke={2.4} /> Form tips
            </summary>
            <ul className="tips">
              {tips.map((t, k) => (
                <li key={k}>{t}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {i === 0 && !session.rest && session.exercises.every((e) => !e.sets.length) && <ReadyPicker value={session.readiness} />}

      {showPB && pbFlash && (
        <div className="pill pb-flash" key={`pb-${pbFlash.id}`} role="status">
          <Icon name="bolt" size={18} /> {pbFlash.text}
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
            <div className="card tight reveal">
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
          {timed && <Timer key={`hold-${i}-${setNo}`} seconds={aim.reps || reps} onDone={(held) => doLog(held)} />}
          <button className={'btn big num ' + (timed ? 'outline' : 'primary')} onClick={() => doLog()}>
            <Icon name="check" /> Log set {setNo + 1} — {fmtSet({ reps, weight }, units, timed, lk)}
          </button>
          <div className="row">
            <button className="btn outline" style={{ flex: 1 }} onClick={() => setAdjust((a) => !a)} aria-expanded={adjust}>
              {adjust ? 'Hide changes' : 'Change reps or weight'}
            </button>
            <button className="btn outline" onClick={() => setSwapping(true)}>
              Swap
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="dim" style={{ textAlign: 'center', margin: 0 }}>
            {aim.test && ex.sets[0] ? `Test done: ${fmtSet(ex.sets[0], units, timed, lk)}. Next time builds on today.` : aimHit({ ...ex, aim }) ? `Target hit: ${aimText(aim, ex, settings.levelKg, units)}` : isLast ? 'All sets done. Nice work!' : 'All sets done for this one.'}
          </p>
          {rangeTopped(ex.sets, ex.targetSets, ex.targetRepsMax) && ex.feel !== 'hard' && ex.feel !== 'pain' && (
            <p className="why" role="status">
              Top of the range on every set with good form. Ready to go up {lk ? 'a level' : 'in weight'} next time.
            </p>
          )}
          {!stretch && !session.rest && <FeelCard key={`feel-${i}-${ex.exerciseId}`} session={session} index={i} />}
          {isLast ? (
            <button className="btn primary big" onClick={finish}>
              <Icon name="check" /> Finish {session.rest ? 'stretch' : 'workout'}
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
      {info && <InfoSheet e={{ id: ex.exerciseId, name: ex.name }} tips={tips} onClose={() => setInfo(false)} />}
      {swapping && <SwapSheet session={session} index={i} onClose={() => { setSwapping(false); setRest(null); }} />}
      {editSet !== null && ex.sets[editSet] && (
        <EditSetSheet
          key={`edit-${i}-${editSet}`}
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
          nav.back('/', true);
        }}
      >
        Discard this {session.rest ? 'stretch' : 'workout'}
      </button>
    </main>
  );
}

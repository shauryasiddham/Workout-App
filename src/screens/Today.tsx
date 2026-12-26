import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { XpBar } from '../components/XpBar';
import { aimContext, readyRoutines, uid, useStore } from '../store/store';
import { aimFor, isHold } from '../domain/aim';
import { betterToday, recovery } from '../domain/recovery';
import { MUSCLE_NAMES, workOf } from '../domain/muscles';
import { reportDue } from '../domain/weekly';
import { dayKey, thisWeekCount, weekKey } from '../domain/week';
import { goalLine as weekGoalLine } from '../domain/messages';
import { weekStreak } from '../domain/streak';
import { greeting, todayRings, weekStrip } from '../domain/daily';
import { Ring } from '../components/Ring';
import { WeekStrip } from '../components/WeekStrip';
import { StepsSheet } from '../components/StepsSheet';
import { DayFood } from '../components/DayFood';
import { Icon } from '../components/Icon';
import { morningMinutes } from '../domain/morning';
import { goalLine, goalProgress } from '../domain/goals';
import { fmtLoad } from '../domain/load';
import type { Routine } from '../domain/types';
import { backupDue, saveBackup } from '../store/backup';

export function estimateMinutes(sets: number) {
  return Math.max(10, Math.round((sets * 2.5) / 5) * 5);
}

const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));

export default function Today() {
  const nav = useNavigate();
  const data = useStore((s) => s.data);
  const start = useStore((s) => s.startWorkout);
  const resolveUpdate = useStore((s) => s.resolveCoachUpdate);
  const startFresh = useStore((s) => s.startFresh);
  const dismissFresh = useStore((s) => s.dismissFreshStart);
  const markExported = useStore((s) => s.markExported);
  const snoozeBackup = useStore((s) => s.snoozeBackup);
  const [steps, setSteps] = useState(false);
  const { sessions, active, settings } = data;
  const routines = readyRoutines(data.routines);
  // recomputed when your data changes (and on each visit to Today)
  const now = useMemo(() => Date.now(), [data]);
  const rings = useMemo(() => todayRings(data, now), [data, now]);
  const strip = useMemo(() => weekStrip(data, now), [data, now]);

  const count = useMemo(() => thisWeekCount(sessions, now), [sessions, now]);
  const goal = settings.weeklyGoal;
  const streak = useMemo(() => weekStreak(sessions, goal), [sessions, goal]);
  const dateLine = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const hour = new Date().getHours();

  const hasData = data.routines.length > 0 || sessions.length > 0 || !!data.profile || data.goals.length > 0;
  const next: Routine | null = active ? routines.find((r) => r.id === active.routineId) ?? null : routines.length ? routines[data.nextRoutineIndex % routines.length] : null;

  const aims = useMemo(() => {
    if (active || !next) return [];
    const c = aimContext(data, undefined, now);
    return next.exercises.slice(0, 5).map((e) => ({ e, aim: aimFor(e, c) }));
  }, [data, active, next, now]);
  // a routine whose muscles are clearly more rested, and what's still recovering in the planned one
  const rested = useMemo(() => {
    const other = active ? null : betterToday(next, routines, sessions, data.customExercises, now);
    if (!other || !next) return null;
    const rec = recovery(sessions, data.customExercises, now);
    const busy = [...new Set(next.exercises.flatMap((e) => workOf(e.exerciseId, data.customExercises).main))].filter((m) => rec.get(m)!.state !== 'ready');
    return { other, busy: busy.slice(0, 2).map((m) => MUSCLE_NAMES[m].toLowerCase()).join(' and ') };
  }, [data, active, next, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const report = useMemo(() => reportDue(data, now), [data, now]);
  const focusLine = data.focus?.week === weekKey(now) ? data.focus.text : null;

  const go = (r: Routine | null) => {
    if (!active && r) start(r.id);
    nav('/workout');
  };

  const nearGoals = useMemo(
    () =>
      data.goals
        .filter((g) => !g.achievedAt)
        .map((g) => ({ g, p: goalProgress(g, sessions, data.attempts) }))
        .sort((a, b) => b.p.pct - a.p.pct)
        .slice(0, 2),
    [data.goals, sessions, data.attempts],
  );

  const setup = [
    { done: settings.workoutDays.length > 0, label: 'Pick your workout days', hint: 'e.g. Tue, Thu, Sun', to: '/settings/training#schedule' },
    { done: data.morning.length > 0, label: 'Build your morning routine', hint: 'Arm swings, hip circles…', to: '/morning' },
    { done: routines.length > 0, label: 'Create your workout', hint: 'Your exercises, sets, rep ranges and machine levels', to: `/routine/${data.routines[0]?.id ?? uid()}` },
    { done: data.goals.length > 0, label: 'Set a goal', hint: 'e.g. 15 clean reps @ Level 3', to: '/goals' },
  ];
  const setupLeft = setup.filter((s) => !s.done);

  const workoutLabel = rings.workout.done ? 'Done' : active ? 'In progress' : rings.workout.scheduled ? (rings.workout.anyDay ? 'Not yet' : 'Today') : 'Rest day';
  const morningFirst = !!data.morning.length && !rings.morning.done && hour < 14 && !active;

  const morningCard = data.morning.length > 0 && !rings.morning.done && (
    <section className={'card ' + (morningFirst ? 'hero' : 'tight')} aria-label="Morning routine">
      <p className="eyebrow" style={{ color: 'var(--accent)' }}>Morning mobility</p>
      <h2 style={{ fontSize: morningFirst ? 24 : 18 }}>
        {data.morning.length} moves · about {morningMinutes(data.morning)} min
      </h2>
      <p className="muted-small" style={{ margin: 0 }}>
        {data.morning
          .slice(0, 4)
          .map((m) => m.name)
          .join(' · ')}
        {data.morning.length > 4 ? ` +${data.morning.length - 4}` : ''}
      </p>
      <button className={'btn ' + (morningFirst ? 'primary big' : 'outline')} onClick={() => nav('/morning')}>
        Start morning routine
      </button>
    </section>
  );

  const showWorkoutHero = !!next && (active || rings.workout.scheduled) && !(rings.workout.done && !active);
  const exCount = active ? active.exercises.length : next?.exercises.length ?? 0;
  const totalSets = active ? active.exercises.reduce((a, e) => a + e.targetSets, 0) : next?.exercises.reduce((a, e) => a + e.sets, 0) ?? 0;
  const doneSets = active ? active.exercises.reduce((a, e) => a + e.sets.length, 0) : 0;

  const workoutCard = showWorkoutHero && next && (
    <>
      <section className="card hero" aria-label="Today's workout">
        <p className="eyebrow" style={{ color: 'var(--accent)' }}>
          {active ? 'In progress' : next.coach ? 'Today’s session' : 'Today’s workout'}
        </p>
        <h2 style={{ fontSize: 24 }}>{active ? active.routineName : next.name}</h2>
        <p className="dim" style={{ margin: 0 }}>
          {exCount} exercise{exCount === 1 ? '' : 's'} · {totalSets} sets · about {estimateMinutes(totalSets)} min
          {active ? ` · ${doneSets} done` : ''}
        </p>
        {!active && (
          <ul className="plan-list">
            <li className="muted-small">Today’s targets</li>
            {aims.map(({ e, aim }) => (
              <li key={e.id}>
                <span className="row between" style={{ gap: 8 }}>
                  <span>{e.name.replace(/ \(seconds\)$/, '')}</span>
                  <span className="num muted-small">
                    {e.sets} × {aim.reps}
                    {isHold(e) ? ' s' : ''}
                    {aim.weight ? ` · ${fmtLoad(aim.weight, e.load, settings.levelKg, settings.units)}` : ''}
                    {aim.kind === 'light' ? ' · lighter' : ''}
                  </span>
                </span>
              </li>
            ))}
            {next.exercises.length > 5 && <li className="muted-small">+ {next.exercises.length - 5} more</li>}
          </ul>
        )}
        {rested && (
          <div className="why">
            Your {rested.busy} {rested.busy.includes(' and ') || rested.busy.endsWith('s') ? 'are' : 'is'} still recovering. {rested.other.name} uses more rested muscles.{' '}
            <button className="link-btn" onClick={() => go(rested.other)}>
              Do {rested.other.name} instead
            </button>
          </div>
        )}
      </section>
      <button className={'btn big ' + (morningFirst ? 'outline' : 'primary')} onClick={() => go(next)}>
        {active ? 'Resume Workout' : 'Start Workout'}
      </button>
    </>
  );

  const others = routines.filter((r) => r.id !== next?.id || !showWorkoutHero);
  const restCard = !showWorkoutHero && !active && (
    <section className="card tight" aria-label="Workout">
      <h3>{rings.workout.done ? 'Workout done today 🎉' : 'Rest day'}</h3>
      <p className="dim" style={{ margin: 0 }}>
        {rings.workout.done ? 'Nice work. Rest and recover.' : 'Recovery is part of training. A walk and a stretch are perfect today.'}
      </p>
      {routines.length > 0 && (
        <details className="tips-box">
          <summary>
            <span className="chev" aria-hidden="true">›</span> {rings.workout.done ? 'Do another' : 'Train anyway'}
          </summary>
          <div className="stack">
            {routines.map((r) => (
              <button key={r.id} className="btn outline" style={{ justifyContent: 'space-between' }} onClick={() => go(r)}>
                <span>{r.name}</span>
                <span className="muted-small">{r.exercises.length} exercises</span>
              </button>
            ))}
          </div>
        </details>
      )}
    </section>
  );

  const focus = settings.layout === 'focus';
  const backupCard = !active && backupDue(data, now) && (
    <section className="card tight" aria-label="Backup reminder">
      <h3>Keep your progress safe</h3>
      <p className="muted-small" style={{ margin: 0 }}>
        {data.lastExportAt ? 'You’ve trained since your last backup.' : 'You have workouts worth keeping.'} Save a copy to Drive, Files or email in case something happens to your phone.
      </p>
      <div className="row">
        <button
          className="btn outline small"
          onClick={async () => {
            const how = await saveBackup(data);
            if (how !== 'cancelled') markExported();
          }}
        >
          Back up now
        </button>
        <button className="btn ghost small" onClick={snoozeBackup}>
          Later
        </button>
      </div>
    </section>
  );

  const ringsAndWeek = (
    <>
      <section className="rings card tight" aria-label="Daily reaches">
        <button className="ring-btn" onClick={() => nav('/morning')} aria-label={`Morning routine: ${rings.morning.done ? 'done' : data.morning.length ? 'not yet' : 'not set up'}`}>
          <Ring value={rings.morning.done ? 1 : 0} done={rings.morning.done} muted={!data.morning.length}>
            <span aria-hidden="true">🌅</span>
          </Ring>
          <span className="ring-label">Morning</span>
          <span className="ring-sub">{rings.morning.done ? 'Done' : data.morning.length ? 'Not yet' : 'Set up'}</span>
        </button>
        <button className="ring-btn" onClick={() => setSteps(true)} aria-label={`Steps: ${rings.steps.value} of ${rings.steps.goal}. Tap to enter`}>
          <Ring value={rings.steps.value / rings.steps.goal} done={rings.steps.done}>
            <span className="num ring-num">{compact(rings.steps.value)}</span>
          </Ring>
          <span className="ring-label">Steps</span>
          <span className="ring-sub num">{rings.steps.done ? 'Goal hit' : `of ${compact(rings.steps.goal)}`}</span>
        </button>
        <button
          className="ring-btn"
          onClick={() => (next && (active || !rings.workout.done) ? go(next) : nav(routines.length ? '/progress' : `/routine/${uid()}`))}
          aria-label={`Workout: ${workoutLabel}`}
        >
          <Ring value={rings.workout.done ? 1 : active ? doneSets / Math.max(1, totalSets) : 0} done={rings.workout.done} muted={!rings.workout.scheduled && !rings.workout.done}>
            <span aria-hidden="true">{rings.workout.scheduled || active ? '🏋️' : '🌙'}</span>
          </Ring>
          <span className="ring-label">Workout</span>
          <span className="ring-sub">{workoutLabel}</span>
        </button>
      </section>

      <section className="card tight" aria-label="Your week">
        <div className="row between">
          <h3>This week</h3>
          <span className="muted-small num">
            {count} of {goal} workouts
          </span>
        </div>
        <WeekStrip days={strip} />
        <span className="muted-small">
          {weekGoalLine(count, goal)}
          {streak > 0 ? ` · ${streak} good week${streak === 1 ? '' : 's'} in a row` : ''}
        </span>
      </section>
    </>
  );

  const setupCard = (
    <>
      {setupLeft.length > 0 && (
        <section className="card tight" aria-label="Get set up">
          <div className="row between">
            <h3>Get set up</h3>
            <span className="muted-small num">
              {setup.length - setupLeft.length} of {setup.length}
            </span>
          </div>
          <ul className="setup-list">
            {setupLeft.map((s) => (
              <li key={s.label}>
                <button className={'setup-item' + (s.done ? ' done' : '')} onClick={() => nav(s.to)} disabled={s.done}>
                  <span className="setup-check" aria-hidden="true">{s.done ? <Icon name="check" size={16} stroke={3} /> : null}</span>
                  <span style={{ flex: 1, textAlign: 'left' }}>
                    <strong>{s.label}</strong>
                    {!s.done && (
                      <>
                        <br />
                        <span className="muted-small">{s.hint}</span>
                      </>
                    )}
                  </span>
                  {!s.done && <Icon name="chevron" size={18} />}
                </button>
              </li>
            ))}
          </ul>
          {routines.length === 0 && (
            <button className="btn ghost small" onClick={() => nav('/coach')}>
              Or let the coach build a calisthenics plan
            </button>
          )}
        </section>
      )}
    </>
  );

  const foodCard = (
    <section className="card tight" aria-label="Food">
      <div className="row between">
        <h3>Food</h3>
        <button className="btn ghost small" onClick={() => nav('/food')}>
          Log and look-back <Icon name="chevron" size={16} />
        </button>
      </div>
      <DayFood day={dayKey(now)} empty="Say what you ate in your own words. No grams, no counting." />
    </section>
  );

  const extras = (
    <>
      {nearGoals.length > 0 && (
        <section className="card tight" aria-label="Goals">
          <div className="row between">
            <h3>Goals</h3>
            <button className="btn ghost small" onClick={() => nav('/goals')}>
              All goals <Icon name="chevron" size={16} />
            </button>
          </div>
          {nearGoals.map(({ g, p }) => (
            <div key={g.id} className="stack" style={{ gap: 4 }}>
              <span className="row between">
                <strong>{g.name}</strong>
                <span className="muted-small num">
                  {p.best} / {g.reps}
                </span>
              </span>
              <div className="bar" aria-hidden="true">
                <span style={{ width: `${p.pct * 100}%` }} />
              </div>
              <span className="muted-small">{goalLine(g, settings.levelKg, settings.units)}</span>
            </div>
          ))}
        </section>
      )}

      {data.profile?.coach && <XpBar />}

      {others.length > 0 && showWorkoutHero && !active && (
        <details className="tips-box quiet">
          <summary>
            <span className="chev" aria-hidden="true">›</span> Do a different routine
          </summary>
          <div className="stack">
            {others.map((r) => (
              <button key={r.id} className="btn outline" style={{ justifyContent: 'space-between' }} onClick={() => go(r)}>
                <span>{r.name}</span>
                <span className="muted-small">{r.exercises.length} exercises</span>
              </button>
            ))}
          </div>
        </details>
      )}
    </>
  );

  return (
    <main className="screen dashboard">
      <header>
        <p className="eyebrow">{dateLine}</p>
        <h1>{active ? 'Pick up where you left off.' : `${greeting(now)}.`}</h1>
        {focusLine && !active && (
          <p className="dim focus-line">
            <strong>This week’s focus:</strong> {focusLine}
          </p>
        )}
      </header>

      {!data.freshStartOffered && hasData && (
        <section className="card tight coach-card" aria-label="Start fresh">
          <h3>✨ Start fresh?</h3>
          <p className="dim" style={{ margin: 0 }}>
            Clear your old workouts, routines, coach plan and XP and start your routine from scratch. Your style and units stay. You can undo right after.
          </p>
          <div className="row">
            <button className="btn primary" onClick={startFresh}>
              Start fresh
            </button>
            <button className="btn ghost" onClick={dismissFresh}>
              Keep my data
            </button>
          </div>
        </section>
      )}

      {report && !active && (
        <section className="card tight coach-card" aria-label="Weekly report">
          <h3>{report.key === weekKey(now) ? 'Your week is ready' : 'Look back at last week'}</h3>
          <p className="dim" style={{ margin: 0 }}>
            What went well, and one thing to focus on next.
          </p>
          <button className="btn primary" onClick={() => nav(`/week/${report.key}`)}>
            See your week
          </button>
        </section>
      )}

      {data.coachUpdatePending && !active && (
        <section className="card tight coach-card" aria-label="Plan update">
          <h3>Your plan has an update</h3>
          <p className="dim" style={{ margin: 0 }}>
            You levelled up, but you’ve also edited a coach session by hand. Should the coach update it?
          </p>
          <div className="row">
            <button className="btn primary" onClick={() => resolveUpdate(true)}>
              Update my plan
            </button>
            <button className="btn ghost" onClick={() => resolveUpdate(false)}>
              Keep my changes
            </button>
          </div>
        </section>
      )}

      {focus ? (
        <>
      {morningFirst ? (
        <>
          {morningCard}
        </>
      ) : (
        <>
          {workoutCard}
          {morningCard}
        </>
      )}
      {restCard}
          {routines.length === 0 && setupCard}
          {backupCard}
          <details className="tips-box quiet more-today">
            <summary>
              <span className="chev" aria-hidden="true">›</span> More: food, your week and goals
            </summary>
            <div className="stack" style={{ gap: 'inherit' }}>
              {foodCard}
              {ringsAndWeek}
              {morningFirst && workoutCard}
              {routines.length > 0 && setupCard}
              {extras}
            </div>
          </details>
        </>
      ) : (
        <>
          {ringsAndWeek}
      {morningFirst ? (
        <>
          {morningCard}
          {workoutCard}
        </>
      ) : (
        <>
          {workoutCard}
          {morningCard}
        </>
      )}
      {restCard}
          {foodCard}
          {setupCard}
          {backupCard}
          {extras}
        </>
      )}

      {steps && <StepsSheet onClose={() => setSteps(false)} />}
    </main>
  );
}

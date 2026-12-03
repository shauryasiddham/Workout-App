import { Navigate, useNavigate } from 'react-router-dom';
import { XpBar } from '../components/XpBar';
import { useStore } from '../store/store';
import { thisWeekCount } from '../domain/week';
import { goalLine, todayMessage } from '../domain/messages';
import { WeekDots } from '../components/WeekDots';
import { weekStreak } from '../domain/streak';
import { readyRoutines, uid } from '../store/store';

export function estimateMinutes(sets: number) {
  return Math.max(10, Math.round((sets * 2.5) / 5) * 5);
}

export default function Today() {
  const nav = useNavigate();
  const data = useStore((s) => s.data);
  const start = useStore((s) => s.startWorkout);
  const dismissCoach = useStore((s) => s.dismissCoachPrompt);
  const resolveUpdate = useStore((s) => s.resolveCoachUpdate);
  const { sessions, active, settings } = data;
  const routines = readyRoutines(data.routines);

  const count = thisWeekCount(sessions);
  const goal = settings.weeklyGoal;
  const streak = weekStreak(sessions, goal);
  const dayName = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  const seed = new Date().getDate();

  const brandNew = !data.profile && !data.coachPromptDismissed && data.routines.length === 0 && sessions.length === 0 && !active;
  if (brandNew) return <Navigate to="/coach" replace />;

  const coachCard =
    !data.profile && !data.coachPromptDismissed ? (
      <section className="card tight coach-card" aria-label="Calisthenics coach">
        <h3>🧗 New: your own coach</h3>
        <p className="dim" style={{ margin: 0 }}>
          Tell it what equipment you have and what you’d like to work toward, and it builds a step-by-step plan that levels up with you. Your current routines stay as they are.
        </p>
        <div className="row">
          <button className="btn primary" onClick={() => nav('/coach')}>
            Set up the coach
          </button>
          <button className="btn ghost" onClick={dismissCoach}>
            Not now
          </button>
        </div>
      </section>
    ) : null;

  if (routines.length === 0 && !active) {
    return (
      <main className="screen">
        <p className="eyebrow">{dayName}</p>
        <h1>{data.routines.length ? 'Almost there! Add some exercises.' : 'Welcome! Let’s set up your first workout.'}</h1>
        <div className="card empty">
          <div style={{ fontSize: 44 }} aria-hidden="true">🏋️</div>
          <h2>No routines yet</h2>
          <p className="dim" style={{ margin: 0 }}>
            Build a routine from common exercises (with form tips) or add your own. It takes about a minute.
          </p>
          {data.routines.length > 0 ? (
            <button className="btn primary big" onClick={() => nav(`/routine/${data.routines[0].id}`)}>
              Finish “{data.routines[0].name}”
            </button>
          ) : (
            <button className="btn primary big" onClick={() => nav(`/routine/${uid()}`)}>
              Create your first routine
            </button>
          )}
          <button className="btn outline" onClick={() => nav('/coach')}>
            {data.profile ? 'Update my coach plan' : 'Let the coach build one'}
          </button>
        </div>
      </main>
    );
  }

  const next = active
    ? routines.find((r) => r.id === active.routineId) ?? null
    : routines[data.nextRoutineIndex % routines.length];
  const name = active ? active.routineName : next!.name;
  const exCount = active ? active.exercises.length : next!.exercises.length;
  const totalSets = active
    ? active.exercises.reduce((a, e) => a + e.targetSets, 0)
    : next!.exercises.reduce((a, e) => a + e.sets, 0);
  const doneSets = active ? active.exercises.reduce((a, e) => a + e.sets.length, 0) : 0;

  const go = () => {
    if (!active && next) start(next.id);
    nav('/workout');
  };

  return (
    <main className="screen">
      <p className="eyebrow">{dayName}</p>
      <h1>{active ? 'Pick up where you left off.' : todayMessage(count, goal, seed)}</h1>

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

      <section className="card hero" aria-label="Today's workout">
        <p className="eyebrow" style={{ color: 'var(--accent)' }}>
          {active ? 'In progress' : next?.coach ? 'Today’s session' : 'Today’s workout'}
        </p>
        <h2 style={{ fontSize: 26 }}>{name}</h2>
        <p className="dim" style={{ margin: 0 }}>
          {exCount} exercise{exCount === 1 ? '' : 's'} · {totalSets} sets · about {estimateMinutes(totalSets)} min
          {active ? ` · ${doneSets} done` : ''}
        </p>
        {!active && next && next.exercises.length > 0 && (
          <ul className="tips" style={{ listStyle: 'none', padding: 0 }}>
            {next.exercises.slice(0, 4).map((e) => (
              <li key={e.id}>
                {e.name} <span className="num">· {e.sets}×{e.reps}{e.weight ? ` @ ${e.weight} ${settings.units}` : ''}</span>
              </li>
            ))}
            {next.exercises.length > 4 && <li>+ {next.exercises.length - 4} more</li>}
          </ul>
        )}
      </section>

      <button className="btn primary big" onClick={go} disabled={!active && (!next || next.exercises.length === 0)}>
        {active ? 'Resume Workout' : 'Start Workout'}
      </button>

      {data.profile?.coach && <XpBar />}

      {coachCard}

      <section className="card tight" aria-label="This week">
        <div className="row between">
          <div className="stack" style={{ gap: 2 }}>
            <span className="label">This week</span>
            <span className="num" style={{ fontSize: 28, fontWeight: 750 }}>
              {count} <span className="dim" style={{ fontSize: 18, fontWeight: 600 }}>of {goal}</span>
            </span>
          </div>
          <WeekDots count={count} goal={goal} />
        </div>
        <span className="muted-small">
          {goalLine(count, goal)}
          {streak > 0 ? ` · ${streak} good week${streak === 1 ? '' : 's'} in a row` : ''}
        </span>
      </section>

      {routines.length > 1 && !active && (
        <details className="tips-box card tight">
          <summary>
            <span className="chev" aria-hidden="true">›</span> Do a different routine
          </summary>
          <div className="stack">
            {routines
              .filter((r) => r.id !== next?.id)
              .map((r) => (
                <button
                  key={r.id}
                  className="btn outline"
                  style={{ justifyContent: 'space-between' }}
                  onClick={() => {
                    start(r.id);
                    nav('/workout');
                  }}
                >
                  <span>{r.name}</span>
                  <span className="muted-small">{r.exercises.length} exercises</span>
                </button>
              ))}
          </div>
        </details>
      )}
    </main>
  );
}

import { useMemo, useState } from 'react';
import { useNav } from '../nav';
import type { Session } from '../domain/types';
import { useStore } from '../store/store';
import { reviewWorkout } from '../domain/review';
import { thisWeekCount } from '../domain/week';
import { finishMessage } from '../domain/messages';
import { levelName, pathById, resolveLevel } from '../domain/paths';
import { sessionXp } from '../domain/xp';
import { currentWeight, trainingTime, workoutCalories } from '../domain/body';
import { fmtLoad } from '../domain/load';
import { Celebration } from './Celebration';
import { Icon } from './Icon';
import { Whose } from './People';
import { WeekDots } from './WeekDots';
import { BodyMap } from './body/BodyMap';
import { StuckCard } from './StuckCard';
import { FeelPicker, StepAction } from './FeelPicker';

const TONES = { up: 'levelup', keep: 'target', ease: 'feather', stop: 'hurt' } as const;

/** What a finished workout did for you, and what to do next. Also opens later from Progress. */
export function WorkoutReview({ session }: { session: Session }) {
  const data = useStore((s) => s.data);
  const setFeel = useStore((s) => s.setFeel);
  const setNote = useStore((s) => s.setNote);
  const addToRoutine = useStore((s) => s.addToRoutine);
  const [span, setSpan] = useState<'one' | 'week'>('one');
  const [showRatings, setShowRatings] = useState(false);
  // Routine edits made from here shouldn't reshuffle the suggestions under your finger.
  const review = useMemo(() => reviewWorkout(session, data), [session, data.sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const [gaps] = useState(review.gaps);
  const at = session.finishedAt ?? Date.now();
  const week = useMemo(() => data.sessions.filter((s) => (s.finishedAt ?? 0) > at - 7 * 86_400_000 && (s.finishedAt ?? 0) <= at), [data.sessions, at]);
  const one = useMemo(() => [session], [session]);
  const routine = data.routines.find((r) => r.id === session.routineId);

  return (
    <>
      <section className="card tight" aria-label="Muscles worked">
        <h3>What you worked</h3>
        <div className="segmented" role="group" aria-label="Time span">
          <button aria-pressed={span === 'one'} onClick={() => setSpan('one')}>
            This workout
          </button>
          <button aria-pressed={span === 'week'} onClick={() => setSpan('week')}>
            Last 7 days
          </button>
        </div>
        <BodyMap key={span} sessions={span === 'one' ? one : week} days={span === 'one' ? 0 : 7} />
      </section>

      {review.highlights.length > 0 && (
        <section className="card tight" aria-label="What went well">
          <h3>What went well</h3>
          <ul className="ticks">
            {review.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </section>
      )}

      {review.next.length > 0 && (
        <section className="card tight" aria-label="Your next level">
          <h3>Your next level</h3>
          {review.next.map((n) => (
            <div key={`${n.index}-${n.exerciseId}`} className="next-row">
              <span className={`mark ${n.tone}`}><Icon name={TONES[n.tone]} size={18} /></span>
              <div className="stack" style={{ gap: 6, flex: 1, alignItems: 'flex-start' }}>
                <span>
                  <strong>{n.name}</strong>
                  <br />
                  <span className="dim">{n.text}</span>
                </span>
                <StepAction step={n} routineId={session.routineId} />
              </div>
            </div>
          ))}
        </section>
      )}

      {gaps.length > 0 && (
        <section className="card tight" aria-label="What you're missing">
          <h3>{review.early ? 'Not covered yet' : 'What you’re missing'}</h3>
          <p className="muted-small" style={{ margin: 0 }}>
            {review.early ? 'Ideas for rounding out your routine.' : 'Little or no work here in the last 14 days.'}
          </p>
          {gaps.map((g) => {
            const has = routine?.exercises.some((e) => e.exerciseId === g.suggestion?.id);
            return (
              <div key={g.muscle} className="row between">
                <span>
                  <strong>{g.name}</strong>
                  <br />
                  <span className="muted-small">
                    {g.suggestion ? `Try ${g.suggestion.name.replace(/ \(seconds\)$/, '')}` : 'Needs equipment you haven’t added yet'}
                  </span>
                </span>
                {g.suggestion &&
                  routine &&
                  (has ? (
                    <span className="muted-small" role="status"><Icon name="check" size={15} /> Added</span>
                  ) : (
                    <button className="btn small outline" aria-label={`Add ${g.suggestion.name} to ${routine.name}`} onClick={() => addToRoutine(routine.id, g.suggestion!)}>
                      Add
                    </button>
                  ))}
              </div>
            );
          })}
        </section>
      )}

      <section className="card tight" aria-label="Ratings and note">
        <h3>How it felt</h3>
        <button className="btn small outline" aria-expanded={showRatings} onClick={() => setShowRatings((v) => !v)}>
          {showRatings ? 'Hide ratings' : session.exercises.some((e) => e.feel) ? 'See or change ratings' : 'Rate the exercises'}
        </button>
        {showRatings &&
          session.exercises.map((e, i) => (
            <div key={i} className="stack" style={{ gap: 6 }}>
              <strong>{e.name.replace(/ \(seconds\)$/, '')}</strong>
              <FeelPicker name={e.name} value={e.feel} onChange={(f) => setFeel(session.id, i, f)} />
            </div>
          ))}
        <div className="field">
          <label htmlFor="note">Note (optional)</label>
          <textarea id="note" className="input" rows={2} placeholder="Slept well, knee felt fine…" value={session.note ?? ''} onChange={(e) => setNote(session.id, e.target.value)} />
        </div>
      </section>
    </>
  );
}

export function FinishView({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const session = useStore((s) => s.data.sessions.find((x) => x.id === sessionId));
  const sessions = useStore((s) => s.data.sessions);
  const { weeklyGoal: goal, units, levelKg } = useStore((s) => s.data.settings);
  const coach = useStore((s) => s.coachResult);
  const profile = useStore((s) => s.data.profile);
  const stepBack = useStore((s) => s.stepBack);
  const goals = useStore((s) => s.data.goals);
  const kg = useStore((s) => currentWeight(s.data.body));
  const [steppedBack, setSteppedBack] = useState<string[]>([]);
  const nav = useNav();
  if (!session) return null;

  const review = coach?.sessionId === session.id ? coach : null;
  const reachedGoals = goals.filter((g) => review?.goalsReached.includes(g.id));
  const count = thisWeekCount(sessions);
  const sets = session.exercises.reduce((a, e) => a + e.sets.length, 0);
  const time = trainingTime(session);
  const volume = session.exercises.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.reps * s.weight, 0), 0);
  const kcal = kg ? workoutCalories(session, kg) : 0;

  return (
    <main className="screen full finish">
      <Celebration />
      <header style={{ textAlign: 'center' }}>
        <h1>{reachedGoals.length ? 'Goal reached!' : review?.ups.length ? 'Level up!' : finishMessage(session.startedAt)}</h1>
        <p className="dim" style={{ margin: '6px 0 0' }}>
          {session.routineName} complete
          {profile?.coach ? <span className="num"> · +{sessionXp(session) + (review?.ups.length ?? 0) * 100} XP</span> : null}
        </p>
        <Whose />
      </header>

      <section className="card tight" aria-label="Summary">
        <div className="sum-row">
          <span><strong className="num">{sets}</strong> sets</span>
          <span>{time.estimated && '≈ '}<strong className="num">{Math.round(time.minutes)}</strong> min</span>
          {volume > 0 && <span><strong className="num">{Math.round(volume).toLocaleString()}</strong> {units} lifted</span>}
          {kcal > 0 && <span className="num">≈ {kcal} kcal</span>}
        </div>
        <div className="row between">
          <span className="muted-small num">{count >= goal ? `${count} of ${goal} this week. Goal reached!` : `${count} of ${goal} this week`}</span>
          <WeekDots count={count} goal={goal} />
        </div>
      </section>

      {reachedGoals.map((g) => (
        <div key={g.id} className="card tight level-up" role="status">
          <span className="mark up"><Icon name="target" size={20} /></span>
          <span style={{ flex: 1 }}>
            <strong>Goal reached: {g.name}</strong>
            <br />
            <span className="muted-small">
              {g.reps} clean reps{g.weight ? ` @ ${fmtLoad(g.weight, g.load, levelKg, units)}` : ''}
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
              <span className="mark up"><Icon name={p.icon} size={20} /></span>
              <span>
                <strong>{p.goal}: level passed</strong>
                <br />
                <span className="muted-small">
                  {next && resolveLevel(next, profile.gear)
                    ? `Next: ${levelName(next, profile.gear)}, ${next.sets} × ${next.target}${resolveLevel(next, profile.gear)!.kind === 'time' ? ' s' : ''}. Your plan is updated.`
                    : u.to >= p.levels.length
                      ? p.doneTitle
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

      <StuckCard only={session.exercises.map((e) => e.exerciseId)} />
      <WorkoutReview session={session} />

      <button className="btn primary big" onClick={onDone}>
        Done
      </button>
    </main>
  );
}

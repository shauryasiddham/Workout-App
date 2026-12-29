import { dateText } from '../domain/dates';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNav } from '../nav';
import { BarChart } from '../components/charts/BarChart';
import { Calendar } from '../components/charts/Calendar';
import { useStore } from '../store/store';
import { TopLine } from '../components/AskButton';
import { addDays, dayKey, recentWeeks, thisWeekCount, trainingDays, weekKey, weeklyVolume } from '../domain/week';
import { reportWeeks } from '../domain/weekly';
import { weekStreak } from '../domain/streak';
import { badgesOf } from '../prepare';
import { Step, Steps } from '../components/Steps';
import { bestsByExercise } from '../domain/records';
import type { Session } from '../domain/types';
import { WeekDots } from '../components/WeekDots';
import { Icon } from '../components/Icon';
import { XpBar } from '../components/XpBar';
import { SkillsSection } from './SkillPath';
import { morningsThisWeek, stepHistory } from '../domain/daily';
import { BodyStats } from '../components/BodyStats';
import { BodyMap, RecoveryMap, WeeksMap } from '../components/body/BodyMap';
import { StuckCard } from '../components/StuckCard';
import { toughOnes } from '../domain/review';
import { findExercise } from '../domain/library';
import { fmtLoad } from '../domain/load';

const ThenVsNow = lazy(() => import('../components/ThenVsNow').then((m) => ({ default: m.ThenVsNow })));

const isHold = (id: string) => findExercise(id)?.kind === 'time';
const loadOf = (sessions: Session[], id: string) =>
  sessions.flatMap((s) => s.exercises).filter((e) => e.exerciseId === id).pop()?.load;

export default function Progress() {
  const sessions = useStore((s) => s.data.sessions);
  const settings = useStore((s) => s.data.settings);
  const profile = useStore((s) => s.data.profile);
  const levelLog = useStore((s) => s.data.levelLog);
  const daily = useStore((s) => s.data.daily);
  const morning = useStore((s) => s.data.morning);
  const [allBests, setAllBests] = useState(false);
  const [allRecent, setAllRecent] = useState(false);
  const steps = useMemo(() => stepHistory(daily, 30), [daily]);
  const hasSteps = steps.some((d) => d.steps > 0);
  const stepDaysHit = steps.filter((d) => d.steps >= settings.stepGoal).length;
  const goal = settings.weeklyGoal;
  const count = useMemo(() => thisWeekCount(sessions), [sessions]);
  const streak = useMemo(() => weekStreak(sessions, goal), [sessions, goal]);
  const weeks = useMemo(() => recentWeeks(sessions, goal, 12), [sessions, goal]);
  const badges = useMemo(() => badgesOf({ sessions, settings, profile, levelLog }), [sessions, settings, profile, levelLog]);
  const bests = useMemo(() => bestsByExercise(sessions), [sessions]);
  const recent = useMemo(() => [...sessions].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, 10), [sessions]);
  const earned = badges.filter((b) => b.earned).length;
  const nav = useNav();
  const days = useMemo(() => trainingDays(sessions), [sessions]);
  const restLog = useStore((s) => s.data.restLog);
  const easy = useMemo(() => new Set(restLog.map((s) => dayKey(s.finishedAt!))), [restLog]);
  const volume = useMemo(() => weeklyVolume(sessions, 12), [sessions]);
  const hasVolume = volume.some((v) => v.volume > 0);
  const wkLabel = (t: number) => dateText(t, { month: 'numeric', day: 'numeric' });
  const wkTitle = (t: number, i: number, n: number) => (i === n - 1 ? 'This week' : `Week of ${dateText(t, { month: 'short', day: 'numeric' })}`);

  return (
    <main className="screen">
      <TopLine>Progress</TopLine>
      <h1>{sessions.length === 0 ? 'Your progress will show up here.' : streak > 0 ? 'You’re building a habit.' : 'Every workout counts.'}</h1>

      <Steps first={4}>
      {profile?.coach && <XpBar />}
      <SkillsSection />

      <div className="stat-grid">
        <div className="stat">
          <span className="label">This week</span>
          <span className="big-number num">
            {count}
            <span className="big-unit">of {goal}</span>
          </span>
          <WeekDots count={count} goal={goal} />
        </div>
        <div className="stat">
          <span className="label">Week streak</span>
          <span className="big-number num">{streak}</span>
          <span className="muted-small">Rest days never break it</span>
        </div>
      </div>

      {sessions.length > 0 && <MusclesCard sessions={sessions} />}
      <StuckCard />
      <ToughCard />
      <Suspense fallback={null}>
        <ThenVsNow />
      </Suspense>
      <WeeksCard />

      <Step>{() => (
        <section className="card tight" aria-label="Workouts per week">
        <div className="row between">
          <h3>Workouts per week</h3>
          <span className="muted-small num">{weeks.filter((w) => w.met).length} of 12 weeks hit the goal</span>
        </div>
        <BarChart
          label="Workouts per week, last 12 weeks"
          goal={goal}
          format={(n) => String(Math.round(n))}
          bars={weeks.map((w, i) => ({ label: wkLabel(w.start), title: wkTitle(w.start, i, weeks.length), value: w.count, current: i === weeks.length - 1 }))}
        />
      </section>
      )}</Step>

      {hasSteps && (
        <Step>{() => (
        <section className="card tight" aria-label="Steps per day">
          <div className="row between">
            <h3>Steps per day</h3>
            <span className="muted-small num">{stepDaysHit} of 30 days at {settings.stepGoal.toLocaleString()}</span>
          </div>
          <BarChart
            label="Steps per day, last 30 days"
            goal={settings.stepGoal}
            unit=" steps"
            bars={steps.map((d, i) => ({
              label: dateText(d.t, { month: 'numeric', day: 'numeric' }),
              title: i === steps.length - 1 ? 'Today' : dateText(d.t, { weekday: 'short', month: 'short', day: 'numeric' }),
              value: d.steps,
              current: i === steps.length - 1,
            }))}
          />
        </section>
        )}</Step>
      )}

      {morning.length > 0 && (
        <section className="card tight row between" aria-label="Morning routine">
          <span>
            <h3>Morning routine</h3>
            <span className="muted-small">No streak to break, just a weekly count</span>
          </span>
          <span className="big-number num">
            {morningsThisWeek(daily)}
            <span className="big-unit">of 7</span>
          </span>
        </section>
      )}

      <BodyStats />

      <Step>{() => (
        <section className="card tight" aria-label="Consistency">
        <h3>Consistency</h3>
        <Calendar days={days} easy={easy} weeks={16} />
      </section>
      )}</Step>

      <Step>{() => (
        <section className="card tight" aria-label="Training volume">
        <div className="row between">
          <h3>{hasVolume ? 'Training volume' : 'Sets per week'}</h3>
          <span className="muted-small">{hasVolume ? `reps × weight, ${settings.units}` : 'last 12 weeks'}</span>
        </div>
        <BarChart
          label={hasVolume ? `Weekly training volume in ${settings.units}` : 'Sets per week'}
          unit={hasVolume ? ` ${settings.units}` : ' sets'}
          bars={volume.map((v, i) => ({ label: wkLabel(v.start), title: wkTitle(v.start, i, volume.length), value: hasVolume ? v.volume : v.sets, current: i === volume.length - 1 }))}
        />
      </section>
      )}</Step>

      {bests.length > 0 && (
        <Step>{() => (
        <section aria-label="Personal bests" className="stack">
          <h3>Personal bests <span className="muted-small">(good form · tap for a chart)</span></h3>
          <div className="list">
            {(allBests ? bests : bests.slice(0, 5)).map((b) => (
              <button key={b.exerciseId} className="list-item" onClick={() => nav(`/progress/exercise/${encodeURIComponent(b.exerciseId)}`)} aria-label={`${b.name} strength chart`}>
                <span style={{ flex: 1 }}>{b.name.replace(/ \(seconds\)$/, '')}</span>
                <strong className="num">
                  {b.reps} {isHold(b.exerciseId) ? 's' : 'reps'}{b.weight ? ` @ ${fmtLoad(b.weight, loadOf(sessions, b.exerciseId), settings.levelKg, settings.units)}` : ''}
                </strong>
                <Icon name="chevron" size={18} />
              </button>
            ))}
          </div>
          {bests.length > 5 && (
            <button className="btn ghost small" onClick={() => setAllBests((v) => !v)}>
              {allBests ? 'Show less' : `Show all ${bests.length}`}
            </button>
          )}
        </section>
        )}</Step>
      )}

      <Step>{() => (
        <section className="card tight" aria-label="Badges">
        <div className="row between">
          <h3>Badges</h3>
          <span className="muted-small num">{earned} of {badges.length}</span>
        </div>
        <div className="badges">
          {badges.map((b) => (
            <div key={b.id} className={'badge' + (b.earned ? '' : ' locked')} aria-label={`${b.name}: ${b.description}${b.earned ? ', earned' : ', not yet'}`}>
              <span className="badge-disc"><Icon name={b.earned ? b.icon : 'lock'} size={22} stroke={1.7} /></span>
              <span>{b.name}</span>
              <small>{b.description}</small>
            </div>
          ))}
        </div>
      </section>
      )}</Step>

      {recent.length > 0 && (
        <Step>{() => (
        <section aria-label="Recent workouts" className="stack">
          <h3>Recent workouts</h3>
          <div className="list">
            {(allRecent ? recent : recent.slice(0, 4)).map((s) => (
              <button key={s.id} className="list-item" onClick={() => nav(`/progress/workout/${s.id}`)}>
                <span style={{ flex: 1 }}>
                  <strong>{s.routineName}</strong>
                  <br />
                  <span className="muted-small">
                    {dateText(s.finishedAt!, { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
                    {s.exercises.reduce((a, e) => a + e.sets.length, 0)} sets
                  </span>
                </span>
                <Icon name="chevron" size={20} />
              </button>
            ))}
          </div>
          {recent.length > 4 && (
            <button className="btn ghost small" onClick={() => setAllRecent((v) => !v)}>
              {allRecent ? 'Show less' : 'Show more'}
            </button>
          )}
        </section>
        )}</Step>
      )}
      </Steps>
    </main>
  );
}

/** Every week you can look back on, newest first. */
function WeeksCard() {
  const data = useStore((s) => s.data);
  const nav = useNav();
  const [all, setAll] = useState(false);
  const weeks = useMemo(() => reportWeeks(data), [data]);
  if (!weeks.length) return null;
  const day = (t: number) => dateText(t, { month: 'short', day: 'numeric' });
  return (
    <section aria-label="Weekly reports" className="stack">
      <h3>Weekly reports</h3>
      <div className="list">
        {(all ? weeks : weeks.slice(0, 3)).map((w) => (
          <button key={w} className="list-item" onClick={() => nav(`/week/${weekKey(w)}`)}>
            <span style={{ flex: 1 }} className="num">
              {weekKey(w) === weekKey(Date.now()) ? 'This week so far' : `${day(w)} – ${day(addDays(w, 6))}`}
            </span>
            <Icon name="chevron" size={20} />
          </button>
        ))}
      </div>
      {weeks.length > 3 && (
        <button className="btn ghost small" onClick={() => setAll((v) => !v)}>
          {all ? 'Show less' : `Show all ${weeks.length}`}
        </button>
      )}
    </section>
  );
}

function MusclesCard({ sessions }: { sessions: Session[] }) {
  const [days, setDays] = useState<7 | 30 | 'rest' | 'weeks'>(7);
  const shown = useMemo(() => sessions.filter((s) => (s.finishedAt ?? 0) > Date.now() - (typeof days === 'number' ? days : 3) * 86_400_000), [sessions, days]);
  return (
    <section className="card tight" aria-label="Muscles worked">
      <h3>Muscles worked</h3>
      <div className="segmented" role="group" aria-label="View">
        {([7, 30, 'rest', 'weeks'] as const).map((d) => (
          <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>
            {d === 'rest' ? 'Recovery' : d === 'weeks' ? 'By week' : `${d} days`}
          </button>
        ))}
      </div>
      {days === 'weeks' ? <WeeksMap /> : days === 'rest' ? <RecoveryMap sessions={shown} /> : <BodyMap key={days} sessions={shown} days={days} />}
    </section>
  );
}

/** Exercises rated hard or painful more than once, with something kinder to try. */
function ToughCard() {
  const data = useStore((s) => s.data);
  const swap = useStore((s) => s.applyChange);
  const rows = useMemo(() => toughOnes(data), [data]);
  if (!rows.length) return null;
  return (
    <section className="card tight" aria-label="How exercises feel">
      <h3>How exercises feel</h3>
      <p className="muted-small" style={{ margin: 0 }}>From your ratings. Swapping is a smart move, not a step back.</p>
      {rows.map((r) => {
        const routine = data.routines.find((x) => x.exercises.some((e) => e.exerciseId === r.exerciseId));
        const to = r.easier;
        return (
          <div key={r.exerciseId} className="row between">
            <span>
              <strong>{r.name}</strong>
              <br />
              <span className="muted-small">
                {[r.pain ? `Hurt ${r.pain}×` : '', r.hard ? `Too hard ${r.hard}×` : ''].filter(Boolean).join(' · ')}
                {to ? ` · Try ${to.name.replace(/ \(seconds\)$/, '')}` : ''}
              </span>
            </span>
            {to && routine && (
              <button className="btn small outline" aria-label={`Swap ${r.name} for ${to.name}`} onClick={() => swap(routine.id, r.exerciseId, { kind: 'swap', to })}>
                Swap
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}

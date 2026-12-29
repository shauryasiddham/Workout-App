import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useNav } from '../nav';
import { lastWeights, uid, useStore } from '../store/store';
import { GEAR, type Gear } from '../domain/gear';
import { ALL_PATHS, PLACEMENT, placement, planMinutes, planSessions, SESSION_NAMES } from '../domain/coach';
import { pathById } from '../domain/paths';
import type { PathId, Profile } from '../domain/types';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Bar';
import { Stepper } from '../components/Stepper';
import { NumberInput } from '../components/NumberInput';

interface Draft {
  step: number;
  gear: Gear[];
  goals: PathId[];
  answers: Partial<Record<PathId, number>>;
  /** keep current levels instead of re-placing (editing from Settings) */
  keepLevels: boolean;
  weeklyGoal: number;
  minutes: Profile['sessionMinutes'];
  bodyweight: number;
}

const DRAFT_KEY = 'coach';
const STEPS = ['Equipment', 'Goals', 'Level check', 'Schedule', 'Your plan'];

/** "Let's set you up": equipment → goals → level check → schedule → plan. Also used to edit the plan from Settings. */
export default function Onboarding() {
  const nav = useNav();
  const [params] = useSearchParams();
  const editing = params.get('edit') === '1';
  const data = useStore((s) => s.data);
  const setDraft = useStore((s) => s.setDraft);
  const setupCoach = useStore((s) => s.setupCoach);
  const updateCoach = useStore((s) => s.updateCoach);
  const dismiss = useStore((s) => s.dismissCoachPrompt);
  const profile = data.profile;

  const [d, setD] = useState<Draft>(() => {
    const saved = data.drafts[DRAFT_KEY]?.json;
    if (saved && !editing) {
      try {
        return JSON.parse(saved) as Draft;
      } catch {
        /* start fresh */
      }
    }
    return {
      step: params.get('step') ? Number(params.get('step')) : 0,
      gear: profile?.gear ?? ['floor'],
      goals: profile?.goals ?? [...ALL_PATHS],
      answers: {},
      keepLevels: !!profile && params.get('step') !== '2',
      weeklyGoal: data.settings.weeklyGoal,
      minutes: profile?.sessionMinutes ?? 25,
      bodyweight: profile?.bodyweight ?? 0,
    };
  });

  // Autosave so leaving halfway never loses your answers.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!editing) setDraft(DRAFT_KEY, { json: JSON.stringify(d) });
  }, [d, editing, setDraft]);

  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const go = (step: number) => {
    set({ step });
    window.scrollTo(0, 0);
  };

  const newProfile: Profile = useMemo(() => {
    const placed = placement(d.answers);
    return {
      gear: d.gear,
      goals: d.goals,
      paths: d.keepLevels && profile ? profile.paths : placed,
      sessionMinutes: d.minutes,
      bodyweight: d.bodyweight > 0 ? d.bodyweight : undefined,
      coach: true,
    };
  }, [d, profile]);

  const plan = useMemo(() => planSessions(newProfile, d.weeklyGoal, lastWeights(data.sessions)), [newProfile, d.weeklyGoal, data.sessions]);

  const leave = () => {
    if (!editing) setDraft(DRAFT_KEY, null);
  };

  const back = () => {
    if (d.step > 0) go(d.step - 1);
    else nav.back('/');
  };

  const finish = () => {
    if (editing) updateCoach({ ...newProfile }, d.weeklyGoal);
    else setupCoach(newProfile, d.weeklyGoal);
    leave();
    nav('/', { replace: true });
  };

  const buildOwn = () => {
    dismiss();
    leave();
    nav(`/routine/${uid()}`, { replace: true });
  };

  const toggleGear = (g: Gear) =>
    set({ gear: d.gear.includes(g) ? d.gear.filter((x) => x !== g) : [...d.gear, g] });
  const toggleGoal = (p: PathId) =>
    set({ goals: d.goals.includes(p) ? d.goals.filter((x) => x !== p) : ALL_PATHS.filter((x) => x === p || d.goals.includes(x)) });

  const showBodyweight = d.goals.includes('pull') && (d.gear.includes('lat-pulldown') || d.gear.includes('cable'));
  const questions = PLACEMENT.filter((q) => d.goals.includes(q.path));

  return (
    <main className="screen full onboarding">
      <div className="row between">
        <button className="btn ghost small" onClick={back}>
          <Icon name="back" size={18} /> Back
        </button>
        <span className="muted-small" aria-live="polite">
          Step {d.step + 1} of {STEPS.length} · {STEPS[d.step]}
        </span>
      </div>
      <Bar id="coach-steps" value={(d.step + 1) / STEPS.length} />

      {d.step === 0 && (
        <>
          <h1>What equipment do you have?</h1>
          <p className="dim" style={{ margin: 0 }}>
            Tap everything you can use. You’ll only get exercises you can actually do.
          </p>
          <div className="gear-grid" role="group" aria-label="Your equipment">
            {GEAR.map((g) => {
              const on = g.id === 'floor' || d.gear.includes(g.id);
              return (
                <button
                  key={g.id}
                  className="gear-btn"
                  aria-pressed={on}
                  disabled={g.id === 'floor'}
                  onClick={() => toggleGear(g.id)}
                >
                  <span className="mark"><Icon name={g.icon} size={22} /></span>
                  <span>
                    <span className="gear-name">{g.label}</span>
                    {g.hint && <span className="muted-small" style={{ display: 'block' }}>{g.hint}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <button className="btn primary big" onClick={() => go(1)}>
            Next
          </button>
        </>
      )}

      {d.step === 1 && (
        <>
          <h1>What do you want to work toward?</h1>
          <p className="dim" style={{ margin: 0 }}>
            Each goal is a step-by-step path. Pick as many as you like.
          </p>
          <div className="stack" role="group" aria-label="Your goals">
            {ALL_PATHS.map((pid) => {
              const p = pathById(pid);
              return (
                <button key={pid} className="gear-btn wide" aria-pressed={d.goals.includes(pid)} onClick={() => toggleGoal(pid)}>
                  <span className="mark"><Icon name={p.icon} size={22} /></span>
                  <span>
                    <span className="gear-name">{p.goal}</span>
                    <span className="muted-small" style={{ display: 'block' }}>
                      {p.levels.length} levels, starting where you are
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button className="btn primary big" disabled={d.goals.length === 0} onClick={() => go(profile && editing && d.keepLevels ? 3 : 2)}>
            Next
          </button>
          {profile && editing && (
            <button className="btn outline" onClick={() => { set({ keepLevels: false }); go(2); }}>
              Redo the level check
            </button>
          )}
        </>
      )}

      {d.step === 2 && (
        <>
          <h1>Quick level check</h1>
          <p className="dim" style={{ margin: 0 }}>
            Be honest, not heroic. Starting easy is fine; you’ll level up quickly.
          </p>
          {questions.map((q) => (
            <section key={q.path} className="card tight" aria-labelledby={`q-${q.path}`}>
              <h3 id={`q-${q.path}`} className="with-icon">
                <Icon name={pathById(q.path).icon} size={20} /> {q.question}
              </h3>
              <div className="stack" role="radiogroup" aria-labelledby={`q-${q.path}`} style={{ gap: 6 }}>
                {q.options.map((o, i) => {
                  const on = (d.answers[q.path] ?? 0) === i;
                  return (
                    <button
                      key={o.label}
                      role="radio"
                      aria-checked={on}
                      className="choice"
                      onClick={() => set({ answers: { ...d.answers, [q.path]: i }, keepLevels: false })}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <button className="btn primary big" onClick={() => { set({ keepLevels: false }); go(3); }}>
            Next
          </button>
        </>
      )}

      {d.step === 3 && (
        <>
          <h1>Your schedule</h1>
          <section className="card tight">
            <Stepper label="Workouts per week" value={d.weeklyGoal} step={1} min={1} onChange={(v) => set({ weeklyGoal: Math.min(7, Math.max(1, Math.round(v))) })} />
            <span className="muted-small">This is your weekly goal. Rest days never break your streak.</span>
          </section>
          <section className="card tight">
            <span className="label">Session length</span>
            <div className="segmented" role="group" aria-label="Session length">
              {([15, 25, 40] as const).map((m) => (
                <button key={m} aria-pressed={d.minutes === m} onClick={() => set({ minutes: m })}>
                  {m} min
                </button>
              ))}
            </div>
          </section>
          {showBodyweight && (
            <section className="card tight">
              <label className="label" htmlFor="bw">
                Your bodyweight (optional)
              </label>
              <div className="row">
                <NumberInput id="bw" value={d.bodyweight} decimal onChange={(v) => set({ bodyweight: v })} style={{ maxWidth: 120 }} />
                <span className="dim">{data.settings.units}</span>
              </div>
              <span className="muted-small">
                Only used to set the heavy pulldown target near your bodyweight. It stays on this phone and isn’t shown anywhere else.
              </span>
            </section>
          )}
          <button className="btn primary big" onClick={() => go(4)}>
            See my plan
          </button>
        </>
      )}

      {d.step === 4 && (
        <>
          <h1>Your plan</h1>
          <p className="dim" style={{ margin: 0 }}>
            {plan.length} sessions you rotate through, about {d.minutes} min each, full body. It updates by itself as you level up.
          </p>
          {plan.map((items, i) => (
            <section key={i} className="card tight" aria-label={SESSION_NAMES[i]}>
              <div className="row between">
                <h3>{SESSION_NAMES[i]}</h3>
                <span className="muted-small">about {planMinutes(items)} min</span>
              </div>
              <ul className="plan-list">
                {items.map((it) => (
                  <li key={it.exerciseId}>
                    <span className="row between" style={{ gap: 8 }}>
                      <strong>{it.name.replace(/ \(seconds\)$/, '')}</strong>
                      <span className="num muted-small">
                        {it.sets} × {it.reps}
                        {it.kind === 'time' ? ' s' : ''}
                      </span>
                    </span>
                    <span className="muted-small">{it.why}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="muted-small" style={{ margin: 0 }}>
            Each session starts with a 2-minute warm-up.
          </p>
          <button className="btn primary big" onClick={finish}>
            {editing ? 'Update my plan' : 'Start my plan'}
          </button>
          {!editing && (
            <button className="btn outline" onClick={buildOwn}>
              I’ll build my own
            </button>
          )}
        </>
      )}
    </main>
  );
}

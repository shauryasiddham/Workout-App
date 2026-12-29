import { dateText } from '../domain/dates';
import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import type { ExerciseDef } from '../domain/types';
import { MUSCLE_IDS, MUSCLE_NAMES, type MuscleId } from '../domain/muscles';
import { muscleInfo } from '../domain/bodyWeeks';
import { readyWhen, RECOVERY_WORDS } from '../domain/recovery';
import { isHold } from '../domain/aim';
import { fmtLoad } from '../domain/load';
import { plain } from '../domain/review';
import { BarChart } from '../components/charts/BarChart';
import { Figure, sideOf } from '../components/body/Figure';
import { MiniBody } from '../components/body/MiniBody';
import { InfoSheet } from '../components/ExerciseInfo';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';

/** Everything about one muscle: how rested it is, how much work it gets, and what trains it. */
export default function MusclePage() {
  const id = useParams().id as MuscleId;
  if (!MUSCLE_IDS.includes(id)) return <Navigate to="/progress" replace />;
  return <Page key={id} id={id} />;
}

function Page({ id }: { id: MuscleId }) {
  const nav = useNav();
  const data = useStore((s) => s.data);
  const addToRoutine = useStore((s) => s.addToRoutine);
  const info = useMemo(() => muscleInfo(data, id), [data, id]);
  const [all, setAll] = useState(false);
  const [look, setLook] = useState<ExerciseDef | null>(null);
  const [adding, setAdding] = useState<ExerciseDef | null>(null);
  const name = MUSCLE_NAMES[id];
  const { units, levelKg } = data.settings;
  const routines = data.routines.filter((r) => r.exercises.length);
  const shades = useMemo(() => ({ [id]: 3 }), [id]);
  const loadOf = (ex: string) => data.sessions.flatMap((s) => s.exercises).filter((e) => e.exerciseId === ex).pop()?.load;
  const total = info.weeks.reduce((n, w) => n + w.sets, 0);
  const md = (t: number, o: Intl.DateTimeFormatOptions) => dateText(t, o);

  const add = (e: ExerciseDef) => {
    setLook(null);
    if (routines.length === 1) addToRoutine(routines[0].id, e);
    else setAdding(e);
  };
  const row = (e: ExerciseDef) => (
    <div key={e.id} className="list-item pick-row">
      <button className="pick-main" onClick={() => setLook(e)} aria-label={`About ${plain(e.name)}`}>
        <MiniBody id={e.id} />
        <strong>{plain(e.name)}</strong>
      </button>
      <button className="icon-btn" aria-label={`Add ${plain(e.name)} to a routine`} onClick={() => add(e)}>
        <Icon name="plus" size={20} />
      </button>
    </div>
  );

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost back-link" onClick={() => nav.back('/progress')}>
          <Icon name="back" size={18} /> Back
        </button>
      </div>
      <div className="muscle-hero">
        <Figure side={sideOf(id)} shades={shades} zoom={id} />
        <div className="muscle-title">
          <h1>{name}</h1>
          <span className={'pill rest-' + info.rest.state}>{info.rest.state === 'ready' ? 'Rested and ready' : `${RECOVERY_WORDS[info.rest.state]}, ${readyWhen(info.rest)}`}</span>
        </div>
      </div>

      <section className="card tight" aria-label="Sets per week">
        <h3>Sets per week</h3>
        {total > 0 ? (
          <>
            <BarChart
              label={`${name}: sets per week, last 12 weeks`}
              unit=" sets"
              format={(n) => String(+n.toFixed(1))}
              bars={info.weeks.map((w, i) => ({ label: md(w.start, { month: 'numeric', day: 'numeric' }), title: i === 11 ? 'This week' : `Week of ${md(w.start, { month: 'short', day: 'numeric' })}`, value: w.sets, current: i === 11 }))}
            />
            <p className="muted-small" style={{ margin: 0 }}>A set where it only helps counts as half.</p>
          </>
        ) : (
          <p className="muted-small" style={{ margin: 0 }}>No sets in the last 12 weeks. Pick something below whenever you feel like it.</p>
        )}
      </section>

      {info.done.length > 0 && (
        <section className="stack" aria-label="Your exercises">
          <h3>Your exercises</h3>
          <div className="list">
            {info.done.slice(0, 6).map((e) => (
              <button key={e.id} className="list-item" onClick={() => nav(`/progress/exercise/${encodeURIComponent(e.id)}`)}>
                <MiniBody id={e.id} muscle={data.customExercises.find((c) => c.id === e.id)?.muscle} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{plain(e.name)}</strong>
                  <br />
                  <span className="muted-small num">
                    {e.sets} set{e.sets === 1 ? '' : 's'}
                    {e.main ? '' : ', helping'}
                    {e.best ? ` · Best ${e.best.reps} ${isHold({ exerciseId: e.id }) ? 's' : 'reps'}${e.best.weight ? ` @ ${fmtLoad(e.best.weight, loadOf(e.id), levelKg, units)}` : ''}` : ''}
                  </span>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            ))}
          </div>
        </section>
      )}

      {info.more.length > 0 && (
        <section className="stack" aria-label="More to try">
          <h3>{info.done.length ? 'More to try' : 'What trains it'}</h3>
          <div className="list">{(all ? info.more : info.more.slice(0, 5)).map(row)}</div>
          {info.more.length > 5 && (
            <button className="btn ghost small" onClick={() => setAll((v) => !v)}>
              {all ? 'Show less' : `Show all ${info.more.length}`}
            </button>
          )}
        </section>
      )}

      {info.stretches.length > 0 && (
        <section className="stack" aria-label="Stretches">
          <h3>Stretch it</h3>
          <div className="list">{info.stretches.slice(0, 3).map(row)}</div>
        </section>
      )}

      {look && <InfoSheet e={look} onClose={() => setLook(null)} action={{ label: 'Add to a routine', run: () => add(look) }} />}
      {adding && (
        <Sheet title={`Add ${plain(adding.name)}`} onClose={() => setAdding(null)}>
          {routines.length ? (
            <div className="list">
              {routines.map((r) => (
                <button
                  key={r.id}
                  className="list-item"
                  onClick={() => {
                    addToRoutine(r.id, adding);
                    setAdding(null);
                  }}
                >
                  <strong style={{ flex: 1 }}>{r.name}</strong>
                  <Icon name="plus" size={20} />
                </button>
              ))}
            </div>
          ) : (
            <p className="dim" style={{ margin: 0 }}>You don’t have a routine yet. Make one in Settings, then come back here to add this.</p>
          )}
        </Sheet>
      )}
    </main>
  );
}

import { useMemo } from 'react';
import type { Routine, Session } from '../domain/types';
import { MUSCLE_IDS, MUSCLE_NAMES, muscleLoads, shadeOf } from '../domain/muscles';
import { AIM_LIST, aimTitle, PARTS, scoreRoutine, VERDICTS } from '../domain/score';
import { useStore } from '../store/store';
import { BodyView, type Shades } from './body/BodyMap';
import { Icon } from './Icon';
import { Ring } from './Ring';

const useScore = (routine: Routine) => {
  const data = useStore((s) => s.data);
  return useMemo(() => scoreRoutine(data, routine), [data, routine]);
};

/** How well a workout covers your body, and what would make it better. Only advice: nothing here changes the workout. */
export function ScoreCard({ routine }: { routine: Routine }) {
  const custom = useStore((s) => s.data.customExercises);
  const partDays = useStore((s) => s.data.settings.partDays);
  const edit = useStore((s) => s.editRoutine);
  const score = useScore(routine);
  const loads = useMemo(
    () => muscleLoads([{ exercises: routine.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: Array(e.sets).fill(null) })) } as unknown as Session], custom),
    [routine, custom],
  );
  const shades = useMemo(() => Object.fromEntries(MUSCLE_IDS.map((m) => [m, shadeOf(loads.get(m)!.sets)])) as Shades, [loads]);
  const by = (s: number) => MUSCLE_IDS.filter((m) => shades[m] === s).map((m) => MUSCLE_NAMES[m].toLowerCase());
  const main = [...by(3), ...by(2)];
  const worked = main.length + by(1).length > 0;
  if (!score && !worked) return null;
  const muscles = (
    <>
      {main.length > 0 && <p className="muted-small" style={{ margin: 0 }}>Mostly {main.join(', ')}.</p>}
      {by(1).length > 0 && <p className="muted-small" style={{ margin: 0 }}>A little {by(1).join(', ')}.</p>}
    </>
  );
  if (!score)
    return (
      <section className="card tight cover" aria-label="What this routine covers">
        <BodyView shades={shades} small />
        <div className="stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
          <h3>What this covers</h3>
          {muscles}
        </div>
      </section>
    );

  const title = aimTitle(score.aim);
  return (
    <section className="card tight" aria-label={title}>
      <h3>{title}</h3>
      {partDays && (
        <div className="chips" role="group" aria-label="This workout is for">
          {AIM_LIST.map((a) => (
            <button key={a.id} className="chip-btn" aria-pressed={score.aim === a.id} onClick={() => edit(routine.id, (r) => ({ ...r, aim: a.id === 'full' ? undefined : a.id }), `Scored as ${a.label.toLowerCase()}`, false)}>
              {a.label}
            </button>
          ))}
        </div>
      )}
      <p className="score-verdict" role="status">{VERDICTS[score.verdict]}</p>
      <div className="score-top">
        <span role="img" aria-label={`${score.score} out of 100`}>
          <Ring value={score.score / 100} size={112} stroke={10}>
            <span className="score-num num">{score.score}</span>
            <span className="score-of">of 100</span>
          </Ring>
        </span>
        <BodyView shades={shades} small />
      </div>
      {score.tips.length > 0 && (
        <>
          <h4 className="label" style={{ margin: 0 }}>{score.verdict === 'right' ? 'Only if you want the last few points' : 'What would help most'}</h4>
          <ol className="score-tips">
            {score.tips.map((t) => (
              <li key={t.todo}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong>{t.todo}</strong>
                  <br />
                  <span className="muted-small">{t.why}</span>
                </span>
                <span className="score-to num" aria-label={`Brings it to ${t.score}`}>
                  <Icon name="up" size={16} />
                  {t.score}
                </span>
              </li>
            ))}
          </ol>
          {score.tips.length > 1 && <p className="muted-small" style={{ margin: 0 }}>Try one at a time. The score and the tips update as you go.</p>}
        </>
      )}
      {score.needsGear && score.verdict !== 'less' && (
        <p className="muted-small" style={{ margin: 0 }}>Nothing else here trains your {score.needsGear} with the equipment Steady knows about. You can change that in Settings → Coach.</p>
      )}
      <details className="more">
        <summary>
          <Icon name="chevron" size={18} /> Which exercises matter most
        </summary>
        <ul className="score-parts">
          {score.parts.map((p) => (
            <li key={p.id}>
              <span>{p.name}</span>
              <span className={p.part === 'key' ? 'pill' : 'muted-small'}>{PARTS[p.part]}</span>
            </li>
          ))}
        </ul>
      </details>
      <details className="more">
        <summary>
          <Icon name="chevron" size={18} /> See every muscle
        </summary>
        {muscles}
        <p className="muted-small" style={{ margin: 0 }}>
          The score is Steady’s own rule of thumb: about 3 good sets for each area earn full points, and far too many take some away. It rates the plan, not you, and it doesn’t know about injuries.
        </p>
      </details>
    </section>
  );
}

/** The score while you're adding exercises, so you know when to stop. */
export function ScoreLine({ routine }: { routine: Routine }) {
  const score = useScore(routine);
  if (!score) return null;
  const { verdict, gap } = score;
  return (
    <p className="score-line" role="status">
      <strong className="num">{score.score}/100</strong>
      <span>{verdict === 'right' ? VERDICTS.right : verdict === 'less' ? 'That’s plenty. Take something out instead.' : `Most missing: ${gap}`}</span>
    </p>
  );
}

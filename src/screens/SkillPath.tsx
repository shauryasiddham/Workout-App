import { Navigate, useParams } from 'react-router-dom';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import { doableLevels, levelName, levelNeeds, passText, pathById, pathStatus, PATHS, resolveLevel } from '../domain/paths';
import { findExercise } from '../domain/library';
import type { PathId } from '../domain/types';
import { Icon } from '../components/Icon';
import { Bar } from '../components/Bar';

/** Duolingo-style path: done, current, next, and levels your gear can't do yet. */
export default function SkillPath() {
  const { id } = useParams();
  const nav = useNav();
  const profile = useStore((s) => s.data.profile);
  const units = useStore((s) => s.data.settings.units);
  const path = PATHS.find((p) => p.id === id);
  if (!path || !profile) return <Navigate to="/progress" replace />;

  const st = pathStatus(path, profile.paths[path.id] ?? 0, profile.gear);
  const doable = doableLevels(path, profile.gear);
  const current = st.kind === 'active' ? st.index : -1;
  const stored = profile.paths[path.id] ?? 0;

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav.back('/progress')}>
          <Icon name="back" size={20} /> Progress
        </button>
      </div>
      <p className="eyebrow">{path.name} path</p>
      <h1 className="with-icon">
        <Icon name={path.icon} size={28} /> {path.goal}
      </h1>
      <p className="dim" style={{ margin: 0 }}>
        {st.kind === 'done'
          ? `${path.doneTitle} You finished this path.`
          : st.kind === 'ready'
            ? `${path.readyTitle}. Add more gear in Settings to unlock the next levels.`
            : `Level ${doable.indexOf(current) + 1} of ${doable.length}. Pass a level by doing every set with good form in one workout.`}
      </p>
      {!profile.goals.includes(path.id) && <p className="muted-small">Not in your plan right now. Turn it on in Settings → Coach.</p>}

      <ol className="skill-path" aria-label={`${path.goal} levels`}>
        {path.levels.map((lv, i) => {
          const ex = resolveLevel(lv, profile.gear);
          const done = st.kind === 'done' || i < (current >= 0 ? current : stored);
          const isCur = i === current;
          const state = !ex ? 'gear' : done ? 'done' : isCur ? 'current' : 'locked';
          const shown = ex ?? findExercise(lv.exercises[0])!;
          return (
            <li key={i} className={`node ${state}`} aria-current={isCur ? 'step' : undefined}>
              <span className="node-dot" aria-hidden="true">
                <Icon name={state === 'done' ? 'check' : state === 'current' ? 'star' : state === 'gear' ? 'toolbox' : 'lock'} size={20} />
              </span>
              <span className="node-body">
                <strong>{levelName(lv, profile.gear)}</strong>
                <span className="muted-small">
                  {state === 'gear'
                    ? `Needs: ${levelNeeds(lv, profile.gear)}`
                    : `${state === 'done' ? 'Passed · ' : state === 'current' ? 'Now · ' : ''}${passText(lv, shown, profile.bodyweight, units)}`}
                </span>
                <span className="sr-only">{state === 'done' ? 'passed' : state === 'current' ? 'current level' : state === 'gear' ? 'needs more equipment' : 'locked'}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

/** Compact skills summary for the Progress tab. */
export function SkillsSection() {
  const profile = useStore((s) => s.data.profile);
  const nav = useNav();
  if (!profile) return null;
  return (
    <section className="card tight" aria-label="Skills">
      <h3>Skills</h3>
      <div className="stack" style={{ gap: 6 }}>
        {(['pull', 'push', 'legs', 'core'] as PathId[]).map((pid) => {
          const p = pathById(pid);
          const st = pathStatus(p, profile.paths[pid] ?? 0, profile.gear);
          const doable = doableLevels(p, profile.gear);
          const pos = st.kind === 'active' ? doable.indexOf(st.index) : doable.length;
          const label =
            st.kind === 'done'
              ? p.doneTitle
              : st.kind === 'ready'
                ? p.readyTitle ?? 'Ready'
                : `Level ${pos + 1} of ${doable.length} · ${levelName(p.levels[st.index], profile.gear)}`;
          return (
            <button key={pid} className="list-item skill-row" onClick={() => nav(`/progress/skill/${pid}`)} aria-label={`${p.goal}: ${label}`}>
              <span className="mark up"><Icon name={p.icon} size={20} /></span>
              <span className="stack" style={{ gap: 4, flex: 1, minWidth: 0 }}>
                <span className="row between">
                  <strong>{p.goal}</strong>
                  {!profile.goals.includes(pid) && <span className="muted-small">off</span>}
                </span>
                <span className="muted-small">{label}</span>
                <Bar id={`skill:${pid}`} value={doable.length ? Math.min(pos, doable.length) / doable.length : 0} />
              </span>
              <Icon name="chevron" size={18} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

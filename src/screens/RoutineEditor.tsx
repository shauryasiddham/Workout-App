import { useId, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { uid, useStore } from '../store/store';
import { LIBRARY } from '../domain/library';
import type { Routine, RoutineExercise } from '../domain/types';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';

function NumField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  const fid = useId();
  return (
    <div className="field" style={{ flex: 1 }}>
      <label htmlFor={fid}>{label}</label>
      <input id={fid} className="input num" type="number" inputMode={step % 1 ? 'decimal' : 'numeric'} min={0} step={step} value={value} onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))} />
    </div>
  );
}

export default function RoutineEditor() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const existing = useStore((s) => s.data.routines.find((r) => r.id === id));
  const units = useStore((s) => s.data.settings.units);
  const save = useStore((s) => s.saveRoutine);
  const del = useStore((s) => s.deleteRoutine);
  const routineCount = useStore((s) => s.data.routines.length);

  const [r, setR] = useState<Routine>(() => existing ?? { id, name: `Workout ${String.fromCharCode(65 + routineCount)}`, exercises: [] });
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  const setEx = (i: number, p: Partial<RoutineExercise>) => setR((x) => ({ ...x, exercises: x.exercises.map((e, k) => (k === i ? { ...e, ...p } : e)) }));
  const move = (i: number, d: number) =>
    setR((x) => {
      const ex = [...x.exercises];
      const j = i + d;
      if (j < 0 || j >= ex.length) return x;
      [ex[i], ex[j]] = [ex[j], ex[i]];
      return { ...x, exercises: ex };
    });

  const add = (e: Omit<RoutineExercise, 'id'>) => setR((x) => ({ ...x, exercises: [...x.exercises, { ...e, id: uid() }] }));

  const canSave = r.name.trim().length > 0 && r.exercises.length > 0;

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => nav(-1)}>
          <Icon name="back" size={20} /> Back
        </button>
        <span className="muted-small">{existing ? 'Edit routine' : 'New routine'}</span>
      </div>

      <div className="field">
        <label htmlFor="rname">Routine name</label>
        <input id="rname" className="input" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="e.g. Upper Body" />
      </div>

      {r.exercises.length === 0 ? (
        <div className="card empty">
          <p className="dim" style={{ margin: 0 }}>Add a few exercises to get started. 4–6 is plenty.</p>
        </div>
      ) : (
        <div className="list">
          {r.exercises.map((e, i) => (
            <div key={e.id} className="list-item">
              <button style={{ flex: 1, textAlign: 'left', minHeight: 44 }} onClick={() => setEditing(i)} aria-label={`Edit ${e.name}`}>
                <strong>{e.name}</strong>
                <br />
                <span className="muted-small num">
                  {e.sets} × {e.reps}
                  {e.weight ? ` @ ${e.weight} ${units}` : ''}
                </span>
              </button>
              <button className="icon-btn" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <Icon name="up" size={20} />
              </button>
              <button className="icon-btn" aria-label={`Move ${e.name} down`} disabled={i === r.exercises.length - 1} onClick={() => move(i, 1)}>
                <Icon name="down" size={20} />
              </button>
            </div>
          ))}
        </div>
      )}

      <button className="btn outline" onClick={() => setPicking(true)}>
        <Icon name="plus" size={20} /> Add exercise
      </button>

      <div className="spacer" />
      <button
        className="btn primary big"
        disabled={!canSave}
        onClick={() => {
          save({ ...r, name: r.name.trim() });
          nav(-1);
        }}
      >
        Save routine
      </button>
      {existing && (
        <button
          className="btn ghost danger"
          onClick={() => {
            del(r.id);
            nav(-1);
          }}
        >
          Delete routine
        </button>
      )}

      {picking && <Picker onClose={() => setPicking(false)} onPick={(e) => { add(e); setPicking(false); }} />}
      {editing !== null && r.exercises[editing] && (
        <Sheet title={r.exercises[editing].name} onClose={() => setEditing(null)}>
          <div className="row">
            <NumField label="Sets" value={r.exercises[editing].sets} onChange={(v) => setEx(editing, { sets: Math.max(1, v) })} />
            <NumField label="Reps" value={r.exercises[editing].reps} onChange={(v) => setEx(editing, { reps: Math.max(1, v) })} />
            <NumField label={`Weight (${units})`} step={0.5} value={r.exercises[editing].weight} onChange={(v) => setEx(editing, { weight: v })} />
          </div>
          <div className="field">
            <label htmlFor="tips">Form tips (one per line)</label>
            <textarea id="tips" className="input" value={r.exercises[editing].tips.join('\n')} onChange={(e) => setEx(editing, { tips: e.target.value.split('\n') })} />
          </div>
          <button className="btn primary" onClick={() => { setEx(editing, { tips: r.exercises[editing].tips.map((t) => t.trim()).filter(Boolean) }); setEditing(null); }}>
            Done
          </button>
          <button
            className="btn ghost danger"
            onClick={() => {
              setR((x) => ({ ...x, exercises: x.exercises.filter((_, k) => k !== editing) }));
              setEditing(null);
            }}
          >
            <Icon name="trash" size={18} /> Remove from routine
          </button>
        </Sheet>
      )}
    </main>
  );
}

function Picker({ onClose, onPick }: { onClose: () => void; onPick: (e: Omit<RoutineExercise, 'id'>) => void }) {
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState(false);
  const [name, setName] = useState('');
  const [tips, setTips] = useState('');
  const results = useMemo(() => LIBRARY.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase())), [q]);

  if (custom)
    return (
      <Sheet title="Custom exercise" onClose={onClose}>
        <div className="field">
          <label htmlFor="cname">Name</label>
          <input id="cname" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="ctips">Form tips (optional, one per line)</label>
          <textarea id="ctips" className="input" value={tips} onChange={(e) => setTips(e.target.value)} />
        </div>
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={() =>
            onPick({ exerciseId: 'custom-' + name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: name.trim(), tips: tips.split('\n').map((t) => t.trim()).filter(Boolean), sets: 3, reps: 10, weight: 0 })
          }
        >
          Add exercise
        </button>
      </Sheet>
    );

  return (
    <Sheet title="Add exercise" onClose={onClose}>
      <input className="input" placeholder="Search exercises" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <div className="list">
        {results.map((e) => (
          <button key={e.id} className="list-item" onClick={() => onPick({ exerciseId: e.id, name: e.name, tips: e.tips, sets: 3, reps: e.id === 'plank' ? 30 : 10, weight: 0 })}>
            <span style={{ flex: 1 }}>
              {e.name}
              <br />
              <span className="muted-small">{e.tips[0]}</span>
            </span>
            <Icon name="plus" size={20} />
          </button>
        ))}
        {results.length === 0 && <div className="list-item muted-small">No matches.</div>}
      </div>
      <button className="btn outline" onClick={() => { setCustom(true); setName(q); }}>
        Create a custom exercise
      </button>
    </Sheet>
  );
}

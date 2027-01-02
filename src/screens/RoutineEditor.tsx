import { RestPicker } from '../components/RestPicker';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useFlip } from '../motion';
import { useNav } from '../nav';
import { uid, useStore } from '../store/store';
import { EQUIPMENT, LIBRARY, MUSCLES } from '../domain/library';
import type { Equipment, ExerciseDef, ExerciseKind, Muscle, Routine, RoutineExercise } from '../domain/types';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { Toggle } from '../components/Toggle';
import { isStretch, MUSCLE_NAMES, stretchOf, workOf, type MuscleId } from '../domain/muscles';
import { BodyView } from '../components/body/BodyMap';
import { ScoreCard, ScoreLine } from '../components/ScoreCard';
import { MiniBody } from '../components/body/MiniBody';
import { InfoSheet } from '../components/ExerciseInfo';
import { canDo, needsText, type Gear } from '../domain/gear';
import { fmtLoad, fmtReps, fromLevel, toLevel } from '../domain/load';

const DEFAULT_NAME = (n: number) => `Workout ${String.fromCharCode(65 + (n % 26))}`;

function NumField(props: { label: string; value: number; onChange: (v: number) => void; decimal?: boolean; min?: number; onEnter?: () => void; inputRef?: React.Ref<HTMLInputElement> }) {
  const fid = useId();
  return (
    <div className="field" style={{ flex: 1, minWidth: 0 }}>
      <label htmlFor={fid}>{props.label}</label>
      <NumberInput ref={props.inputRef} id={fid} value={props.value} onChange={props.onChange} decimal={props.decimal} min={props.min} onEnter={props.onEnter} />
    </div>
  );
}

export default function RoutineEditor() {
  const { id = '' } = useParams();
  const nav = useNav();
  // Opened directly (e.g. from the coach setup): there's nothing to go back to, so go to Today.
  const goBack = () => nav.back('/');
  const routine = useStore((s) => s.data.routines.find((r) => r.id === id));
  const routineCount = useStore((s) => s.data.routines.length);
  const units = useStore((s) => s.data.settings.units);
  const levelKg = useStore((s) => s.data.settings.levelKg);
  const ensure = useStore((s) => s.ensureRoutine);
  const edit = useStore((s) => s.editRoutine);
  const del = useStore((s) => s.deleteRoutine);
  const duplicate = useStore((s) => s.duplicateRoutine);
  const undo = useStore((s) => s.undo);
  const canUndo = useStore((s) => s.past.length > 0);
  const custom = useStore((s) => s.data.customExercises);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const defaultName = useRef(DEFAULT_NAME(routineCount));

  // Create the routine the moment the editor opens, so nothing typed is ever lost.
  useEffect(() => {
    if (!useStore.getState().data.routines.some((r) => r.id === id)) ensure({ id, name: defaultName.current, exercises: [] });
  }, [id, ensure]);

  // Leaving an untouched, empty routine behind would just be clutter: tidy it up silently.
  useEffect(
    () => () => {
      const st = useStore.getState();
      const r = st.data.routines.find((x) => x.id === id);
      if (r && r.exercises.length === 0 && r.name === defaultName.current)
        st.commit('Removed empty routine', (d) => ({ ...d, routines: d.routines.filter((x) => x.id !== id) }), { toast: false, undoable: false });
    },
    [id],
  );

  const listRef = useFlip<HTMLDivElement>(routine?.exercises.map((e) => e.id).join() ?? '');
  if (!routine) return <main className="screen full" />;

  const setEx = (exId: string, p: Partial<RoutineExercise>, label = 'Exercise changed') =>
    edit(id, (r) => ({ ...r, exercises: r.exercises.map((e) => (e.id === exId ? { ...e, ...p } : e)) }), label);
  const move = (i: number, d: number) =>
    edit(
      id,
      (r) => {
        const ex = [...r.exercises];
        const j = i + d;
        if (j < 0 || j >= ex.length) return r;
        [ex[i], ex[j]] = [ex[j], ex[i]];
        return { ...r, exercises: ex };
      },
      'Moved exercise',
      false,
    );
  const editingEx = routine.exercises.find((e) => e.id === editing);
  const isDraft = routine.exercises.length === 0;

  return (
    <main className="screen full">
      <div className="row between">
        <button className="btn small ghost" onClick={() => goBack()}>
          <Icon name="back" size={20} /> Back
        </button>
        <span className="muted-small" role="status">
          <Icon name="check" size={14} /> Saved automatically
        </span>
        <button className="btn small ghost" disabled={!canUndo} onClick={undo}>
          Undo
        </button>
      </div>

      <div className="field">
        <label htmlFor="rname">Routine name</label>
        <input
          id="rname"
          className="input"
          value={routine.name}
          onChange={(e) => edit(id, (r) => ({ ...r, name: e.target.value }), 'Renamed routine')}
          onBlur={(e) => !e.target.value.trim() && edit(id, (r) => ({ ...r, name: defaultName.current }), 'Renamed routine')}
          placeholder="e.g. Upper Body"
          enterKeyHint="done"
        />
      </div>

      {isDraft ? (
        <div className="card empty">
          <p className="dim" style={{ margin: 0 }}>
            Add a few exercises to get started. 4–6 is plenty.
          </p>
        </div>
      ) : (
        <div className="list" ref={listRef}>
          {routine.exercises.map((e, i) => (
            <div key={e.id} data-flip={e.id} className="list-item move-row">
              <MiniBody id={e.exerciseId} muscle={custom.find((c) => c.id === e.exerciseId)?.muscle} />
              <button style={{ flex: 1, minWidth: 0, textAlign: 'left', minHeight: 44 }} onClick={() => setEditing(e.id)} aria-label={`Edit ${e.name}`}>
                <strong>{e.name}</strong>
                <br />
                <span className="muted-small num">
                  {e.sets} × {fmtReps(e.reps, e.repsMax)}
                  {e.kind === 'time' ? ' sec' : ''}
                  {e.weight ? ` @ ${fmtLoad(e.weight, e.load, levelKg, units)}` : ''} · <span style={{ textDecoration: 'underline' }}>Edit</span>
                </span>
              </button>
              <button className="icon-btn" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                <Icon name="up" size={20} />
              </button>
              <button className="icon-btn" aria-label={`Move ${e.name} down`} disabled={i === routine.exercises.length - 1} onClick={() => move(i, 1)}>
                <Icon name="down" size={20} />
              </button>
            </div>
          ))}
        </div>
      )}

      <button className="btn outline" onClick={() => setPicking(true)}>
        <Icon name="plus" size={20} /> Add exercises
      </button>

      {!isDraft && (
        <section className="card tight" aria-label="Rest days">
          <Toggle
            label="For rest days"
            hint="Offered on rest days instead of a workout. Doesn’t count toward your weekly goal or streak."
            checked={!!routine.rest}
            onChange={(v) => edit(id, (r) => ({ ...r, rest: v || undefined }), v ? 'Set for rest days' : 'Back to a workout', false)}
          />
        </section>
      )}

      {!isDraft && <ScoreCard routine={routine} />}

      <div className="spacer" />
      <button className="btn primary big" onClick={() => goBack()}>
        <Icon name="check" /> Done
      </button>
      {!isDraft && (
        <div className="row">
          <button
            className="btn ghost"
            style={{ flex: 1 }}
            onClick={() => {
              const newId = duplicate(id);
              if (newId) nav(`/routine/${newId}`, { replace: true });
            }}
          >
            Duplicate
          </button>
          <button
            className="btn ghost danger"
            style={{ flex: 1 }}
            onClick={() => {
              del(id);
              goBack();
            }}
          >
            Delete routine
          </button>
        </div>
      )}

      {picking && <Picker routine={routine} onClose={() => setPicking(false)} />}
      {editingEx && (
        <ExerciseSheet ex={editingEx} units={units} onChange={(p, label) => setEx(editingEx.id, p, label)} onRemove={() => {
          edit(id, (r) => ({ ...r, exercises: r.exercises.filter((x) => x.id !== editingEx.id) }), `Removed ${editingEx.name}`);
          setEditing(null);
        }} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}

function ExerciseSheet({ ex, units, onChange, onRemove, onClose }: { ex: RoutineExercise; units: string; onChange: (p: Partial<RoutineExercise>, label?: string) => void; onRemove: () => void; onClose: () => void }) {
  const repsRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const [tips, setTips] = useState(ex.tips.join('\n'));
  const timed = ex.kind === 'time';
  const levelKg = useStore((s) => s.data.settings.levelKg);
  const restDefault = useStore((s) => s.data.settings.restSeconds);
  const addGoal = useStore((s) => s.addGoal);
  const hasGoal = useStore((s) => s.data.goals.some((g) => g.exerciseId === ex.exerciseId && !g.achievedAt));
  const maxRef = useRef<HTMLInputElement>(null);
  const level = ex.load === 'level' && !timed;
  return (
    <Sheet title={ex.name} onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>Changes save as you type.</p>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <NumField label="Sets" value={ex.sets} min={1} onChange={(v) => onChange({ sets: Math.max(1, v) }, 'Changed sets')} onEnter={() => repsRef.current?.focus()} />
        <NumField inputRef={repsRef} label={timed ? 'Seconds' : ex.repsMax ? 'Reps from' : 'Reps'} value={ex.reps} min={1} onChange={(v) => onChange({ reps: Math.max(1, v) }, 'Changed reps')} onEnter={() => (timed ? weightRef : maxRef).current?.focus()} />
        {!timed && (
          <NumField inputRef={maxRef} label="Up to" value={ex.repsMax ?? 0} min={0} onChange={(v) => onChange({ repsMax: v > ex.reps ? v : undefined }, 'Changed rep range')} onEnter={() => weightRef.current?.focus()} />
        )}
      </div>
      {!timed && <p className="muted-small" style={{ margin: 0 }}>Rep range like 8–12: set “Up to”. Leave it at 0 for a fixed number.</p>}
      {!timed && (
        <div className="segmented" role="group" aria-label="Weight type">
          {(['kg', 'level'] as const).map((l) => (
            <button key={l} aria-pressed={(ex.load ?? 'kg') === l} onClick={() => onChange({ load: l }, 'Changed weight type')}>
              {l === 'kg' ? `Weight (${units})` : 'Machine level'}
            </button>
          ))}
        </div>
      )}
      <div className="row" style={{ alignItems: 'flex-end' }}>
        {level ? (
          <NumField inputRef={weightRef} label="Level" decimal value={toLevel(ex.weight, levelKg)} onChange={(v) => onChange({ weight: fromLevel(v, levelKg) }, 'Changed weight')} />
        ) : (
          <NumField inputRef={weightRef} label={`Weight (${units})`} decimal value={ex.weight} onChange={(v) => onChange({ weight: v }, 'Changed weight')} />
        )}
      </div>
      <p className="muted-small" style={{ margin: 0 }}>
        {level ? `1 level = ${levelKg} kg (change in Settings). ` : ''}Leave at 0 for bodyweight.
      </p>
      <span className="label">Rest after each set</span>
      <RestPicker label="Rest after each set" value={ex.restSeconds} fallback={restDefault} onChange={(v) => onChange({ restSeconds: v }, 'Changed rest')} />
      <button
        className="btn outline"
        disabled={hasGoal}
        onClick={() =>
          addGoal({ exerciseId: ex.exerciseId, name: ex.name.replace(/ \(seconds\)$/, ''), reps: timed ? Math.max(60, ex.reps) : 15, weight: ex.weight, load: level ? 'level' : 'kg', kind: ex.kind })
        }
      >
        {hasGoal ? 'Goal set · see the Goals tab' : `Set a goal: ${timed ? Math.max(60, ex.reps) + ' s' : '15 clean reps'}${ex.weight ? ` @ ${fmtLoad(ex.weight, ex.load, levelKg, units)}` : ''}`}
      </button>
      <div className="field">
        <label htmlFor="tips">Form tips (one per line)</label>
        <textarea
          id="tips"
          className="input"
          value={tips}
          onChange={(e) => {
            setTips(e.target.value);
            onChange({ tips: e.target.value.split('\n').map((t) => t.trim()).filter(Boolean) }, 'Changed tips');
          }}
        />
      </div>
      <button className="btn primary" onClick={onClose}>
        Done
      </button>
      <button className="btn ghost danger" onClick={onRemove}>
        <Icon name="trash" size={18} /> Remove from routine
      </button>
    </Sheet>
  );
}

const haystacks = new Map<string, string>();
/** What search looks through: the name plus the muscles it works, so "lats" finds pulldowns. */
const haystack = (e: ExerciseDef) => {
  let h = haystacks.get(e.id + e.name);
  if (!h) haystacks.set(e.id + e.name, (h = [e.name, ...[...workOf(e.id).main, ...stretchOf(e.id)].map((m) => MUSCLE_NAMES[m])].join(' ').toLowerCase()));
  return h;
};
const worksOn = (e: ExerciseDef, m: MuscleId) => workOf(e.id, [e]).main.includes(m) || stretchOf(e.id).includes(m);

const eqLabel = (e: Equipment) => EQUIPMENT.find((x) => x.id === e)?.label ?? e;

const FIRST = 14;

const PickRow = memo(function PickRow({ e, has, gear, onAdd, onInfo }: { e: ExerciseDef; has: boolean; gear: Gear[] | null; onAdd: (e: ExerciseDef) => void; onInfo: (e: ExerciseDef) => void }) {
  const own = e.id.startsWith('custom-');
  const locked = !!gear && !own && !canDo(e, gear);
  return (
    <div className={'list-item pick-row' + (locked ? ' locked' : '')}>
      <button className="pick-main" onClick={() => onAdd(e)} aria-label={`${has ? 'Add again' : 'Add'} ${e.name}`}>
        <MiniBody id={e.id} muscle={own ? e.muscle : undefined} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {e.name}
          <br />
          <span className="muted-small">
            {locked ? `Needs: ${needsText(e, gear)}` : eqLabel(e.equipment)}
            {e.kind === 'time' ? ' · timed' : ''}
          </span>
        </span>
        {has ? (
          <span className="mark up"><Icon name="check" size={18} /></span>
        ) : (
          <Icon name="plus" size={20} />
        )}
      </button>
      <button className="icon-btn" aria-label={`About ${e.name}`} onClick={() => onInfo(e)}>
        <Icon name="info" size={20} />
      </button>
    </div>
  );
});

function Picker({ routine, onClose }: { routine: Routine; onClose: () => void }) {
  const edit = useStore((s) => s.editRoutine);
  const custom = useStore((s) => s.data.customExercises);
  const gear = useStore((s) => s.data.profile?.gear ?? null);
  const [mineOnly, setMineOnly] = useState(true);
  const filterGear = gear && mineOnly;
  const [q, setQ] = useState('');
  const [eq, setEq] = useState<Equipment | null>(null);
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  // tapping the body narrows the list to one muscle
  const [part, setPart] = useState<MuscleId | null>(null);
  const [byBody, setByBody] = useState(false);
  const [info, setInfo] = useState<ExerciseDef | null>(null);
  const sessions = useStore((s) => s.data.sessions);
  const recentIds = useMemo(() => [...new Set([...sessions].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, 8).flatMap((s) => s.exercises.map((e) => e.exerciseId)))].slice(0, 6), [sessions]);
  const [creating, setCreating] = useState(false);
  const [added, setAdded] = useState(0);

  const inRoutine = new Set(routine.exercises.map((e) => e.exerciseId));
  const results = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return [...custom, ...LIBRARY].filter(
      (e) =>
        (!eq || e.equipment === eq) &&
        (!muscle || e.muscle === muscle) &&
        (!part || worksOn(e, part)) &&
        (!filterGear || e.id.startsWith('custom-') || canDo(e, gear)) &&
        words.every((w) => haystack(e).includes(w)),
    );
  }, [q, eq, muscle, part, custom, filterGear, gear]);

  const groups = useMemo(() => {
    const g: { label: string; items: ExerciseDef[] }[] = [];
    const recent = recentIds.flatMap((id) => results.filter((e) => e.id === id));
    if (recent.length) g.push({ label: 'Recent', items: recent });
    const left = results.filter((e) => !recent.includes(e));
    const mine = left.filter((e) => e.id.startsWith('custom-'));
    if (mine.length) g.push({ label: 'My exercises', items: mine });
    for (const m of MUSCLES) {
      const items = left.filter((e) => !e.id.startsWith('custom-') && e.muscle === m.id);
      if (items.length) g.push({ label: m.label, items });
    }
    return g;
  }, [results, recentIds]);

  // Draw the first screenful straight away and the rest in small steps, so opening the panel stays smooth.
  const [shown, setShown] = useState(FIRST);
  const [filled, setFilled] = useState(groups);
  if (filled !== groups) {
    setFilled(groups);
    setShown(FIRST);
  }
  const more = shown < results.length;
  useEffect(() => {
    if (!more) return;
    const t = setTimeout(() => setShown((n) => n + 12), shown === FIRST ? 350 : 24);
    return () => clearTimeout(t);
  }, [shown, more]);
  const before = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.items.length, 0));

  const add = useCallback((e: ExerciseDef) => {
    edit(
      routine.id,
      (r) => ({
        ...r,
        exercises: [
          ...r.exercises,
          {
            id: uid(),
            exerciseId: e.id,
            name: e.name,
            tips: e.tips,
            sets: isStretch(e.id) ? 2 : 3,
            reps: e.kind === 'time' ? 30 : 10,
            weight: 0,
            restSeconds: isStretch(e.id) ? 0 : undefined,
            kind: e.kind,
            // Machines are easiest to log by the number on the stack.
            load: e.equipment === 'machine' || e.equipment === 'cable' ? 'level' : 'kg',
          },
        ],
      }),
      `Added ${e.name}`,
      false,
    );
    setAdded((n) => n + 1);
  }, [edit, routine.id]);

  if (creating) return <CustomForm routineId={routine.id} initialName={q} onBack={() => setCreating(false)} onAdd={(e) => { add(e); setCreating(false); }} onClose={onClose} />;

  return (
    <Sheet title={added ? `Add exercises · ${added} added` : 'Add exercises'} onClose={onClose}>
      <ScoreLine routine={routine} />
      <input className="input" type="search" placeholder={`Search ${LIBRARY.length} exercises`} aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      {gear && <Toggle label="Only exercises I can do" hint="Based on your equipment in Settings → Coach" checked={mineOnly} onChange={setMineOnly} />}
      <div className="chips scroll" role="group" aria-label="Equipment">
        <button className="chip-btn" aria-pressed={eq === null} onClick={() => setEq(null)}>
          Any equipment
        </button>
        {EQUIPMENT.map((x) => (
          <button key={x.id} className="chip-btn" aria-pressed={eq === x.id} onClick={() => setEq(eq === x.id ? null : x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      <div className="chips scroll" role="group" aria-label="Muscle group">
        <button className="chip-btn" aria-pressed={muscle === null} onClick={() => setMuscle(null)}>
          All muscles
        </button>
        {MUSCLES.map((x) => (
          <button key={x.id} className="chip-btn" aria-pressed={muscle === x.id} onClick={() => setMuscle(muscle === x.id ? null : x.id)}>
            {x.label}
          </button>
        ))}
      </div>

      <button className="btn outline small" aria-expanded={byBody} onClick={() => { setByBody((v) => !v); setPart(null); }}>
        <Icon name="person" size={18} /> {byBody ? 'Hide the body' : 'Find by tapping the body'}
      </button>
      {byBody && (
        <div className="stack reveal" aria-label="Pick a muscle">
          <BodyView shades={part ? { [part]: 3 } : {}} active={part} onPick={(m) => setPart((p) => (p === m ? null : m))} />
          <p className="muted-small" role="status" style={{ margin: 0, textAlign: 'center' }}>
            {part ? `${MUSCLE_NAMES[part]}: ${results.length} exercise${results.length === 1 ? '' : 's'}` : 'Tap a muscle to see what trains it.'}
          </p>
        </div>
      )}

      {groups.map((g, gi) => before[gi] < shown && (
        <section key={g.label} className="stack" style={{ gap: 6 }}>
          <h3 className="eyebrow">{g.label}</h3>
          <div className="list">
            {g.items.slice(0, Math.max(0, shown - before[gi])).map((e) => (
              <PickRow key={e.id} e={e} has={inRoutine.has(e.id)} gear={gear} onAdd={add} onInfo={setInfo} />
            ))}
          </div>
        </section>
      ))}
      {results.length === 0 && <p className="muted-small">No matches. You can create it as your own exercise.</p>}

      <button className="btn outline" onClick={() => setCreating(true)}>
        <Icon name="plus" size={18} /> Create my own exercise
      </button>
      <button className="btn primary" onClick={onClose}>
        Done
      </button>
      {info && <InfoSheet e={info} onClose={() => setInfo(null)} action={{ label: 'Add to routine', run: () => { add(info); setInfo(null); } }} />}
    </Sheet>
  );
}

/** Custom exercise form. What you type is kept as a draft, so closing the panel never loses it. */
function CustomForm({ routineId, initialName, onBack, onAdd, onClose }: { routineId: string; initialName: string; onBack: () => void; onAdd: (e: ExerciseDef) => void; onClose: () => void }) {
  const key = `custom:${routineId}`;
  const draft = useStore((s) => s.data.drafts[key]);
  const setDraft = useStore((s) => s.setDraft);
  const save = useStore((s) => s.addCustomExercise);
  const f = { name: initialName, tips: '', equipment: 'none', muscle: 'full', kind: 'reps', ...draft };
  const set = (p: Record<string, string>) => setDraft(key, { ...f, ...p });

  return (
    <Sheet title="My own exercise" onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>Saved as you type. It’ll be in your list for every routine.</p>
      <div className="field">
        <label htmlFor="cname">Name</label>
        <input id="cname" className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus />
      </div>
      <span className="label">Equipment</span>
      <div className="chips">
        {EQUIPMENT.map((x) => (
          <button key={x.id} className="chip-btn" aria-pressed={f.equipment === x.id} onClick={() => set({ equipment: x.id })}>
            {x.label}
          </button>
        ))}
      </div>
      <span className="label">Muscle group</span>
      <div className="chips">
        {MUSCLES.filter((x) => x.id !== 'stretch').map((x) => (
          <button key={x.id} className="chip-btn" aria-pressed={f.muscle === x.id} onClick={() => set({ muscle: x.id })}>
            {x.label}
          </button>
        ))}
      </div>
      <span className="label">Count</span>
      <div className="segmented" role="group" aria-label="Count">
        <button aria-pressed={f.kind === 'reps'} onClick={() => set({ kind: 'reps' })}>
          Reps
        </button>
        <button aria-pressed={f.kind === 'time'} onClick={() => set({ kind: 'time' })}>
          Seconds
        </button>
      </div>
      <div className="field">
        <label htmlFor="ctips">Form tips (optional, one per line)</label>
        <textarea id="ctips" className="input" value={f.tips} onChange={(e) => set({ tips: e.target.value })} />
      </div>
      <button
        className="btn primary"
        disabled={!f.name.trim()}
        onClick={() => {
          const name = f.name.trim();
          const e: ExerciseDef = {
            id: 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name,
            tips: f.tips.split('\n').map((t) => t.trim()).filter(Boolean),
            equipment: f.equipment as Equipment,
            muscle: f.muscle as Muscle,
            kind: f.kind as ExerciseKind,
            bodyweight: f.equipment === 'none',
          };
          save(e);
          setDraft(key, null);
          onAdd(e);
        }}
      >
        Save and add
      </button>
      <button className="btn ghost" onClick={onBack}>
        Back to the list
      </button>
    </Sheet>
  );
}

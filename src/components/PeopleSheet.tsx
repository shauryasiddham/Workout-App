import { useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addPerson, cleanName, COLORS, currentPerson, here, MAX_NAME, nameOf, refreshPeople, shared, switchTo, usePeople, type Person, type StartWith } from '../store/people';
import { ME } from '../store/persist';
import { useStore } from '../store/store';
import { Avatar } from './People';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const COLOR_NAMES = ['Lime', 'Teal', 'Orange', 'Blue', 'Pink', 'Yellow', 'Purple'];

export function ColorPick({ value, onChange }: { value: string; onChange(c: string): void }) {
  return (
    <div className="color-row" role="group" aria-label="Colour">
      {COLORS.map((c, i) => (
        <button key={c} type="button" aria-label={COLOR_NAMES[i]} aria-pressed={value === c} style={{ background: c }} onClick={() => onChange(c)}>
          {value === c && <Icon name="check" size={18} stroke={2.6} />}
        </button>
      ))}
    </div>
  );
}

export const taken = (list: Person[], name: string, except?: string) => here(list).some((p) => p.id !== except && nameOf(p).toLowerCase() === name.toLowerCase());

/** Switch to someone, or say why that didn't work. */
function useSwitch(onDone: () => void) {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<{ p: Person; why: 'unsaved' | 'unreadable' } | null>(null);
  const go = async (p: Person, to = '/', broken = false) => {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    const r = await switchTo(p.id, () => nav(to), broken);
    setBusy(false);
    if (r !== 'open') return setTrouble({ p, why: r });
    if (!broken) useStore.getState().showToast(`${nameOf(p)} is open`);
    onDone();
  };
  return { busy, trouble, go };
}

export function PeopleSheet({ onClose }: { onClose: () => void }) {
  const s = usePeople();
  const many = shared(s);
  const [adding, setAdding] = useState(!many);
  const { busy, trouble, go } = useSwitch(onClose);
  useEffect(() => void refreshPeople(), []);
  if (adding) return <AddPerson onClose={onClose} />;
  return (
    <Sheet title="Who’s this for?" onClose={onClose}>
      <div className="list">
        {here(s.list).map((p) => (
          <button key={p.id} className="list-item person-row" aria-current={p.id === s.current || undefined} disabled={busy} onClick={() => (p.id === s.current ? onClose() : void go(p))}>
            <Avatar p={p} />
            <strong>{nameOf(p)}</strong>
            {p.id === s.current && <span className="muted-small">Open now</span>}
          </button>
        ))}
      </div>
      {trouble && (
        <div className="card tight" role="alert">
          <p style={{ margin: 0 }}>
            {trouble.why === 'unsaved'
              ? 'Your last change isn’t saved yet, so nothing was switched. Free up some phone storage, then try again.'
              : `${nameOf(trouble.p)}’s data couldn’t be read just now. Nothing was changed.`}
          </p>
          <button className="btn outline" onClick={() => void go(trouble.p)}>
            Try again
          </button>
          {trouble.why === 'unreadable' && (
            <button className="btn ghost" onClick={() => void go(trouble.p, '/', true)}>
              Restore {nameOf(trouble.p)}’s data
            </button>
          )}
        </div>
      )}
      <button className="btn outline" onClick={() => setAdding(true)}>
        <Icon name="plus" size={18} /> Add someone
      </button>
    </Sheet>
  );
}

export function AddPerson({ onClose }: { onClose: () => void }) {
  const s = usePeople();
  const nav = useNavigate();
  const me = s.list.find((p) => p.id === ME)!;
  const from = currentPerson(s);
  const canCopy = useStore((x) => x.data.routines.some((r) => r.exercises.length > 0));
  const [name, setName] = useState('');
  const [mine, setMine] = useState('');
  const [color, setColor] = useState(() => COLORS.find((c) => !here(s.list).some((p) => p.color === c)) ?? COLORS[1]);
  const [how, setHow] = useState<StartWith>('empty');
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');
  const id = useId();
  const clean = cleanName(name);
  const double = !!clean && (taken(s.list, clean) || cleanName(mine).toLowerCase() === clean.toLowerCase());

  const starts: { id: StartWith; label: string; hint: string; off?: boolean }[] = [
    { id: 'empty', label: 'Start empty', hint: 'Build workouts from scratch' },
    { id: 'coach', label: 'Set up with the coach', hint: 'A few questions, then a bodyweight plan that fits' },
    {
      id: 'copy',
      label: shared(s) ? `Copy ${nameOf(from)}’s workouts` : 'Copy my workouts',
      hint: canCopy ? 'The same exercises, without weights, history or body info' : 'There are no workouts to copy yet',
      off: !canCopy,
    },
  ];

  const add = async () => {
    if (!clean || double || busy) return;
    setBusy(true);
    setWhy('');
    const pid = await addPerson(clean, color, how, me.name ? undefined : mine);
    if (!pid) {
      setBusy(false);
      return setWhy('That couldn’t be saved, so nobody was added. Close and reopen Steady, then try again.');
    }
    const r = await switchTo(pid, () => nav(how === 'coach' ? '/coach' : '/'));
    if (r === 'open') useStore.getState().showToast(`This is ${clean}’s Steady now`);
    else useStore.getState().showToast(`${clean} was added, but couldn’t be opened yet`);
    onClose();
  };

  return (
    <Sheet title="Add someone" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        {!shared(s) && (
          <p className="dim" style={{ margin: 0 }}>
            Everyone gets their own workouts, goals, history and settings. What’s here now stays yours.
          </p>
        )}
        {!me.name && (
          <label className="field" htmlFor={`${id}-me`}>
            <span className="label">Your name</span>
            <input id={`${id}-me`} className="input" value={mine} maxLength={MAX_NAME} placeholder="Me" autoComplete="off" onChange={(e) => setMine(e.target.value)} />
          </label>
        )}
        <label className="field" htmlFor={`${id}-name`}>
          <span className="label">Their name</span>
          <input id={`${id}-name`} className="input" value={name} maxLength={MAX_NAME} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </label>
        {double && (
          <p role="alert" style={{ margin: 0 }}>
            That name is already used. Pick another so you can tell them apart.
          </p>
        )}
        <span className="label">Colour</span>
        <ColorPick value={color} onChange={setColor} />
        <span className="label">How to start</span>
        <div className="option-list" role="group" aria-label="How to start">
          {starts.map((o) => (
            <button key={o.id} type="button" aria-pressed={how === o.id} disabled={o.off} onClick={() => setHow(o.id)}>
              <strong>{o.label}</strong>
              <span className="muted-small">{o.hint}</span>
            </button>
          ))}
        </div>
        {why && (
          <p role="alert" style={{ margin: 0 }}>
            {why}
          </p>
        )}
        <button className="btn primary big" type="submit" disabled={!clean || double || busy}>
          {clean ? `Add ${clean}` : 'Add'}
        </button>
      </form>
    </Sheet>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dateText } from '../domain/dates';
import { bringBack, cleanName, editPerson, forget, here, MAX_NAME, nameOf, refreshPeople, removePerson, usePeople, type Person } from '../store/people';
import { ME } from '../store/persist';
import { useStore } from '../store/store';
import { Avatar } from './People';
import { AddPerson, ColorPick, taken } from './PeopleSheet';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

const failed = () => useStore.getState().showToast('That couldn’t be saved. Try again.');

function EditPerson({ p, onClose }: { p: Person; onClose: () => void }) {
  const list = usePeople((s) => s.list);
  const nav = useNavigate();
  const [name, setName] = useState(p.name);
  const [color, setColor] = useState(p.color);
  const [sure, setSure] = useState(false);
  const clean = cleanName(name);
  const double = !!clean && taken(list, clean, p.id);
  if (sure)
    return (
      <Sheet title={`Remove ${nameOf(p)}?`} onClose={onClose}>
        <p className="dim" style={{ margin: 0 }}>
          {nameOf(p)} disappears from Steady. You can bring them back, with everything they had, for 30 days. After that it’s deleted.
        </p>
        <button
          className="btn primary"
          onClick={async () => {
            const ok = await removePerson(p.id, () => nav('/settings/people'));
            if (ok) useStore.getState().showToast(`${nameOf(p)} removed`);
            else failed();
            onClose();
          }}
        >
          Remove {nameOf(p)}
        </button>
        <button className="btn outline" onClick={() => setSure(false)}>
          Keep {nameOf(p)}
        </button>
      </Sheet>
    );
  return (
    <Sheet title={nameOf(p)} onClose={onClose}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!clean || double) return;
          if (!(await editPerson(p.id, { name: clean, color }))) failed();
          onClose();
        }}
      >
        <label className="field">
          <span className="label">Name</span>
          <input className="input" aria-label="Name" value={name} maxLength={MAX_NAME} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </label>
        {double && (
          <p role="alert" style={{ margin: 0 }}>
            That name is already used. Pick another so you can tell them apart.
          </p>
        )}
        <span className="label">Colour</span>
        <ColorPick value={color} onChange={setColor} />
        <button className="btn primary big" type="submit" disabled={!clean || double}>
          Save
        </button>
        {p.id !== ME && (
          <button className="btn ghost danger" type="button" onClick={() => setSure(true)}>
            <Icon name="trash" size={18} /> Remove {nameOf(p)}
          </button>
        )}
      </form>
    </Sheet>
  );
}

/** Settings: who uses Steady on this phone. */
export function PeopleSettings() {
  const { list, current } = usePeople();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [erasing, setErasing] = useState<Person | null>(null);
  useEffect(() => void refreshPeople(), []);
  const gone = list.filter((p) => p.removedAt);
  return (
    <>
      <section className="card tight" aria-labelledby="people-h">
        <h3 id="people-h">People on this phone</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Everyone has their own workouts, goals, history and settings. There’s no lock, so anyone holding this phone can open any profile, including weight and age.
        </p>
        {here(list).map((p) => (
          <button key={p.id} className="list-item bare person-row" aria-label={`Change ${nameOf(p)}`} onClick={() => setEditing(p)}>
            <Avatar p={p} />
            <strong>{nameOf(p)}</strong>
            <span className="muted-small">{p.id === current ? 'Open now' : ''}</span>
            <Icon name="chevron" size={20} />
          </button>
        ))}
        <button className="btn outline" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Add someone
        </button>
      </section>
      {gone.length > 0 && (
        <section className="card tight" aria-labelledby="gone-h">
          <h3 id="gone-h">Recently removed</h3>
          {gone.map((p) => (
            <div key={p.id} className="stack" style={{ gap: 8 }}>
              <div className="person-row">
                <Avatar p={p} />
                <span style={{ minWidth: 0 }}>
                  <strong>{nameOf(p)}</strong>
                  <br />
                  <span className="muted-small">Deleted after {dateText(p.removedAt! + 30 * 86_400_000, { month: 'long', day: 'numeric' })}</span>
                </span>
              </div>
              <div className="row">
                <button
                  className="btn small outline"
                  onClick={async () => {
                    if (taken(list, nameOf(p))) return useStore.getState().showToast(`Someone else is called ${nameOf(p)} now. Rename them first.`);
                    if (await bringBack(p.id)) useStore.getState().showToast(`${nameOf(p)} is back`);
                    else failed();
                  }}
                >
                  Bring back
                </button>
                <button className="btn small ghost danger" onClick={() => setErasing(p)}>
                  Delete now
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {adding && <AddPerson onClose={() => setAdding(false)} />}
      {editing && <EditPerson p={editing} onClose={() => setEditing(null)} />}
      {erasing && (
        <Sheet title={`Delete ${nameOf(erasing)} for good?`} onClose={() => setErasing(null)}>
          <p className="dim" style={{ margin: 0 }}>
            All their workouts, goals and restore points are deleted from this phone. This can’t be undone.
          </p>
          <button
            className="btn primary"
            onClick={async () => {
              if (await forget(erasing.id)) useStore.getState().showToast(`${nameOf(erasing)} deleted`);
              else failed();
              setErasing(null);
            }}
          >
            Delete for good
          </button>
          <button className="btn outline" onClick={() => setErasing(null)}>
            Not now
          </button>
        </Sheet>
      )}
    </>
  );
}

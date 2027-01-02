import { useEffect, useState } from 'react';
import { allowSaving, listPoints, load, readPoint, type RestorePoint } from '../store/persist';
import { parseFile } from '../store/backup';
import { here, nameOf, shared, switchTo, usePeople } from '../store/people';
import { useStore } from '../store/store';
import type { AppData } from '../domain/types';
import { FilePick, pointLine } from './RestorePoints';

/** Shown when saved data can't be read at startup. Nothing is saved until you pick a way forward. */
export function LoadProblem({ onFixed }: { onFixed: () => void }) {
  const hydrate = useStore((s) => s.hydrate);
  const commit = useStore((s) => s.commit);
  const [points, setPoints] = useState<RestorePoint[]>([]);
  const people = usePeople();
  const who = nameOf(people.list.find((p) => p.id === people.current));
  const others = here(people.list).filter((p) => p.id !== people.current);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void listPoints().then(setPoints);
  }, [people.current]);

  const use = (d: AppData) => {
    allowSaving();
    hydrate(d);
    commit('Restored', (x) => ({ ...x }), { toast: 'Your data is back', undoable: false });
    onFixed();
  };

  return (
    <main className="screen full" style={{ justifyContent: 'center' }}>
      <h1>{shared(people) ? `${who}’s` : 'Your'} data couldn’t be read just now.</h1>
      <p className="dim" style={{ margin: 0 }}>
        Nothing has been deleted or changed. This is often temporary, so try again first.
      </p>
      <button
        className="btn primary big"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await load();
          setBusy(false);
          if (r.ok) {
            hydrate(r.data);
            onFixed();
          } else setMsg('Still can’t read it. Closing and reopening the app can help.');
        }}
      >
        {busy ? 'Trying…' : 'Try again'}
      </button>
      {msg && <p className="muted-small" role="status">{msg}</p>}
      {points.length > 0 && (
        <section className="stack" aria-label="Restore points">
          <h3>Or go back to a restore point</h3>
          <div className="list">
            {points.map((p) => (
              <button key={p.id} className="list-item" onClick={async () => { const d = await readPoint(p.id); if (d) use(d); else setMsg('That one couldn’t be read either. Try another.'); }}>
                {pointLine(p)}
              </button>
            ))}
          </div>
        </section>
      )}
      <FilePick
        label="Restore from a backup file"
        onText={(t) => {
          const r = parseFile(t);
          if (!r.ok) return setMsg(r.reason);
          if (!('people' in r)) return use(r.data);
          const p = r.people.find((x) => x.id === people.current);
          if (p) use(p.data);
          else setMsg(`That file doesn’t have ${who} in it. Nothing was changed.`);
        }}
      />
      {others.map((p) => (
        <button key={p.id} className="btn ghost" disabled={busy} onClick={async () => { if ((await switchTo(p.id)) !== 'open') setMsg(`${nameOf(p)}’s data couldn’t be read either.`); }}>
          Open {nameOf(p)} instead
        </button>
      ))}
    </main>
  );
}

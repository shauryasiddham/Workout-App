import { useEffect, useState } from 'react';
import { allowSaving, listPoints, load, readPoint, type RestorePoint } from '../store/persist';
import { parseBackup } from '../store/backup';
import { useStore } from '../store/store';
import type { AppData } from '../domain/types';
import { FilePick, pointLine } from './RestorePoints';

/** Shown when saved data can't be read at startup. Nothing is saved until you pick a way forward. */
export function LoadProblem({ onFixed }: { onFixed: () => void }) {
  const hydrate = useStore((s) => s.hydrate);
  const commit = useStore((s) => s.commit);
  const [points, setPoints] = useState<RestorePoint[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void listPoints().then(setPoints);
  }, []);

  const use = (d: AppData) => {
    allowSaving();
    hydrate(d);
    commit('Restored', (x) => ({ ...x }), { toast: 'Your data is back', undoable: false });
    onFixed();
  };

  return (
    <main className="screen full" style={{ justifyContent: 'center' }}>
      <h1>Your data couldn’t be read just now.</h1>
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
          const r = parseBackup(t);
          if (r.ok) use(r.data);
          else setMsg(r.reason);
        }}
      />
    </main>
  );
}

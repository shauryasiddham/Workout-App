import { dateText } from '../domain/dates';
import { useEffect, useRef, useState } from 'react';
import { listPoints, readPoint, type RestorePoint } from '../store/persist';
import { useStore } from '../store/store';
import { Sheet } from './Sheet';

const when = (t: number) => dateText(t, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export const pointLine = (p: RestorePoint) => (
  <span style={{ flex: 1 }}>
    <strong>{when(p.at)}</strong>
    <br />
    <span className="muted-small num">
      {p.reason} · {p.workouts} workout{p.workouts === 1 ? '' : 's'}, {p.routines} routine{p.routines === 1 ? '' : 's'}
    </span>
  </span>
);

export function FilePick({ label, onText }: { label: string; onText: (t: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="btn outline" onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        aria-label={label}
        accept="application/json,text/plain,.json,.txt"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onText(await f.text());
        }}
      />
    </>
  );
}

/** Copies the app keeps by itself on this phone. */
export function RestorePoints() {
  const replaceAll = useStore((s) => s.replaceAll);
  const showToast = useStore((s) => s.showToast);
  const [points, setPoints] = useState<RestorePoint[] | null>(null);
  const [pick, setPick] = useState<RestorePoint | null>(null);
  useEffect(() => {
    void listPoints().then(setPoints);
  }, [pick]);

  return (
    <section className="card tight" aria-labelledby="points">
      <h3 id="points">Restore points</h3>
      <p className="muted-small" style={{ margin: 0 }}>
        The app keeps one copy a day for a week, and one before any big change. They live on this phone, so keep a backup file too.
      </p>
      {points?.length === 0 && <p className="muted-small" style={{ margin: 0 }}>None yet. The first one is made the next day you use the app.</p>}
      {points?.map((p) => (
        <button key={p.id} className="list-item bare" onClick={() => setPick(p)}>
          {pointLine(p)}
          <span className="muted-small">Restore</span>
        </button>
      ))}
      {pick && (
        <Sheet title="Go back to this point?" onClose={() => setPick(null)}>
          <p className="dim" style={{ margin: 0 }}>
            {when(pick.at)}, with {pick.workouts} workout{pick.workouts === 1 ? '' : 's'} and {pick.routines} routine{pick.routines === 1 ? '' : 's'}. How things are now is kept as a restore point first.
          </p>
          <button
            className="btn primary"
            onClick={async () => {
              const d = await readPoint(pick.id);
              if (d) replaceAll({ ...d, active: null }, 'Restored');
              else showToast('That restore point couldn’t be read. Nothing was changed.');
              setPick(null);
            }}
          >
            Restore
          </button>
          <button className="btn outline" onClick={() => setPick(null)}>
            Keep things as they are
          </button>
        </Sheet>
      )}
    </section>
  );
}

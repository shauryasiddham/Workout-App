import { lazy, Suspense, useState } from 'react';
import { currentPerson, nameOf, shared, usePeople, type Person } from '../store/people';
import { Icon } from './Icon';

const load = () => import('./PeopleSheet').then((m) => ({ default: m.PeopleSheet }));
const PeopleSheet = lazy(load);

const initial = (name: string) => {
  const S = (Intl as typeof Intl & { Segmenter?: new () => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  const first = S ? [...new S().segment(name)][0]?.segment : [...name][0];
  return (first ?? '').toUpperCase();
};

export const Avatar = ({ p, size = 40 }: { p: Pick<Person, 'name' | 'color'>; size?: number }) => (
  <span className="avatar" aria-hidden="true" style={{ background: p.color, width: size, height: size, fontSize: size * 0.45 }}>
    {initial(nameOf(p as Person))}
  </span>
);

/** Whose Steady this is, at the top of each tab. Tap to open someone else's, or to add someone. */
export function PersonButton() {
  const s = usePeople();
  const [open, setOpen] = useState(false);
  const p = currentPerson(s);
  const many = shared(s);
  return (
    <>
      <button className="person-btn" aria-label={many ? `${nameOf(p)} is open. Switch person` : 'Add people'} onPointerDown={() => void load()} onClick={() => setOpen(true)}>
        {many ? <Avatar p={p} /> : <Icon name="person" size={20} />}
      </button>
      {open && (
        <Suspense fallback={null}>
          <PeopleSheet onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}

/** Whose workout this is. Nothing while there's only one person. */
export function Whose() {
  const s = usePeople();
  if (!shared(s)) return null;
  const p = currentPerson(s);
  return (
    <span className="whose" role="note" aria-label={`For ${nameOf(p)}`}>
      <Avatar p={p} size={26} />
      <span>{nameOf(p)}</span>
    </span>
  );
}

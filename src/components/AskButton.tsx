import { lazy, Suspense, useState } from 'react';
import { Icon } from './Icon';
import { PersonButton } from './People';

const load = () => import('./AskSheet').then((m) => ({ default: m.AskSheet }));
const AskSheet = lazy(load);

/** The line at the top of a tab, with the way in to Ask Steady. */
export function TopLine({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="top-line">
      <p className="eyebrow">{children}</p>
      <button className="ask-btn" aria-label="Ask Steady" onPointerDown={() => void load()} onClick={() => setOpen(true)}>
        <Icon name="sparkle" size={18} /> Ask
      </button>
      <PersonButton />
      {open && (
        <Suspense fallback={null}>
          <AskSheet onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}

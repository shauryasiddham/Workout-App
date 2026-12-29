import { Children, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { settled } from '../motion';
import { returningTo } from '../nav';

/**
 * Builds a long page a card at a time: the first ones at once, the rest after the page has arrived,
 * `by` per frame. Coming back to a page you had scrolled, it first builds far enough to put you there.
 */
export function Steps({ first, by = 1, children }: { first: number; by?: number; children: ReactNode }) {
  const all = Children.toArray(children);
  const [n, setN] = useState(first);
  const [back] = useState(returningTo);
  const [placed, setPlaced] = useState(!back);
  const more = n < all.length;

  useLayoutEffect(() => {
    if (placed) return;
    if (more && document.documentElement.scrollHeight < back + window.innerHeight) return setN((x) => x + 2);
    window.scrollTo(0, back);
    setPlaced(true);
  }, [n, placed, more, back]);

  useEffect(() => {
    if (!more || !placed) return;
    let off = false;
    let raf = 0;
    void settled().then(() => {
      if (!off) raf = requestAnimationFrame(() => setTimeout(() => !off && setN((x) => x + by)));
    });
    return () => {
      off = true;
      cancelAnimationFrame(raf);
    };
  }, [n, more, placed, by]);

  return <>{more ? all.slice(0, n) : all}</>;
}

/** One card of a page built in steps; what's inside isn't worked out until its turn. */
export const Step = ({ children }: { children: () => ReactNode }) => <>{children()}</>;

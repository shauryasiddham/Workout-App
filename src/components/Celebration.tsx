import { useMemo } from 'react';
import { Icon } from './Icon';

/** Small confetti burst around a check mark. Confetti is hidden under reduced motion. */
export function Celebration() {
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const d = 70 + ((i * 37) % 50);
        return {
          x: Math.cos(a) * d,
          y: Math.sin(a) * d,
          r: ((i * 83) % 360) + 'deg',
          c: i % 3 === 0 ? 'var(--accent)' : i % 3 === 1 ? 'var(--text-dim)' : 'var(--text)',
          delay: (i % 5) * 20,
        };
      }),
    [],
  );
  return (
    <div className="celebrate" aria-hidden="true">
      <div className="confetti">
        {bits.map((b, i) => (
          <i
            key={i}
            style={{ background: b.c, animationDelay: `${b.delay}ms`, ['--x' as any]: `${b.x}px`, ['--y' as any]: `${b.y}px`, ['--r' as any]: b.r }}
          />
        ))}
      </div>
      <div className="check">
        <Icon name="check" size={52} stroke={2.6} />
      </div>
    </div>
  );
}

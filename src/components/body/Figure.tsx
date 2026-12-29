import { memo, useId, useLayoutEffect, useRef, useState } from 'react';
import type { MuscleId } from '../../domain/muscles';
import { reduced } from '../../motion';
import { ARM, BACK, BACK_FIBRES, BACK_JOINTS, EAR, FRONT, FRONT_FIBRES, FRONT_JOINTS, HAIR_BACK, HAIR_FRONT, HEAD, TORSO } from './shapes';

export type Side = 'front' | 'back';
const MIRROR = 'scale(-1 1)';

/** Best side to look at a muscle from. */
const FROM_BACK = new Set<MuscleId>(['triceps', 'lats', 'upback', 'rdelt', 'lowback', 'glutes', 'hams', 'calves', 'traps', 'abductors']);
export const sideOf = (m: MuscleId): Side => (FROM_BACK.has(m) ? 'back' : 'front');

const box = (m: MuscleId) => {
  const parts = (sideOf(m) === 'back' ? BACK : FRONT).filter(([id]) => id === m);
  const ys = parts.flatMap(([, d]) => [...d.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((x) => Number(x[1])));
  return [Math.min(...ys), Math.max(...ys)];
};

/**
 * One side of the body. Each muscle takes a shade from 0 (rested, not worked) to 3.
 * `zoom` moves in on one muscle.
 */
export const Figure = memo(function Figure({ side, shades, active, onPick, zoom, label }: { side: Side; shades: Partial<Record<MuscleId, number>>; active?: MuscleId | null; onPick?: (m: MuscleId) => void; zoom?: MuscleId; label?: string }) {
  const id = 'b' + useId().replace(/:/g, '');
  const cam = useRef<SVGGElement>(null);
  const parts = side === 'front' ? FRONT : BACK;
  const view = zoom ? '-90 0 180 216' : '-76 2 152 434';
  let camera: string | undefined;
  if (zoom) {
    const [a, b] = box(zoom);
    const k = Math.min(2.1, 170 / (b - a + 34));
    camera = `translate(0px, ${108 - ((a + b) / 2) * k}px) scale(${k})`;
  }
  useLayoutEffect(() => {
    if (!camera || reduced()) return;
    cam.current?.animate([{ transform: 'translate(0px, 3px) scale(0.48)' }, { transform: camera }], { duration: 650, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  }, [camera]);

  // When the colours change, the finished new drawing fades in over the old one. Recolouring every muscle
  // on every frame would mean redrawing the whole body each time; fading a picture costs next to nothing.
  const look = side + parts.map(([m]) => shades[m] ?? 0).join('');
  const [seen, setSeen] = useState<{ look: string; shades: typeof shades; old: typeof shades | null; n: number }>({ look, shades, old: null, n: 0 });
  if (seen.look !== look) setSeen({ look, shades, old: reduced() ? null : seen.shades, n: seen.n + 1 });
  const fading = seen.old !== null;

  const half = (shades: Partial<Record<MuscleId, number>>, live: boolean) => (
    <>
      <path d={TORSO} className="body-base" />
      <path d={ARM} className="body-base" />
      <path d={EAR} className="body-base" />
      {parts.map(([m, d], i) => (
        <path key={i} d={d} data-muscle={live ? m : undefined} className={`muscle s${shades[m] ?? 0}${live && active === m ? ' on' : ''}`} onClick={live && onPick ? () => onPick(m) : undefined} />
      ))}
      <path d={side === 'front' ? FRONT_FIBRES : BACK_FIBRES} className="body-fibre" />
      <path d={side === 'front' ? FRONT_JOINTS : BACK_JOINTS} className="body-joint" />
      <path d={TORSO + ARM} fill={`url(#${id})`} className="body-shade" />
    </>
  );
  const drawing = (shades: Partial<Record<MuscleId, number>>, live: boolean) => (
    <g ref={live ? cam : undefined} style={camera ? { transform: camera } : undefined}>
      <g>{half(shades, live)}</g>
      <g transform={MIRROR}>{half(shades, live)}</g>
      <path d={HEAD} className="body-base" />
      <path d={side === 'front' ? HAIR_FRONT : HAIR_BACK} className="body-hair" />
    </g>
  );
  return (
    <figure className="body-fig" data-side={side}>
      <span className="body-stack">
        <svg
          key={seen.n}
          viewBox={view}
          aria-hidden="true"
          className={(onPick ? 'tappable' : '') + (fading ? ' fresh' : '')}
          onAnimationEnd={fading ? () => setSeen((s) => ({ ...s, old: null })) : undefined}
        >
          <defs>
            <linearGradient id={id} x1="0" x2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.07" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.26" />
            </linearGradient>
          </defs>
          {drawing(shades, true)}
        </svg>
        {seen.old && (
          <svg viewBox={view} aria-hidden="true" className="was">
            {drawing(seen.old, false)}
          </svg>
        )}
      </span>
      {label && <figcaption className="muted-small">{label}</figcaption>}
    </figure>
  );
});

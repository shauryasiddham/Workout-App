import { memo } from 'react';
import { stretchOf, workOf, type MuscleId } from '../../domain/muscles';
import type { Muscle } from '../../domain/types';
import { sideOf } from './Figure';
import { ARM, BACK, FRONT, HEAD, TORSO } from './shapes';

// The outline is shared by every small figure on the page, so a long list stays light.
const defs = document.createElement('div');
defs.setAttribute('aria-hidden', 'true');
defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
defs.innerHTML = `<svg width="0" height="0"><defs><g id="body-half"><path d="${TORSO}"/><path d="${ARM}"/></g><path id="body-head" d="${HEAD}"/></defs></svg>`;
document.body.append(defs);

const LEGS = new Set<MuscleId>(['glutes', 'quads', 'hams', 'adductors', 'abductors']);
const LOW = new Set<MuscleId>(['calves', 'shins']);
const zone = (m: MuscleId) => (LOW.has(m) ? 'low' : LEGS.has(m) ? 'mid' : 'up');
const VIEW = { up: '-77 54 154 182', mid: '-68 184 136 160', low: '-61 292 122 144', all: '-184 2 368 434' };

const cache = new Map<string, { view: string; html: string }>();
function draw(main: MuscleId[], helper: MuscleId[]) {
  const key = main.join() + '|' + helper.join();
  let c = cache.get(key);
  if (!c) {
    const votes = main.map(sideOf);
    const side = votes.filter((s) => s === 'back').length * 2 > votes.length ? 'back' : votes.length ? (votes.filter((s) => s === 'front').length * 2 === votes.length ? votes[0] : 'front') : 'front';
    const zones = new Set(main.map(zone));
    const lit = (side === 'back' ? BACK : FRONT)
      .map(([m, d]) => (main.includes(m) ? `<path class="m" d="${d}"/>` : helper.includes(m) ? `<path class="h" d="${d}"/>` : ''))
      .join('');
    const half = `<use href="#body-half"/>${lit}`;
    c = { view: VIEW[zones.size === 1 ? [...zones][0] : 'all'], html: `<g>${half}</g><g transform="scale(-1 1)">${half}</g><use href="#body-head"/>` };
    cache.set(key, c);
  }
  return c;
}

/** Small picture of what an exercise works: bright for the main muscles, dimmer for the ones that help. */
export const MiniBody = memo(function MiniBody({ id, muscle, size = 48 }: { id: string; muscle?: Muscle; size?: number }) {
  const w = workOf(id, muscle ? [{ id, muscle }] : []);
  const st = stretchOf(id);
  const { view, html } = draw(st.length ? st : w.main, st.length ? [] : w.helper);
  return <svg className={'mini-body' + (st.length ? ' stretch' : '')} width={size} height={Math.round(size * 1.18)} viewBox={view} aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
});

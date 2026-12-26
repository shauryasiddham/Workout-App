import type { Eating, Share } from '../domain/eating';

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

function ShareRow({ label, s, unit }: { label: string; s: Share; unit: string }) {
  if (!s.of) return null;
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="row between">
        <span>{label}</span>
        <span className="muted-small num">
          {s.hit} of {s.of} {unit}
        </span>
      </span>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${(s.hit / s.of) * 100}%` }} />
      </div>
    </div>
  );
}

/** What the week's food looked like: what went well, one pattern, one thing to try. */
export function EatingLook({ e, over }: { e: Eating; over: boolean }) {
  if (e.days < 3)
    return (
      <p className="muted-small" style={{ margin: 0 }}>
        {e.days === 0 ? 'No meals logged this week.' : `You’ve logged ${e.days} day${e.days === 1 ? '' : 's'}.`}{' '}
        {over ? 'It takes 3 days to spot a pattern.' : 'Log at least 3 days this week and you’ll see what’s going well and one small thing to try.'}
        {e.water ? ` Water: about ${e.water.average} glasses on the days you counted.` : ''}
      </p>
    );
  const treats = [
    e.counts.sweets ? `sweets ${times(e.counts.sweets)}` : '',
    e.counts.fried ? `fried food ${times(e.counts.fried)}` : '',
    e.counts.drink ? `sugary drinks ${times(e.counts.drink)}` : '',
  ].filter(Boolean);
  return (
    <>
      <p className="muted-small num" style={{ margin: 0 }}>Based on the {e.days} days you logged.</p>
      {e.good.length > 0 && (
        <ul className="ticks">
          {e.good.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}
      <ShareRow label="Protein" s={e.protein} unit="meals" />
      <ShareRow label="Veg or fruit" s={e.plants} unit="meals" />
      <ShareRow label="Workout days with good fuel" s={e.fuel} unit={e.fuel.of === 1 ? 'day' : 'days'} />
      {treats.length > 0 && <p className="muted-small num" style={{ margin: 0 }}>Also: {treats.join(', ')}.</p>}
      {e.water && (
        <p className="muted-small num" style={{ margin: 0 }}>
          Water: about {e.water.average} glasses on the days you counted.
        </p>
      )}
      <div className="why">
        <strong>What stands out:</strong> {e.noticed}
      </div>
      <div className="why">
        <strong>One thing to try:</strong> {e.tryThis}
      </div>
      <p className="muted-small" style={{ margin: 0 }}>General guidance from what you typed, not medical advice.</p>
    </>
  );
}

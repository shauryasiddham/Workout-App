import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Meal } from '../domain/types';
import { useStore } from '../store/store';
import { buzz } from '../haptics';
import { Icon } from './Icon';

const MealSheet = lazy(() => import('./MealSheet').then((m) => ({ default: m.MealSheet })));

const SLOT_ORDER = { breakfast: 0, lunch: 1, snack: 2, dinner: 3 } as const;
const SLOT_NAMES = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' } as const;
const AMOUNT_WORDS = ['barely anything', 'small bowl', 'bowl', 'full plate', 'huge'];

export function WaterRow({ day }: { day: string }) {
  const goal = useStore((s) => s.data.settings.waterGoal);
  const n = useStore((s) => s.data.daily[day]?.water ?? 0);
  const add = useStore((s) => s.addWater);
  if (!goal) return null;
  return (
    <div className="water row between">
      <span className="stack" style={{ gap: 6, flex: 1 }}>
        <span className="num">
          <strong>Water</strong> <span className="muted-small">{n >= goal ? `${n} glasses, goal reached` : `${n} of ${goal} glasses`}</span>
        </span>
        <span className="glasses" aria-hidden="true">
          {Array.from({ length: Math.min(12, goal) }, (_, i) => (
            <i key={i} className={i < n ? 'on' : ''} />
          ))}
        </span>
      </span>
      {n > 0 && (
        <button className="icon-btn" aria-label="Remove a glass of water" onClick={() => add(day, -1)}>
          −
        </button>
      )}
      <button
        className="btn small outline"
        aria-label="Add a glass of water"
        onClick={() => {
          buzz(10);
          add(day, 1);
        }}
      >
        <Icon name="plus" size={16} /> Glass
      </button>
    </div>
  );
}

/** One day's meals and water, with adding and changing. */
export function DayFood({ day, addLabel = 'Add a meal', empty }: { day: string; addLabel?: string; empty?: string }) {
  const all = useStore((s) => s.data.meals);
  const meals = all.filter((m) => m.day === day).sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot] || a.at - b.at);
  const [open, setOpen] = useState<Meal | 'new' | null>(null);
  return (
    <>
      {meals.length > 0 ? (
        <ul className="meals">
          {meals.map((m) => (
            <li key={m.id}>
              <button className="meal" onClick={() => setOpen(m)} aria-label={`${SLOT_NAMES[m.slot]}: ${m.text}, ${AMOUNT_WORDS[m.amount]}. Tap to change`}>
                <span className="muted-small meal-slot">{SLOT_NAMES[m.slot]}</span>
                <span className="meal-text">{m.text}</span>
                <span className="muted-small">{AMOUNT_WORDS[m.amount]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        empty && <p className="muted-small" style={{ margin: 0 }}>{empty}</p>
      )}
      <button className="btn outline" onClick={() => setOpen('new')}>
        <Icon name="plus" size={18} /> {addLabel}
      </button>
      <WaterRow day={day} />
      {open && createPortal(
        <Suspense fallback={null}>
          <MealSheet key={open === 'new' ? 'new' : open.id} meal={open === 'new' ? undefined : open} day={day} onClose={() => setOpen(null)} />
        </Suspense>,
        document.getElementById('root')!,
      )}
    </>
  );
}

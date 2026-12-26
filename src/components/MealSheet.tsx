import { useMemo, useState } from 'react';
import type { Amount, FoodGroup, Meal, MealSlot } from '../domain/types';
import { AMOUNTS, groupLabel, GROUPS, parseMeal, slotFor, SLOTS } from '../domain/foods';
import { favourites } from '../domain/eating';
import { dayKey } from '../domain/week';
import { useStore } from '../store/store';
import { buzz } from '../haptics';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

/** A time on that day that suits the meal, for entries added later. */
function timeOn(day: string, slot: MealSlot): number {
  const now = Date.now();
  if (day === dayKey(now)) return now;
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, SLOTS.find((s) => s.id === slot)!.hour).getTime();
}

/** Say what you ate in your own words, and tap roughly how much. */
export function MealSheet({ meal, day, onClose }: { meal?: Meal; day: string; onClose: () => void }) {
  const memory = useStore((s) => s.data.foodMemory);
  const meals = useStore((s) => s.data.meals);
  const drafts = useStore((s) => s.data.drafts);
  const setDraft = useStore((s) => s.setDraft);
  const saveMeal = useStore((s) => s.saveMeal);
  const deleteMeal = useStore((s) => s.deleteMeal);
  const key = `meal:${day}`;
  const [text, setText] = useState(meal?.text ?? drafts[key]?.text ?? '');
  const [amount, setAmount] = useState<Amount | null>(meal?.amount ?? null);
  const [slot, setSlot] = useState<MealSlot>(meal?.slot ?? slotFor(Date.now()));
  const seen = useMemo(() => parseMeal(text, memory), [text, memory]);
  // your taps, kept on top of whatever is recognised as you type
  const [taps, setTaps] = useState<Partial<Record<FoodGroup, boolean>>>(() => {
    if (!meal) return {};
    const guess = parseMeal(meal.text, memory).groups;
    return Object.fromEntries(GROUPS.filter((g) => guess.includes(g.id) !== meal.groups.includes(g.id)).map((g) => [g.id, meal.groups.includes(g.id)]));
  });
  const groups = GROUPS.map((g) => g.id).filter((g) => taps[g] ?? seen.groups.includes(g));
  const again = useMemo(() => (meal ? [] : favourites(meals, slot)), [meal, meals, slot]);
  const typed = text.trim().length > 0;
  const tapped = Object.keys(taps).length > 0;

  const type = (v: string) => {
    setText(v);
    if (!meal) setDraft(key, v ? { text: v } : null);
  };
  const done = () => {
    if (!meal) setDraft(key, null);
    buzz(15);
    onClose();
  };
  const save = () => {
    if (!typed || amount === null) return;
    saveMeal({ id: meal?.id, day, at: meal?.at ?? timeOn(day, slot), slot, text: text.trim(), amount, groups });
    done();
  };

  return (
    <Sheet title={meal ? 'Change meal' : 'What did you eat?'} onClose={onClose}>
      <div className="chips" role="group" aria-label="Meal">
        {SLOTS.map((s) => (
          <button key={s.id} className="chip-btn" aria-pressed={slot === s.id} onClick={() => setSlot(s.id)}>
            {s.label}
          </button>
        ))}
      </div>

      {again.length > 0 && !typed && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="label">Again? One tap saves it</span>
          <div className="chips" role="group" aria-label="Meals you’ve had before">
            {again.map((m) => (
              <button
                key={m.id}
                className="chip-btn again"
                aria-label={`Log ${m.text} again, ${AMOUNTS[m.amount].label.toLowerCase()}`}
                onClick={() => {
                  saveMeal({ day, at: timeOn(day, slot), slot, text: m.text, amount: m.amount, groups: m.groups });
                  done();
                }}
              >
                <Icon name="plus" size={14} /> {m.text}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="meal-text">In your own words</label>
        <input id="meal-text" className="input" value={text} onChange={(e) => type(e.target.value)} placeholder="Dal, rice and salad" autoComplete="off" maxLength={140} enterKeyHint="done" />
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <span className="label">How much?</span>
        <div className="amounts" role="group" aria-label="How much">
          {AMOUNTS.map((a) => (
            <button key={a.id} aria-pressed={amount === a.id} onClick={() => setAmount(a.id)}>
              <span className="amount-dot" aria-hidden="true">
                <i style={{ width: 8 + a.id * 5, height: 8 + a.id * 5 }} />
              </span>
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {typed && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="label">What’s in it</span>
          <div className="chips" role="group" aria-label="What’s in it">
            {GROUPS.map((g) => (
              <button key={g.id} className="chip-btn" aria-pressed={groups.includes(g.id)} onClick={() => setTaps((t) => ({ ...t, [g.id]: !groups.includes(g.id) }))}>
                <span aria-hidden="true">{g.icon}</span> {groupLabel(g.id)}
              </button>
            ))}
          </div>
          <span className="muted-small" role="status">
            {tapped
              ? 'Got it. I’ll remember this one.'
              : seen.none
                ? 'That one’s new to me. Tap what’s in it and I’ll remember.'
                : seen.unknown.length
                  ? `Not sure about “${seen.unknown.slice(0, 2).join(' ')}”. Tap to fix anything.`
                  : seen.groups.length
                    ? 'Looks wrong? Tap to fix it.'
                    : 'Nothing to note here. Tap if I’ve missed something.'}
          </span>
        </div>
      )}

      <button className="btn primary big" disabled={!typed || amount === null} onClick={save}>
        {typed && amount === null ? 'Pick an amount' : 'Save'}
      </button>
      {meal && (
        <button
          className="btn ghost danger"
          onClick={() => {
            deleteMeal(meal.id);
            onClose();
          }}
        >
          <Icon name="trash" size={18} /> Delete meal
        </button>
      )}
    </Sheet>
  );
}

import type { AppData, FoodGroup, Meal, MealSlot } from './types';
import { dayKey, daysOfWeek, weekStart } from './week';

export type MealData = Pick<AppData, 'meals' | 'daily' | 'sessions' | 'settings'>;

export interface Share {
  hit: number;
  of: number;
}

export interface Eating {
  /** days with at least one meal logged */
  days: number;
  meals: number;
  /** breakfast, lunch and dinner (snacks aren't expected to be complete plates) */
  protein: Share;
  plants: Share;
  /** workout days with food logged: protein and at least one proper meal */
  fuel: Share;
  counts: Record<'sweets' | 'fried' | 'drink', number>;
  water: { days: number; goalDays: number; average: number } | null;
  good: string[];
  noticed: string | null;
  tryThis: string | null;
}

const has = (m: Meal, ...g: FoodGroup[]) => g.some((x) => m.groups.includes(x));
/** Paneer, curd and milk count towards protein too. */
const hasProtein = (m: Meal) => has(m, 'protein', 'dairy');
const NAMES: Record<MealSlot, string> = { breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', snack: 'snacks' };

/** Suggestions. Never beef or pork. */
export const IDEAS = {
  protein: {
    breakfast: 'Add an egg, some curd or a besan chilla to breakfast twice this week.',
    lunch: 'Add dal, chana, curd or chicken to lunch twice this week.',
    dinner: 'Add dal, paneer, fish or eggs to dinner twice this week.',
  },
  plants: {
    breakfast: 'Add a banana, an apple or some veg in your poha or eggs twice this week.',
    lunch: 'Add a sabzi, a salad or some sliced cucumber to lunch twice this week.',
    dinner: 'Add a sabzi, a soup or a salad to dinner twice this week.',
  },
  fuel: 'On workout days, plan one proper meal with dal, eggs, chicken, fish or paneer.',
  more: 'On workout days, try one more bowl of something you like, such as dal and rice or eggs on toast.',
  treats: 'If you feel like it, swap one sugary drink for water, or have fruit after one meal.',
  water: 'Keep a glass or bottle where you can see it.',
  steady: 'Nothing to change. Keep doing what you’re doing.',
} as const;

const main = (m: Meal): m is Meal & { slot: 'breakfast' | 'lunch' | 'dinner' } => m.slot !== 'snack';

/** The meal that misses out most often, if one stands out (at least 2 of them). */
function weakest(meals: Meal[], ok: (m: Meal) => boolean): 'breakfast' | 'lunch' | 'dinner' {
  const slots = (['breakfast', 'lunch', 'dinner'] as const).map((slot) => {
    const l = meals.filter((m) => m.slot === slot);
    return { slot, n: l.length, miss: l.filter((m) => !ok(m)).length };
  });
  return slots.sort((a, b) => b.miss / Math.max(1, b.n) - a.miss / Math.max(1, a.n) || b.miss - a.miss)[0].slot;
}

/** Look back at the week starting at `start`. Only what you logged is judged; gaps are never read as "didn't eat". */
export function eatingWeek(d: MealData, start: number, now = Date.now()): Eating {
  const keys = new Set(daysOfWeek(weekStart(start)));
  const meals = d.meals.filter((m) => keys.has(m.day));
  const byDay = new Map<string, Meal[]>();
  for (const m of meals) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m]);
  const plates = meals.filter(main);
  const share = (l: Meal[], ok: (m: Meal) => boolean): Share => ({ hit: l.filter(ok).length, of: l.length });
  const protein = share(plates, hasProtein);
  const plants = share(plates, (m) => has(m, 'veg', 'fruit'));

  const trained = new Set(d.sessions.filter((s) => s.finishedAt).map((s) => dayKey(s.finishedAt!)));
  const today = dayKey(now);
  // today isn't over yet, so it's left out of anything about whole days
  const trainDays = [...byDay.entries()].filter(([k]) => trained.has(k) && k !== today);
  const proper = (l: Meal[]) => l.some((m) => m.amount >= 2);
  const fuel: Share = { hit: trainDays.filter(([, l]) => proper(l) && l.some(hasProtein)).length, of: trainDays.length };
  const light = trainDays.filter(([, l]) => !proper(l)).length;

  const counts = { sweets: 0, fried: 0, drink: 0 };
  for (const m of meals) for (const g of ['sweets', 'fried', 'drink'] as const) if (m.groups.includes(g)) counts[g]++;
  const treats = counts.sweets + counts.fried + counts.drink;

  const goal = d.settings.waterGoal;
  const glasses = [...keys].map((k) => ({ k, n: d.daily[k]?.water ?? 0 })).filter((x) => x.n > 0);
  const water = goal && glasses.length ? { days: glasses.length, goalDays: glasses.filter((x) => x.n >= goal).length, average: Math.round((glasses.reduce((n, x) => n + x.n, 0) / glasses.length) * 10) / 10 } : null;

  const days = byDay.size;
  const base = { days, meals: meals.length, protein, plants, fuel, counts, water };
  if (days < 3) return { ...base, good: [], noticed: null, tryThis: null };

  const pct = (s: Share) => (s.of ? s.hit / s.of : 1);
  const good: string[] = [];
  if (protein.of >= 3 && pct(protein) >= 0.6) good.push(`Protein in ${protein.hit} of ${protein.of} meals`);
  if (plants.of >= 3 && pct(plants) >= 0.6) good.push(`Veg or fruit in ${plants.hit} of ${plants.of} meals`);
  if (fuel.of && fuel.hit === fuel.of) good.push(fuel.of === 1 ? 'Your workout day was well fuelled' : `All ${fuel.of} workout days were well fuelled`);
  const fruitDays = [...byDay.values()].filter((l) => l.some((m) => has(m, 'fruit'))).length;
  if (fruitDays >= 3) good.push(`Fruit on ${fruitDays} days`);
  if (water && water.goalDays >= 3) good.push(`Water goal reached on ${water.goalDays} days`);
  if (days >= 6) good.push(`You logged food on ${days} days`);

  let noticed: string;
  let tryThis: string;
  if (light && light >= fuel.of / 2) {
    noticed = `On ${light} workout day${light === 1 ? '' : 's'} you logged only small amounts. Training needs fuel, and your muscles need it to recover.`;
    tryThis = IDEAS.more;
  } else if (protein.of >= 3 && pct(protein) < 0.5) {
    const slot = weakest(plates, hasProtein);
    noticed = `Protein is often missing, mostly at ${NAMES[slot]}.`;
    tryThis = IDEAS.protein[slot];
  } else if (plants.of >= 3 && pct(plants) < 0.5) {
    const slot = weakest(plates, (m) => has(m, 'veg', 'fruit'));
    noticed = `Veg and fruit don’t show up much, mostly at ${NAMES[slot]}.`;
    tryThis = IDEAS.plants[slot];
  } else if (fuel.of >= 2 && fuel.hit < fuel.of) {
    noticed = `${fuel.of - fuel.hit} of ${fuel.of} workout days had no protein or no proper meal logged.`;
    tryThis = IDEAS.fuel;
  } else if (treats > days) {
    noticed = `Sweets, fried food or sugary drinks came up ${treats} times over ${days} days.`;
    tryThis = IDEAS.treats;
  } else if (water && water.days >= 3 && water.average < goal * 0.6) {
    noticed = `About ${water.average} glasses of water on the days you counted.`;
    tryThis = IDEAS.water;
  } else {
    noticed = 'A nicely balanced week.';
    tryThis = IDEAS.steady;
  }
  return { ...base, good: good.slice(0, 3), noticed, tryThis };
}

/** Meals you have most, newest first among equals, for one-tap repeats. */
export function favourites(meals: readonly Meal[], slot: MealSlot, max = 6): Meal[] {
  const m = new Map<string, { meal: Meal; score: number }>();
  for (const x of meals.slice(-200)) {
    const k = x.text.trim().toLowerCase();
    const cur = m.get(k);
    const add = x.slot === slot ? 3 : 1;
    m.set(k, { meal: !cur || x.at >= cur.meal.at ? x : cur.meal, score: (cur?.score ?? 0) + add });
  }
  return [...m.values()]
    .sort((a, b) => b.score - a.score || b.meal.at - a.meal.at)
    .slice(0, max)
    .map((x) => x.meal);
}

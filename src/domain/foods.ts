import type { IconName } from './icons';
import type { Amount, FoodGroup, MealSlot } from './types';

export const GROUPS: { id: FoodGroup; label: string; icon: IconName }[] = [
  { id: 'protein', label: 'Protein', icon: 'protein' },
  { id: 'grains', label: 'Grains', icon: 'grains' },
  { id: 'veg', label: 'Veg', icon: 'veg' },
  { id: 'fruit', label: 'Fruit', icon: 'fruit' },
  { id: 'dairy', label: 'Dairy', icon: 'dairy' },
  { id: 'sweets', label: 'Sweets', icon: 'sweets' },
  { id: 'fried', label: 'Fried', icon: 'fried' },
  { id: 'drink', label: 'Sugary drink', icon: 'drink' },
];
export const groupLabel = (g: FoodGroup) => GROUPS.find((x) => x.id === g)!.label;

export const AMOUNTS: { id: Amount; label: string }[] = [
  { id: 0, label: 'Barely anything' },
  { id: 1, label: 'Small bowl' },
  { id: 2, label: 'Bowl' },
  { id: 3, label: 'Full plate' },
  { id: 4, label: 'Huge' },
];

export const SLOTS: { id: MealSlot; label: string; hour: number }[] = [
  { id: 'breakfast', label: 'Breakfast', hour: 8 },
  { id: 'lunch', label: 'Lunch', hour: 13 },
  { id: 'dinner', label: 'Dinner', hour: 20 },
  { id: 'snack', label: 'Snack', hour: 16 },
];

export function slotFor(t: number): MealSlot {
  const h = new Date(t).getHours();
  return h >= 4 && h < 11 ? 'breakfast' : h >= 11 && h < 16 ? 'lunch' : h >= 18 && h < 23 ? 'dinner' : 'snack';
}

/** groups: words. A phrase uses "_" for a space. "-" means recognised, but nothing to note. */
// prettier-ignore
const FOODS: [string, string][] = [
  // South Asian
  ['protein', 'dal sambar rajma chana chole chickpea lentil moong masoor toor urad lobia kadhi_chawal haleem sprouts soya soya_chunks besan_chilla chilla cheela keema seekh_kebab kebab tikka chicken_tikka tandoori_chicken nihari korma chicken_curry butter_chicken fish_curry egg_curry egg_bhurji bhurji mutton mutton_curry gosht karahi'],
  ['protein,dairy', 'paneer paneer_tikka paneer_butter_masala shahi_paneer'],
  ['protein,dairy,veg', 'palak_paneer saag_paneer matar_paneer kadai_paneer'],
  ['protein,grains', 'biryani chicken_biryani mutton_biryani khichdi dosa masala_dosa idli uttapam pesarattu adai dal_rice dal_chawal rajma_chawal chole_chawal pongal egg_paratha keema_paratha kathi_roll chicken_roll dhokla thepla sattu_paratha'],
  ['protein,grains,veg', 'idli_sambar dosa_sambar'],
  ['grains,veg', 'veg_biryani pulao veg_pulao poha upma aloo_paratha gobi_paratha methi_paratha pav_bhaji vermicelli_upma bisi_bele_bath'],
  ['protein,grains,fried', 'chole_bhature'],
  ['grains', 'rice roti chapati paratha naan kulcha phulka puri_bhaji appam idiyappam puttu bhakri lemon_rice tamarind_rice jeera_rice rumali_roti pav daliya seviyan makhana murmura'],
  ['grains,dairy', 'curd_rice'],
  ['veg', 'sabzi sabji bhindi aloo_gobi gobi baingan bharta baingan_bharta palak saag sarson_ka_saag methi lauki tinda karela aloo_matar aloo_jeera aloo mixed_veg avial thoran poriyal kootu rasam vegetable_curry veg_curry undhiyu kachumber dum_aloo mushroom'],
  ['dairy', 'curd dahi yogurt yoghurt chaas buttermilk milk cheese lassi_salted doodh'],
  ['dairy,veg', 'raita'],
  ['dairy,drink', 'lassi sweet_lassi mango_lassi rose_milk badam_milk milkshake shake thandai cold_coffee falooda'],
  ['fried', 'samosa pakora pakoda bhajiya kachori vada medu_vada vada_pav aloo_tikki tikki puri poori bhatura bhature papad namkeen bhujia sev chakli murukku banana_chips mirchi_bajji bonda'],
  ['fried,veg', 'pani_puri golgappa'],
  ['grains,veg,fried', 'bhel bhel_puri chaat sev_puri papdi_chaat'],
  ['sweets', 'mithai gulab_jamun jalebi ladoo laddu barfi burfi halwa kheer rasgulla rasmalai kulfi peda sandesh mysore_pak gajar_halwa payasam shrikhand jaggery soan_papdi rabri imarti phirni sheera'],
  ['-', 'chai tea coffee black_coffee green_tea water nimbu_pani coconut_water pickle achar chutney ghee butter salt sugar_free'],
  // everyday basics
  ['protein', 'chicken grilled_chicken roast_chicken fish salmon tuna prawn shrimp egg eggs omelette omelet boiled_egg scrambled_egg meat beef steak pork ham bacon lamb turkey tofu beans baked_beans hummus nuts almonds peanut peanuts peanut_butter cashew walnut protein_shake protein_bar protein whey edamame seeds crab'],
  ['grains', 'bread toast pasta noodles maggi oats oatmeal porridge cereal cornflakes muesli granola quinoa wrap tortilla bagel bun crackers popcorn spaghetti macaroni ramen couscous'],
  ['protein,grains', 'chicken_sandwich egg_sandwich chicken_rice fish_rice chicken_wrap shawarma sushi dumplings momos momo'],
  ['grains,dairy', 'pizza mac_and_cheese cheese_sandwich grilled_cheese lasagna pancakes'],
  ['protein,grains,fried', 'burger chicken_burger fried_chicken_burger hot_dog'],
  ['grains,veg', 'sandwich veg_sandwich fried_rice veg_fried_rice chow_mein veg_noodles hakka_noodles'],
  ['protein,fried', 'fried_chicken chicken_65 fish_fry nuggets chicken_nuggets fried_fish'],
  ['veg', 'veg veggies vegetable vegetables salad soup tomato_soup carrot cucumber tomato onion broccoli spinach cabbage cauliflower peas corn beetroot capsicum lettuce potato potatoes mashed_potato sweet_potato stir_fry okra eggplant pumpkin zucchini kale'],
  ['fruit', 'fruit fruits apple banana mango orange grapes papaya watermelon melon pineapple guava pomegranate berries strawberry strawberries blueberries kiwi pear peach litchi lychee dates chikoo fruit_salad avocado raisins plum cherry amla'],
  ['fruit,dairy', 'smoothie fruit_yogurt fruit_raita'],
  ['fried', 'fries french_fries chips crisps onion_rings nachos spring_roll spring_rolls'],
  ['sweets', 'chocolate cake ice_cream cookie cookies biscuit biscuits candy sweets sweet dessert pastry donut doughnut brownie muffin pie pudding custard jam honey nutella waffle waffles croissant'],
  ['drink', 'coke cola pepsi sprite fanta soda soft_drink cold_drink thums_up limca juice fruit_juice orange_juice mango_juice frooti maaza energy_drink red_bull iced_tea lemonade sharbat sugarcane_juice sweet_tea bubble_tea hot_chocolate'],
  ['-', 'diet_coke coke_zero black_tea herbal_tea ketchup sauce mayo'],
];

/** common spellings → the one used above */
// prettier-ignore
const SPELL: Record<string, string> = {
  daal: 'dal', dhal: 'dal', dahl: 'dal', chapathi: 'chapati', chappati: 'chapati', chapatti: 'chapati', rotti: 'roti', rotis: 'roti', paratta: 'paratha', parotta: 'paratha', parantha: 'paratha', nan: 'naan',
  sambhar: 'sambar', idly: 'idli', dosai: 'dosa', biriyani: 'biryani', briyani: 'biryani', biriani: 'biryani', subzi: 'sabzi', bhaji: 'sabzi', panir: 'paneer', channa: 'chana', cholay: 'chole', chhole: 'chole', chickpeas: 'chickpea', lentils: 'lentil',
  yoghourt: 'yogurt', pakoras: 'pakora', samosas: 'samosa', pulav: 'pulao', pilaf: 'pulao', kabab: 'kebab', kabob: 'kebab', halva: 'halwa', khichri: 'khichdi', gulabjamun: 'gulab_jamun', panipuri: 'pani_puri', vadapav: 'vada_pav', pavbhaji: 'pav_bhaji',
  veges: 'veggies', veggie: 'veg', chawal: 'rice', bhat: 'rice', anda: 'egg', murgh: 'chicken', machli: 'fish', phal: 'fruit', kela: 'banana', seb: 'apple', aam: 'mango', tamatar: 'tomato', kheera: 'cucumber', curds: 'curd', chay: 'chai', icecream: 'ice_cream', milkshakes: 'milkshake',
};

const DICT = new Map<string, FoodGroup[]>();
for (const [groups, words] of FOODS) for (const w of words.split(' ')) if (!DICT.has(w)) DICT.set(w, groups === '-' ? [] : (groups.split(',') as FoodGroup[]));
const LONGEST = 4;

// prettier-ignore
const FILLER = new Set('a an the some of my with and in on for at from i had ate eat was were is just little bit lots lot more extra half full small big large plate bowl cup glass piece pieces slice slices one two three four five six few couple homemade home fresh hot cold leftover leftovers grilled boiled steamed roasted baked cooked spicy plain masala curry gravy fry dry brown white whole wheat style mixed'.split(' '));
const NOT = new Set(['no', 'without', 'minus', 'skip', 'skipped']);
/** cooking words that mean something when nothing more exact matched */
const HINT: Record<string, FoodGroup> = { fried: 'fried', sweet: 'sweets' };

export const normalFood = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}\s,+&/;]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** One letter off (added, missing, wrong or swapped)? Only for longer words, so "rice" never becomes "ice". */
export function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const ra = a.length - i - j;
  const rb = b.length - i - j;
  return (ra <= 1 && rb <= 1) || (ra === 2 && rb === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}

function lookup(word: string): FoodGroup[] | null {
  const w = SPELL[word] ?? word;
  const hit = DICT.get(w) ?? DICT.get(w.replace(/ies$/, 'y')) ?? DICT.get(w.replace(/es$/, '')) ?? DICT.get(w.replace(/s$/, ''));
  if (hit) return hit;
  if (w.length < 5 || w.includes('_') || FILLER.has(w)) return null;
  for (const [k, g] of DICT) if (k.length >= 5 && !k.includes('_') && near(w, k)) return g;
  for (const [k, v] of Object.entries(SPELL)) if (k.length >= 5 && near(w, k)) return DICT.get(v) ?? null;
  return null;
}

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export interface Parsed {
  groups: FoodGroup[];
  /** words it couldn't place */
  unknown: string[];
  /** nothing at all was recognised */
  none: boolean;
}

const order = (gs: Iterable<FoodGroup>) => {
  const s = new Set(gs);
  return GROUPS.map((g) => g.id).filter((g) => s.has(g));
};

/** Work out what's in a meal from your own words. `memory` is what you've taught it and always wins. */
export function parseMeal(text: string, memory: Record<string, FoodGroup[]> = {}): Parsed {
  const whole = normalFood(text);
  if (!whole) return { groups: [], unknown: [], none: true };
  if (own(memory, whole)) return { groups: order(memory[whole]), unknown: [], none: false };
  const groups = new Set<FoodGroup>();
  const unknown: string[] = [];
  let known = false;
  for (const item of whole.split(/[,+&/;]| and | with /).map((x) => x.trim()).filter(Boolean)) {
    if (own(memory, item)) {
      memory[item].forEach((g) => groups.add(g));
      known = true;
      continue;
    }
    const words = item.split(' ').map((w) => SPELL[w] ?? w);
    let not = false;
    for (let i = 0; i < words.length; ) {
      if (NOT.has(words[i])) {
        not = true;
        i++;
        continue;
      }
      let hit: FoodGroup[] | null = null;
      let len = 0;
      for (let n = Math.min(LONGEST, words.length - i); n >= 1 && !hit; n--) {
        const phrase = words.slice(i, i + n);
        const said = phrase.join(' ');
        hit = own(memory, said) ? memory[said] : lookup(phrase.join('_'));
        if (hit) len = n;
      }
      if (hit) {
        if (not) not = false;
        else hit.forEach((g) => groups.add(g));
        known = true;
        i += len;
        continue;
      }
      const w = words[i++];
      if (HINT[w]) groups.add(HINT[w]);
      else if (!FILLER.has(w) && !/^\d+$/.test(w)) unknown.push(w);
    }
  }
  return { groups: order(groups), unknown, none: !known && groups.size === 0 };
}

/** What to remember after you save a meal: your corrections, in your words. */
export function learn(text: string, groups: FoodGroup[], memory: Record<string, FoodGroup[]>): Record<string, FoodGroup[]> {
  const whole = normalFood(text);
  if (!whole) return memory;
  const guess = parseMeal(text, memory);
  const same = guess.groups.length === groups.length && guess.groups.every((g) => groups.includes(g));
  if (same && !guess.none) return memory;
  const next = { ...memory, [whole]: order(groups) };
  // one new word among known ones: whatever you added belongs to that word
  const added = groups.filter((g) => !guess.groups.includes(g));
  if (guess.unknown.length === 1 && added.length && guess.unknown[0] !== whole && guess.groups.every((g) => groups.includes(g))) next[guess.unknown[0]] = order(added);
  return next;
}

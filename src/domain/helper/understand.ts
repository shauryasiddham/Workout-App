import type { AppData, Equipment, ExerciseDef, Meal, MealSlot, Routine, Settings } from '../types';
import { findExercise } from '../library';
import { canDo, needsText } from '../gear';
import { usableGear } from '../ladders';
import { dateText } from '../dates';
import { plannedOn } from '../daily';
import { addDays, dayKey, weekKey } from '../week';
import { fromDisplayWeight, currentWeight, LB_PER_KG, toDisplayWeight } from '../body';
import { fmtLoad, fromLevel } from '../load';
import { goalLine } from '../goals';
import { learn, parseMeal, slotFor, SLOTS } from '../foods';
import { isStretch } from '../muscles';
import { morningMinutes } from '../morning';
import { restRoutine } from '../restDay';
import { markGoals, newEntry, nextRoutine, readyRoutines, swapActive, uid, withDays, withSettings, withWeight } from '../../store/store';
import { buildMorning, buildRoutine, focusName, freeName, minutesOf, musclesOf, type Focus, type Wish } from './build';
import { defOf, editList, editRoutine, extraFor, resize, routinesWith, swapIn, swapTarget, type SwapWish } from './act';
import { Cannot, Part, Pick, short, tidy, type Ctx } from './words';

/** What one part of a request comes to. */
interface Act {
  d: AppData;
  lines: string[];
  /** needs a yes first */
  confirm?: string;
  /** keep a restore point first */
  guard?: boolean;
  go?: { to: string; label: string };
  start?: Routine;
  undo?: boolean;
  /** the routine "it" means from here on */
  last?: string;
  /** words left over, when the reader worked them out itself */
  left?: string[];
}
type Reader = (p: Part, d: AppData, c: Ctx & { last?: string }) => Act | null;

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY = '(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:s|nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)s?';
const dow = (w: string) => DAY_NAMES.findIndex((n) => n.slice(0, 3).toLowerCase() === w.slice(0, 3));
const re = (s: string) => new RegExp(s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const open = (r: Routine) => ({ to: `/routine/${r.id}`, label: `Open ${r.name}` });
const byId = (d: AppData, id: string | undefined) => d.routines.find((r) => r.id === id);
const between = (n: number, lo: number, hi: number, what: string) => {
  if (n < lo || n > hi) throw new Cannot(`${what} should be between ${lo} and ${hi}.`);
  return n;
};
const BUILD = /\b(make|create|build|generate|give|design|plan|want|need|new)\b/;

/** Turn "it" into the routine this conversation is about. */
function named(p: Part, d: AppData, c: { last?: string }, must = false, pool?: Routine[]): Routine | null {
  let r = p.routine({ pool });
  if (r === 'last') r = byId(d, c.last) ?? null;
  if (!r && must) r = p.routine({ must: true, pool }) as Routine;
  return r as Routine | null;
}

const poolOf = (d: AppData, rs: Routine[]) => [...new Map(rs.flatMap((r) => r.exercises).map((e) => [e.exerciseId, defOf(d, e)])).values()];

const missing = (d: AppData) => new Cannot(d.routines.length ? `I can’t find that routine. You have ${list(d.routines.slice(0, 8).map((r) => r.name))}.` : 'You don’t have any routines yet.');

// ——— undo, go, start ———

const undo: Reader = (p, d) => (/^(?:please )?(?:undo|revert|take (?:it|that) back|undo (?:it|that|the last (?:one|change|thing)))$/.test(p.s) ? (p.eat(/.*/), { d, lines: [], undo: true }) : null);

const PAGES: [RegExp, string, string][] = [
  [/\b(?:my )?(?:progress|weight|stats|graphs?|charts?|streaks?|badges?|records?)(?: page)?\b/, '/progress', 'Progress'],
  [/\b(?:my )?goals?(?: page)?\b/, '/goals', 'Goals'],
  [/\b(?:my )?settings?(?: page)?\b/, '/settings', 'Settings'],
  [/\b(?:my )?(?:food|meals?|eating)(?: log| page)?\b/, '/food', 'Food'],
  [/\b(?:my )?morning(?: routine)?\b/, '/morning', 'Morning routine'],
  [/\b(?:my )?coach\b/, '/coach', 'Coach'],
  [/\b(?:home|today|(?:my )?next workout)(?: page| screen)?\b/, '/', 'Today'],
];

const go: Reader = (p, d, c) => {
  const nav = (to: string, label: string, left?: string[]): Act => ({ d, lines: [], go: { to, label }, left });
  const verb = p.eat(/^(?:please )?(?:show|open|go to|take me to|see|view|find|look at|whats|what is|hows|how is)\b(?: me)?/);
  if (!verb) {
    // just the name of a page
    for (const [r, to, label] of PAGES) if (new RegExp(`^(?:${r.source})$`).test(p.s)) return nav(to, label, []);
    return null;
  }
  if (p.eat(/\b(?:weekly|week|weeks) (?:report|review|summary)\b/)) {
    const first = Math.min(...d.sessions.map((s) => s.finishedAt ?? Infinity), ...d.meals.map((m) => m.at));
    if (!isFinite(first)) throw new Cannot('There’s nothing to report on yet. It fills in as you train.');
    return nav(`/week/${weekKey(addDays(c.now, -7))}`, 'Weekly report');
  }
  if (p.eat(/\blast (?:workout|session)\b/)) {
    const s = d.sessions[d.sessions.length - 1];
    if (!s) throw new Cannot('You haven’t finished a workout yet.');
    return nav(`/progress/workout/${s.id}`, 'Last workout');
  }
  const whole = p.fork();
  for (const [r, to, label] of PAGES) if (p.eat(r)) return nav(to, label);
  const r = named(p, d, c);
  if (r) return { ...nav(`/routine/${r.id}`, r.name), last: r.id };
  const f = focusIn(p)[0];
  if (f && !p.left().length && musclesOf(f)[0]) return nav(`/muscle/${musclesOf(f)[0]}`, focusName(f));
  const e = whole.exercise();
  if (e) return nav(`/progress/exercise/${e.id}`, short(e.name), whole.left());
  return null;
};

/** "do Legs today": on the Today card, not started. */
const choose: Reader = (p, d, c) => {
  const own = p.fork();
  if (!own.eat(/\b(?:do|pick|choose|use|switch to|make|want)\b/) || !own.eat(/\b(?:as |for )?(?:todays (?:workout|session)|today)\b/)) return null;
  own.eat(/\binstead\b/);
  const r = named(own, d, c);
  if (!r || own.left().length || r.rest) return null;
  if (d.active) throw new Cannot('You have a workout running. Finish it first, then I can change what’s up today.', '/workout');
  if (!r.exercises.length) throw new Cannot(`${r.name} has no exercises yet.`, `/routine/${r.id}`);
  return { d: { ...d, picked: { day: dayKey(c.now), routineId: r.id } }, lines: [`${r.name} is today’s workout. The usual order goes on from there.`], go: { to: '/', label: 'Open Today' }, last: r.id, left: [] };
};

const begin: Reader = (p, d, c) => {
  if (!p.eat(/\b(?:start|begin|lets do|lets start)\b/)) return null;
  const running = () => {
    if (d.active) throw new Cannot('You have a workout running. Finish it first, then I can start another.', '/workout');
  };
  if (p.eat(/\bmorning(?: routine| stretch| moves)?\b/)) return { d, lines: [], go: { to: '/morning', label: 'Morning routine' } };
  const plain = p.fork();
  if (plain.eat(/\b(?:(?:rest day|easy|light) )?(?:stretch(?:es|ing)?|rest day)\b/) && !plain.left().length) {
    running();
    const { routine } = restRoutine(d, c.now);
    return { d, lines: [], start: routine, left: [] };
  }
  const own = p.fork();
  const r = named(own, d, c);
  if (r && !own.left().length) {
    running();
    if (!r.exercises.length) throw new Cannot(`${r.name} has no exercises yet.`, `/routine/${r.id}`);
    return { d, lines: [], start: r, last: r.id, left: [] };
  }
  const wish = p.fork(`make ${p.s}`);
  const made = p.has(/\d+ minutes|\bstretch|\bworkout\b/) ? build(wish, d, c) : null;
  if (made?.last) {
    const fresh = byId(made.d, made.last)!;
    const all = p.fork();
    all.eat(/\b(?:todays|next|the|my) ?(?:workout|session|training)?\b/);
    if (all.left().length) {
      running();
      // just for now: nothing is added to your routines
      return { d, lines: [], start: fresh, left: wish.left() };
    }
  }
  p.eat(/\b(?:todays|next|a|my)\b/);
  if (p.left().length) return null;
  running();
  const next = nextRoutine(d, c.now);
  if (!next) throw new Cannot('You don’t have a routine yet. Ask me to make one, like “30 minute full body workout”.');
  return { d, lines: [], start: next, last: next.id };
};

// ——— things you log ———

/** "yesterday" → −1. Anything else is today. */
const dayOf = (p: Part) => (p.eat(/\byesterday\b/) ? -1 : (p.eat(/\b(?:today|so far|this morning|tonight|this evening|this afternoon|now)\b/), 0));
const dayWord = (n: number) => (n ? ' yesterday' : ' today');

const steps: Reader = (p, d, c) => {
  if (p.has(/\bgoal|\btarget/)) return null;
  const m = p.eat(/\b(?:(another|extra) )?(\d+) (?:(more|extra) )?steps\b/) ?? p.eat(/\bsteps? ()(\d+)()\b/);
  if (!m) return null;
  p.eat(/\b(?:walked|walk|took|did|log|add|put|set|my|step count)\b/);
  const off = dayOf(p);
  const key = dayKey(addDays(c.now, off));
  const more = !!(m[1] || m[3]);
  const n = between((more ? d.daily[key]?.steps ?? 0 : 0) + Number(m[2]), 0, 100000, 'Steps');
  return { d: { ...d, daily: { ...d.daily, [key]: { ...d.daily[key], steps: n, phoneAt: undefined } } }, lines: [`${n.toLocaleString()} steps saved for${dayWord(off)}.`] };
};

const water: Reader = (p, d, c) => {
  if (p.has(/\bgoal|\btarget/) || !p.has(/\bwater\b|\bglass(?:es)?\b/)) return null;
  if (p.has(/\bbottles?\b/)) throw new Cannot('I count water in glasses. Try “2 glasses of water”.');
  let n = 0;
  const vol = p.eat(/\b(\d+(?:\.\d+)?) ?(ml|l|litres?|liters?)\b/);
  if (vol) n = Math.max(1, Math.round((Number(vol[1]) * (vol[2] === 'ml' ? 1 : 1000)) / 250));
  const g = p.eat(/\b(?:(\d+)|a|an|another|1 more) (?:more )?(?:glass(?:es)?|cups?)(?: of)?\b/);
  if (g) n = Number(g[1] ?? 1);
  p.eat(/\bwater\b/);
  const verb = p.eat(/\b(?:drank|drink|had|have|log|add|drunk|some|put)\b/);
  p.eat(/\b(?:some|just|glass)\b/);
  if (!n && !verb) return null;
  n = between(n || 1, 1, 30, 'Glasses');
  const off = dayOf(p);
  const key = dayKey(addDays(c.now, off));
  const total = (d.daily[key]?.water ?? 0) + n;
  return { d: { ...d, daily: { ...d.daily, [key]: { ...d.daily[key], water: total } } }, lines: [`${n} ${n === 1 ? 'glass' : 'glasses'} of water added. That’s ${total}${dayWord(off)}.`] };
};

const weight: Reader = (p, d, c) => {
  const m = p.eat(/\b(?:weigh|weighed(?: in at)?|(?:my )?(?:body ?)?weight)(?: (?:is|was|now|about|today|in|at|to))* (\d+(?:\.\d+)?) ?(kg|kgs|kilos?|lbs?|pounds?)?(?=\s|$)/) ?? p.eat(/\b(?:im|i am) (?:now |about )?(\d+(?:\.\d+)?) (kg|kgs|kilos?|lbs?|pounds?)(?=\s|$)/);
  if (!m) return null;
  p.eat(/\b(?:log|add|now)\b/);
  const unit = m[2] ? (/^k/.test(m[2]) ? 'kg' : 'lb') : d.settings.units;
  const kg = fromDisplayWeight(Number(m[1]), unit);
  if (kg < 25 || kg > 300) throw new Cannot('That doesn’t look like a body weight. Check the number and try again.');
  const off = dayOf(p);
  const was = currentWeight(d.body);
  const far = was && Math.abs(kg - was) / was > 0.15;
  const said = `${toDisplayWeight(kg, d.settings.units)} ${d.settings.units}`;
  return { d: withWeight(d, kg, addDays(c.now, off)), lines: [`Weight saved: ${said}.`], confirm: far ? `Save ${said} as your weight? It’s quite different from last time.` : undefined };
};

const SLOT_WORD = /\b(?:(?:for|at|as|my|a|todays|yesterdays|to) )*(breakfast|brunch|lunch|dinner|supper|snacks?)(?: (?:was|is|today))?\b/i;
const meal: Reader = (p, d, c) => {
  const ate = p.has(/\b(?:had|ate|eaten)\b/);
  const slotWord = p.s.match(SLOT_WORD)?.[1];
  if ((!ate && (!slotWord || p.has(/\b(?:make|plan|create|build)\b/))) || p.has(/\bgoal\b|\bshow\b|\bopen\b/)) return null;
  const off = dayOf(p.fork());
  const text = p.raw
    .replace(/\b(?:please|can you|could you|just|i|i['’]ve|ive)\b/gi, ' ')
    .replace(/\b(?:log|had|ate|eaten|have had)\b/gi, ' ')
    .replace(SLOT_WORD, ' ')
    .replace(/\b(?:yesterday|today|this morning|tonight|this evening|this afternoon|so far)\b/gi, ' ')
    .replace(/[:.!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,-]*(?:(?:and|some|add|a|an|that|for)\s+)*|[\s,-]+$/gi, '')
    .trim();
  const got = parseMeal(text, d.foodMemory);
  if (got.none || !text) {
    if (!slotWord || BUILD.test(p.s) || (text && got.unknown.length > 4)) return null;
    throw new Cannot(text ? `I don’t know “${text}” yet. Add it on the Food page once and I’ll remember it.` : 'Tell me what you had, like “dal and rice for lunch”.', '/food');
  }
  const slot: MealSlot = slotWord ? (/^br/.test(slotWord) ? 'breakfast' : slotWord === 'lunch' ? 'lunch' : /^sn/.test(slotWord) ? 'snack' : 'dinner') : slotFor(c.now);
  const at = new Date(addDays(c.now, off));
  if (off) at.setHours(SLOTS.find((s) => s.id === slot)!.hour, 0, 0, 0);
  const amount: Meal['amount'] = /\bhuge\b/i.test(text) ? 4 : /\b(?:big|large|full plate|lots of)\b/i.test(text) ? 3 : /\b(?:small|little|bit of)\b/i.test(text) ? 1 : 2;
  const m: Meal = { id: uid(), day: dayKey(at.getTime()), at: at.getTime(), slot, text: cap(text), amount, groups: got.groups };
  return {
    d: { ...d, meals: [...d.meals, m], foodMemory: learn(m.text, m.groups, d.foodMemory) },
    lines: [`Saved for ${slot === 'snack' ? 'a snack' : slot}${off ? ' yesterday' : ''}: ${m.text}.`],
    go: { to: '/food', label: 'Open Food' },
    left: got.unknown.length > 2 ? got.unknown : [],
  };
};

// ——— goals and settings ———

const kgWeight = (d: AppData, n: number, unit?: string) => {
  const lb = unit && /^(?:lb|po)/.test(unit);
  // training weights are kept in the unit you use
  return !unit || !!lb === (d.settings.units === 'lb') ? n : Math.round((lb ? n / LB_PER_KG : n * LB_PER_KG) * 2) / 2;
};
const LOAD = /\b(?:at |with |to |of )?(\d+(?:\.\d+)?) ?(kg|kgs|kilos?|lbs?|pounds?)(?=\s|$)/;
const LEVEL = /\b(?:at |to )?(?:level|lvl) (\d+(?:\.\d+)?)\b/;

const goal: Reader = (p, d) => {
  if (p.has(/\bsteps?\b|\bwater\b|\bglasses\b|\bweek(?:ly)?\b|\bdelete\b|\bremove\b/)) return null;
  const said = p.eat(/\b(?:(?:my |new |a )*(?:goal|target)(?: (?:is|of|to|for))*|(?:i )?(?:want|need) to (?:do|hold|reach|get to|hit|be able to do))\b/);
  if (!said) return null;
  p.eat(/\b(?:add|set|change|make|update|new)\b/);
  p.eat(/\bgoals?\b/);
  p.eat(/\b(?:do|hold|reach|hit|get|clean)\b/);
  const lvl = p.eat(LEVEL);
  const kg = p.eat(LOAD);
  const secs = p.eat(/\b(\d+) (seconds|minutes)\b/);
  const reps = secs ? null : p.eat(/\b(\d+)(?: (?:clean )?reps?)?(?: of)?\b/);
  p.eat(/\breps?\b/);
  const mine = d.goals.filter((g) => !g.achievedAt).map((g) => defOf(d, { ...g, tips: [] }));
  const e = p.exercise();
  if (!e) return null;
  if (!lvl && !kg && !secs && !reps) throw new Cannot(`How many? Try “goal: 15 ${short(e.name).toLowerCase().replace(/s?$/, 's')}”.`);
  if (secs && e.kind !== 'time') return null;
  const n = secs ? Number(secs[1]) * (secs[2] === 'minutes' ? 60 : 1) : reps ? Number(reps[1]) : e.kind === 'time' ? 30 : 1;
  between(n, 1, e.kind === 'time' ? 3600 : 500, 'A goal');
  const load = lvl || e.equipment === 'machine' || e.equipment === 'cable' ? ('level' as const) : ('kg' as const);
  const w = lvl ? fromLevel(Number(lvl[1]), d.settings.levelKg) : kg ? kgWeight(d, Number(kg[1]), kg[2]) : 0;
  const had = mine.some((m) => m.id === e.id) ? d.goals.find((g) => !g.achievedAt && g.exerciseId === e.id) : undefined;
  const g = { id: had?.id ?? uid(), createdAt: had?.createdAt ?? Date.now(), exerciseId: e.id, name: e.name, reps: n, weight: w, load, kind: e.kind };
  const goals = had ? d.goals.map((x) => (x.id === had.id ? g : x)) : [...d.goals, g];
  const line = `${had ? 'Goal changed' : 'New goal'}: ${short(e.name)}, ${goalLine(g, d.settings.levelKg, d.settings.units)}.`;
  const marked = markGoals({ ...d, goals }, Date.now());
  return { d: marked.data, lines: [marked.reached.some((x) => x.id === g.id) ? `${line} You’ve already done it!` : line], go: { to: '/goals', label: 'Open Goals' } };
};

const THEMES: [RegExp, Settings['theme'], string][] = [
  [/\b(?:lime|green)\b/, 'lime', 'Lime'],
  [/\b(?:ocean|blue)\b/, 'ocean', 'Ocean'],
  [/\b(?:ember|orange)\b/, 'ember', 'Ember'],
  [/\bmidnight\b/, 'midnight', 'Midnight'],
  [/\b(?:mono|grey|gray)\b/, 'mono', 'Mono'],
  [/\b(?:violet|purple)\b/, 'violet', 'Violet'],
  [/\b(?:rose|pink)\b/, 'rose', 'Rose'],
  [/\bforest\b/, 'forest', 'Forest'],
];

const settings: Reader = (p, d) => {
  const set = (s: Partial<Settings>, line: string): Act => ({ d: withSettings(d, s), lines: [line] });
  p.eat(/\b(?:change|switch|turn|put|set|make|use|update|enable|go)\b/);
  p.eat(/^(?:\| )*to\b/);
  let m: RegExpMatchArray | null;

  if ((m = p.eat(/\b(dark|light|night)(?: ?(?:mode|theme|screen|look))(?: on)?\b/) ?? p.eat(/^(?:\| )*(dark|light)(?: on)?$/) ?? p.eat(/^(?:\| )*(?:it|everything) (dark)$/))) {
    const mode = m[1] === 'light' ? 'light' : 'dark';
    return set({ mode }, `${cap(mode)} mode is on.`);
  }
  if (p.eat(/\b(?:system|automatic|auto) (?:mode|theme)\b|\bmatch my phone\b/)) return set({ mode: 'system' }, 'Light and dark now follow your phone.');
  if (p.has(/\b(?:theme|colou?rs?|accent)\b/)) {
    for (const [r, theme, name] of THEMES)
      if (p.eat(r)) {
        p.eat(/\b(?:theme|colou?rs?|accent)(?: colou?r)?\b/);
        return set({ theme }, `The theme is ${name} now.`);
      }
    return null;
  }
  if ((m = p.eat(/\b(bigger|larger|large|big|smaller|small|normal)(?: size)? (?:text|font|letters|writing)(?: size)?\b/) ?? p.eat(/\b(?:text|font|letters)(?: size)? (?:is )?(bigger|larger|large|big|smaller|small|normal)\b/))) {
    const big = /big|large/.test(m[1]);
    return set({ textSize: big ? 'large' : 'normal' }, big ? 'Text is larger now.' : 'Text is back to normal size.');
  }
  if ((m = p.eat(/\b(figtree|barlow|manrope)(?: font)?\b/))) return set({ font: m[1] as Settings['font'] }, `The font is ${cap(m[1])} now.`);
  if ((m = p.eat(/\b(dashboard|focus|compact) (?:layout|view|mode)\b/))) return set({ layout: m[1] as Settings['layout'] }, `${cap(m[1])} layout is on.`);
  if ((m = p.eat(/\b(rounded|soft|square) corners\b/))) return set({ corners: m[1] as Settings['corners'] }, `Corners are ${m[1]} now.`);
  if ((m = p.eat(/^(?:\| )*(?:units? )?(?:to |in |is )?(kg|kgs|kilos?|kilograms?|lbs?|pounds?)(?: units?)?$/))) {
    const units = /^k/.test(m[1]) ? 'kg' : 'lb';
    return set({ units }, `Weights show in ${units} now.`);
  }
  if (p.eat(/\b(?:keep|leave) (?:my |the )?(?:screen|phone) (?:on|awake)\b/)) {
    const only = p.eat(/\b(?:while|during|when) (?:training|workouts?|working out)\b/);
    return set({ keepAwake: only ? 'training' : 'always' }, only ? 'The screen stays on during workouts.' : 'The screen stays on while the app is open.');
  }
  if (p.eat(/\blet (?:my |the )?(?:screen|phone) (?:sleep|turn off)\b/)) return set({ keepAwake: 'off' }, 'Your phone’s screen can sleep as usual.');
  if ((m = p.eat(/\b(?:suggestions|tips) (on|off)\b|\b(on|off) (?:the )?suggestions\b/))) {
    const on = (m[1] ?? m[2]) === 'on';
    return set({ suggest: on }, `Suggestions are ${on ? 'on' : 'off'}.`);
  }

  if ((m = p.eat(/\bsteps? (?:goal|target)(?: (?:to|is|of))* (\d+)\b/) ?? p.eat(/\b(?:goal|target)(?: (?:to|is|of))* (\d+) steps\b/) ?? p.eat(/\b(\d+) steps? (?:goal|target)\b/))) {
    const n = between(Number(m[1]), 500, 100000, 'A step goal');
    p.eat(/\b(?:a|per) day\b|\bdaily\b/);
    return set({ stepGoal: n }, `Your step goal is ${n.toLocaleString()} a day.`);
  }
  if ((m = p.eat(/\bwater (?:goal|target)(?: (?:to|is|of))* (\d+)(?: glasses)?\b/) ?? p.eat(/\b(?:goal|target)(?: (?:to|is|of))* (\d+) glasses(?: of water)?\b/))) {
    const n = between(Number(m[1]), 0, 20, 'Glasses a day');
    p.eat(/\b(?:a|per) day\b|\bdaily\b/);
    return set({ waterGoal: n }, n ? `Your water goal is ${n} glasses a day.` : 'Water counting is off.');
  }

  // rest between sets, for everything or one exercise
  if (p.eat(/\bno rest timer\b|\brest timer off\b|\b(?:off )(?:the )?rest timer\b/)) return set({ restSeconds: 0 }, 'The rest timer is off.');
  m = p.eat(/\brest(?:ing)?(?: (?:timer|time|period|between|sets|for|to|of|is|at))* (\d+(?:\.\d+)?)(?: (seconds|minutes))?\b/) ?? p.eat(/\b(\d+(?:\.\d+)?) (seconds|minutes)(?: of)? rest(?: timer| time)?\b/);
  if (m) {
    p.eat(/\bbetween sets\b/);
    const n = Number(m[1]);
    const s = between(Math.round(n * (m[2] === 'minutes' || (!m[2] && n <= 5) ? 60 : 1)), 0, 600, 'Rest (in seconds)');
    const said = s % 60 || !s ? `${s} seconds` : `${s / 60} minute${s === 60 ? '' : 's'}`;
    if (p.left().length) {
      const e = p.exercise(poolOf(d, d.routines), true);
      if (e) {
        const rs = routinesWith(d, e.id);
        return {
          d: { ...d, routines: d.routines.map((r) => ({ ...r, exercises: r.exercises.map((x) => (x.exerciseId === e.id ? { ...x, restSeconds: s } : x)) })) },
          lines: [`Rest after ${short(e.name)} is ${said} now, in ${list(rs.map((r) => r.name))}.`],
        };
      }
    }
    return set({ restSeconds: s }, `Rest between sets is ${said} now.`);
  }
  return null;
};

// ——— your week ———

const daysIn = (p: Part) => {
  const out: number[] = [];
  for (let m; (m = p.eat(re(`\\b${DAY}\\b`))); ) out.push(dow(m[0]));
  return [...new Set(out)];
};
const dayNames = (l: number[]) => list([...l].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAY_NAMES[x]));

/** The date a word stands for: today, tomorrow, or the next such weekday. */
function dateOf(word: string, now: number, from = 0): number {
  if (/^today/.test(word)) return addDays(now, 0);
  if (/^tomorrow/.test(word)) return addDays(now, 1);
  for (let i = from; ; i++) if (new Date(addDays(now, i)).getDay() === dow(word)) return addDays(now, i);
}
const sayDate = (t: number, now: number) => (dayKey(t) === dayKey(now) ? 'today' : dayKey(t) === dayKey(addDays(now, 1)) ? 'tomorrow' : dateText(t, { weekday: 'long' }));
const move = (d: AppData, now: number, days: Record<string, 'on' | 'off'>): AppData => {
  const old = dayKey(addDays(now, -14));
  return { ...d, moved: { ...Object.fromEntries(Object.entries(d.moved).filter(([k]) => k >= old)), ...days } };
};
const ONCE = `(?:todays?|tomorrows?|(?:this |next )?${DAY})`;

const schedule: Reader = (p, d, c) => {
  const now = c.now;
  let m: RegExpMatchArray | null;
  // move one workout, just this once
  if ((m = p.eat(re(`^(?:please |can you )?(?:move|shift|push|reschedule|postpone|delay|bring|change|do) (?:my |the )?(?:(${ONCE}) )?(?:workout|session|training)(?: (?:from|on) (${ONCE}))? (?:back |forward )?(?:to|until|till|on|for) (${ONCE})(?: instead)?$`)) ?? p.eat(re(`^(?:please )?(?:move|shift|postpone|reschedule) ()(${ONCE}) (?:to|until|till) (${ONCE})(?: instead)?$`)))) {
    const word = (m[1] || m[2] || '').replace(/^(?:this|next) /, '');
    let from = word ? dateOf(word, now) : now;
    if (!word && !plannedOn(d, now)) for (let i = 1; i < 8 && !plannedOn(d, from); i++) from = addDays(now, i);
    const to = dateOf(m[3].replace(/^(?:this|next) /, ''), now, dayKey(from) === dayKey(now) ? 1 : 0);
    if (dayKey(from) === dayKey(to)) return null;
    if (d.settings.workoutDays.length) {
      if (!plannedOn(d, from)) throw new Cannot(`There’s no workout planned for ${sayDate(from, now)}.`);
      if (plannedOn(d, to)) throw new Cannot(`${cap(sayDate(to, now))} is already a workout day. Say “skip ${sayDate(from, now)}” if you want to leave that one out.`);
    }
    return { d: move(d, now, { [dayKey(from)]: 'off', [dayKey(to)]: 'on' }), lines: [`Workout moved from ${sayDate(from, now)} to ${sayDate(to, now)}, just this once.`] };
  }
  if (p.has(BUILD) && !p.has(re(`${DAY}.*\\brest day\\b|\\brest day\\b.*${DAY}|\\btoday\\b.*\\brest day\\b|\\bnot?\\b|\\b(?:workout|training|gym) days\\b`)) && !p.has(/\b(?:want|need) to (?:train|work ?out)\b/)) return null;

  // one day off or on
  const off = /\b(?:skip|cancel|take .*\boff|no (?:workout|training)|day off|rest day|(?:im )?resting)\b/;
  const once = p.s.match(re(p.has(/\b(?:skip|cancel)\b/) ? `\\b(todays?|tomorrows?|(?:this )?${DAY})\\b` : `\\b(todays?|tomorrows?|this ${DAY})\\b`));
  if (once && p.has(off)) {
    p.eat(re(`\\b${ONCE}\\b`));
    p.eat(/\b(?:skip|cancel|take|no|make|resting)\b/);
    p.eat(/\b(?:rest day|day off|off)\b/);
    const t = dateOf(once[1].replace(/^this /, ''), now);
    return { d: move(d, now, { [dayKey(t)]: 'off' }), lines: [`${cap(sayDate(t, now))} is a rest day now. Your weekly goal stays as it is.`] };
  }
  if (once && !p.has(/\b(?:start|begin|show|open)\b/) && p.eat(/\b(?:ill |im |gonna |going to |will )?(?:train|training|work out|working out)\b/)) {
    p.eat(re(`\\b${ONCE}\\b`));
    p.eat(/\binstead\b/);
    const t = dateOf(once[1].replace(/^this /, ''), now);
    return { d: move(d, now, { [dayKey(t)]: 'on' }), lines: [`${cap(sayDate(t, now))} is a workout day now, just this once.`] };
  }

  // how often
  if ((m = p.eat(/\b(\d) (?:times|days|workouts|x|sessions)(?: (?:a|per|every|each))? week\b/) ?? p.eat(/\bweekly goal(?: (?:to|is|of))* (\d)\b/) ?? p.eat(/\b(\d) (?:times )?weekly\b/))) {
    p.eat(/\b(?:train|training|work ?out|working out|goal|set|change|weekly|exercise|go to the gym|workouts?)\b/);
    p.eat(/\b(?:goal|to)\b/);
    const n = between(Number(m[1]), 1, 7, 'Workouts a week');
    if (d.settings.workoutDays.length && d.settings.workoutDays.length !== n) throw new Cannot(`Your weekly goal follows your workout days (${dayNames(d.settings.workoutDays)}). Tell me the days instead, like “I train Monday, Wednesday and Friday”.`);
    return { d: withSettings(d, { weeklyGoal: n }), lines: [`Your goal is ${n} workout${n === 1 ? '' : 's'} a week.`] };
  }

  // your usual days
  const about = /\b(?:train|training|work ?out|working out|workout days?|training days?|workouts?|gym(?: days?)?|exercise|schedule|my days|rest days?|off)\b/;
  if (!p.has(about) || p.has(/\bmove\b|\bdelete\b/)) return null;
  const all = p.eat(/\b(?:every ?day|daily|all week)\b/) ? [0, 1, 2, 3, 4, 5, 6] : p.eat(/\bweekdays\b/) ? [1, 2, 3, 4, 5] : p.eat(/\bweekends\b/) ? [0, 6] : null;
  const range = p.raw.toLowerCase().match(re(`\\b(${DAY})\\s*(?:-|–|to|through|thru|till|until)\\s*(${DAY})\\b`));
  let days = daysIn(p);
  if (range) {
    days = [];
    for (let i = dow(range[1]); ; i = (i + 1) % 7) {
      days.push(i);
      if (i === dow(range[2])) break;
    }
  }
  if (all) days = [...new Set([...all, ...days])];
  if (!days.length) return p.eat(/^(?:i )?(?:train|work ?out) (?:on )?any ?(?:day|time)$/) ? { d: withDays(d, []), lines: ['Any day can be a workout day now.'] } : null;
  const cur = d.settings.workoutDays;
  const isOff = p.has(/\b(?:no|rest day|rest days|off|skip|stop|remove|not)\b/);
  const isMore = p.has(/\b(?:also|add|too|as well)\b/);
  p.eat(about);
  p.eat(about);
  for (const w of [/\b(?:make|change|set|remove|stop|skip|take|add|update)\b/, /\b(?:no|only|always|usually|now|as well|not|anymore|through|till|until)\b/, /\b(?:want|need)\b/, /\bdays?\b/, /\b(?:is|are|every)\b/]) p.eat(w);
  const next = isOff ? (cur.length ? cur : [0, 1, 2, 3, 4, 5, 6]).filter((x) => !days.includes(x)) : isMore ? [...cur, ...days] : days;
  if (!next.length) throw new Cannot('That would leave no workout days. Tell me which days you want instead.');
  const after = withDays(d, next);
  return { d: after, lines: [`You train on ${dayNames(after.settings.workoutDays)} now. Your weekly goal is ${after.settings.weeklyGoal}.`] };
};

// ——— changing routines ———

const rename: Reader = (p, d, c) => {
  const m = p.raw.match(/\b(?:rename|change the name of|change)\s+(.+?)(?:['’]s name)?\s+(?:to|as|into)\s+(.+)$/i);
  const call = p.raw.match(/\b(?:call|rename|name)\s+(it|that|this)\s+(?!to\b|as\b)(?:routine\s+)?(.+)$/i);
  const hit = call ?? (m && /\brename\b|\bname\b/i.test(p.raw) ? m : null);
  if (!hit && /^rename\b/.test(p.s)) throw new Cannot('What should the new name be? Try “rename Push to Chest day”.');
  if (!hit) return null;
  const who = p.fork(tidy(hit[1]));
  who.eat(/\bthis\b/) && (who.s = `it ${who.s}`);
  const r = named(who, d, c, true)!;
  const name = cap(hit[2].replace(/^["“'‘]+|["”'’.!?\s]+$/g, '').trim()).slice(0, 40);
  if (!name) return null;
  if (d.routines.some((x) => x.id !== r.id && x.name.toLowerCase() === name.toLowerCase())) throw new Cannot(`You already have a routine called ${name}.`);
  return { d: editRoutine(d, r.id, (x) => ({ ...x, name })), lines: [`${r.name} is called ${name} now.`], go: { to: `/routine/${r.id}`, label: `Open ${name}` }, last: r.id, left: who.left().filter((w) => w !== 'name') };
};

const copy: Reader = (p, d, c) => {
  if (!p.eat(/\b(?:duplicate|copy|clone|(?:make )?a copy of)\b/)) return null;
  const r = named(p, d, c, true)!;
  const made: Routine = { ...r, createdAt: Date.now(), id: uid(), name: freeName(`${r.name} (copy)`, d.routines), coach: undefined, coachStamp: undefined, exercises: r.exercises.map((e) => ({ ...e, id: uid() })) };
  return { d: { ...d, routines: [...d.routines, made] }, lines: [`Copied ${r.name}.`], go: open(made), last: made.id };
};

const wishIn = (p: Part): SwapWish | null =>
  p.eat(/\b(?:(?:something|an?|the) )?(?:(?:much|a bit|little) )?(?:easier|simpler|less hard)(?: (?:one|version|exercise|variation))?(?: (?:than|of))?\b/) || p.eat(/\b(?:is|are) too (?:hard|difficult|tough)\b/)
    ? 'easier'
    : p.eat(/\b(?:(?:something|an?|the) )?(?:(?:much|a bit|little) )?(?:harder|tougher|more difficult)(?: (?:one|version|exercise|variation))?(?: (?:than|of))?\b/) || p.eat(/\b(?:is|are) too easy\b/)
      ? 'harder'
      : p.eat(/\b(?:something|anything) (?:else|different|similar)\b|\b(?:a )?(?:different|another|other)(?: one| exercise)?\b/)
        ? 'other'
        : null;

const swap: Reader = (p, d, c) => {
  const verb = p.eat(/\b(?:swap(?: out)?|replace|switch(?: out)?|substitute|exchange|change)\b/);
  const sides = verb ? p.s.match(/^(.*?) (?:for|with|to|into) (.+)$/) : null;
  const running = /\b(?:this|this one|this exercise|the current (?:one|exercise))\b/;
  const wishes = /\b(?:easier|simpler|harder|tougher|too (?:hard|easy|difficult|tough)|less hard|more difficult)\b/;
  if (!verb && !p.has(wishes)) return null;

  let from = p;
  let to: SwapWish | null;
  let where: Routine | null = null;
  let toLeft: string[] = [];
  const place = (q: Part) => {
    const m = q.s.match(/^(.*) (?:in|on|from) ((?:(?!\b(?:in|on|from)\b).)+)$/);
    if (!m) return;
    const spot = q.fork(m[2]);
    const r = named(spot, d, c);
    if (r && !spot.left().length) {
      where = r;
      q.s = m[1];
    }
  };
  if (sides) {
    from = p.fork(sides[1]);
    const right = p.fork(sides[2]);
    place(right);
    to = wishIn(right) ?? right.exercise();
    if (!to) return null;
    toLeft = right.left();
  } else {
    to = wishIn(p) ?? (verb ? 'other' : null);
    if (!to) return null;
    p.eat(/\b(?:make|find|give|get)\b/);
  }
  place(from);
  const say = (id: SwapWish) => (id === 'easier' ? 'easier' : id === 'harder' ? 'harder' : 'other');

  if (from.eat(running)) {
    if (!d.active) throw new Cannot('No workout is running, so I don’t know which one you mean. Name the exercise, like “swap squats for something easier”.');
    const i = d.active.cursor;
    const cur = d.active.exercises[i];
    const target = swapTarget(d, cur.exerciseId, to, d.active.exercises.map((e) => e.exerciseId));
    if (!target) throw new Cannot(`I couldn’t find an ${say(to)} version of ${short(cur.name)} for your equipment.`);
    return { d: swapActive(d, i, target), lines: [`Swapped ${short(cur.name)} for ${short(target.name)} in this workout.`], go: { to: '/workout', label: 'Back to workout' }, left: [...from.left(), ...toLeft] };
  }

  const scope = where ? [where as Routine] : d.routines;
  const e = from.exercise(poolOf(d, scope), true);
  if (!e) {
    const other = from.fork().exercise();
    if (other && (to !== 'easier' && to !== 'harder' ? true : !named(from.fork(), d, c))) throw new Cannot(`${short(other.name)} isn’t in ${where ? (where as Routine).name : 'any of your routines'}.`);
    // a whole routine, a bit easier or harder
    if (to !== 'easier' && to !== 'harder') return null;
    const r = where ?? named(from, d, c);
    if (!r) return null;
    const step = to === 'easier' ? -1 : 1;
    const next = r.exercises.map((x) => ({ ...x, sets: Math.max(1, Math.min(5, x.sets + step)) }));
    if (next.every((x, i) => x.sets === r.exercises[i].sets)) throw new Cannot(`${r.name} can’t get much ${to} by changing sets. Try swapping one exercise.`);
    return { d: editList(d, r.id, () => next), lines: [`${r.name} has one set ${step < 0 ? 'less' : 'more'} of each exercise now.`], go: open(r), last: r.id, left: [...from.left(), ...toLeft] };
  }
  let next = d;
  const done: Routine[] = [];
  let target: ExerciseDef | null = null;
  for (const r of where ? [where as Routine] : routinesWith(d, e.id)) {
    const ids = r.exercises.map((x) => x.exerciseId);
    const t: ExerciseDef | null = target && !ids.includes(target.id) ? target : swapTarget(d, e.id, to, ids);
    if (!t) continue;
    if (typeof to === 'object' && ids.includes(t.id)) throw new Cannot(`${short(t.name)} is already in ${r.name}.`);
    target ??= t;
    next = swapIn(next, r.id, e.id, t);
    done.push(r);
  }
  if (!target) throw new Cannot(to === 'other' || typeof to === 'object' ? `I couldn’t find another exercise like ${short(e.name)} for your equipment.` : `I don’t know ${to === 'easier' ? 'an easier' : 'a harder'} version of ${short(e.name)} for your equipment.`);
  return {
    d: next,
    lines: [`Swapped ${short(e.name)} for ${short(target.name)} in ${list(done.map((r) => r.name))}.${canDo(target, usableGear(d)) ? '' : ` It needs: ${needsText(target, usableGear(d)).toLowerCase()}.`}`, ...(running2(d, e.id) ? ['The workout you’re doing now stays as it is.'] : [])],
    go: open(done[0]),
    last: done[0].id,
    left: [...from.left(), ...toLeft],
  };
};
const running2 = (d: AppData, exerciseId: string) => !!d.active?.exercises.some((e) => e.exerciseId === exerciseId);

const amounts: Reader = (p, d, c) => {
  if (p.has(/\bgoal\b|\brest\b/)) return null;
  const patch: { sets?: number; reps?: number; repsMax?: number; weight?: number } = {};
  let more = 0;
  let held = false;
  let plus = 0;
  let m: RegExpMatchArray | null;
  const down = p.has(/\b(?:reduce|decrease|lower|less|fewer|drop)\b/);
  if ((m = p.eat(/\b(\d+) (?:x|sets? of|sets? x) (\d+)(?:-(\d+))?(?: (?:reps?|seconds))?\b/))) Object.assign(patch, { sets: +m[1], reps: +m[2], repsMax: m[3] ? +m[3] : undefined });
  else {
    if ((m = p.eat(/\b(?:another|an extra|1 more|1 extra|a|1 less|1 fewer) sets?\b/))) more = /less|fewer/.test(m[0]) || down ? -1 : 1;
    else if ((m = p.eat(/\b(\d+) sets?(?: of)?\b/) ?? p.eat(/\bsets (?:to|at) (\d+)\b/))) patch.sets = +m[1];
    if ((m = p.eat(/\b(\d+)(?:-(\d+))? reps?(?: (?:of|for|per set))?\b/) ?? p.eat(/\breps (?:to|at) (\d+)(?:-(\d+))?\b/))) Object.assign(patch, { reps: +m[1], repsMax: m[2] ? +m[2] : undefined });
    else if ((m = p.eat(/\b(?:for )?(\d+) seconds\b/))) Object.assign(patch, { reps: +m[1], repsMax: undefined }), (held = true);
  }
  if ((m = p.eat(LEVEL))) patch.weight = fromLevel(+m[1], d.settings.levelKg);
  else if ((m = p.eat(/\b(?:by|add) (\d+(?:\.\d+)?) ?(kg|kgs|kilos?|lbs?|pounds?)(?=\s|$)/))) plus = kgWeight(d, +m[1], m[2]) * (down ? -1 : 1);
  else if ((m = p.eat(LOAD))) patch.weight = kgWeight(d, +m[1], m[2]);
  if (!more && !plus && !Object.keys(patch).length) return null;
  if (patch.sets) between(patch.sets, 1, 10, 'Sets');
  if (patch.reps) between(patch.repsMax ?? patch.reps, 1, 600, 'Reps');
  if (patch.weight) between(patch.weight, 0, 1000, 'Weight');
  const sure = !!plus || !!p.eat(/\b(?:set|make|change|use|put|do|increase|bump|raise|reduce|decrease|lower|drop|add|give|go|update)\b/) || !!patch.sets || !!more || p.has(/\b(?:everything|all|each|every)\b/);
  p.eat(/\b(?:up|down|weight|by)\b/);
  const every = p.eat(/\b(?:everything|all(?: (?:of|the|exercises))*|each(?: exercise)?|every exercise|for each)\b/);

  // the exercise first, so "leg press" isn't read as your Legs routine
  let e: ExerciseDef | null = null;
  let where: Routine | null = null;
  const m2 = p.s.match(/^(.*) (?:in|on|to|for|of) ((?:(?!\b(?:in|on|to|for|of)\b).)+)$/);
  if (m2) {
    const spot = p.fork(m2[2]);
    const r = named(spot, d, c);
    if (r && !spot.left().length && (every || p.fork(m2[1]).left().length)) {
      where = r;
      p.s = m2[1];
    }
  }
  if (!every && p.left().length) e = p.exercise(poolOf(d, where ? [where] : d.routines), true);
  if (!e && !where) {
    const other = every ? null : p.fork().exercise();
    if (other && !named(p.fork(), d, c)) {
      if (!patch.sets && !sure) return null;
      throw new Cannot(`${short(other.name)} isn’t in any of your routines. Say “add ${short(other.name).toLowerCase()} to…” first.`);
    }
    where = named(p, d, c, !!every);
    if (!where) return null;
  }
  if (held && e?.kind !== 'time') return null;
  const hit = (r: Routine) => (where ? r.id === where.id : true);
  if (!e && (patch.weight !== undefined || plus)) throw new Cannot('Tell me which exercise the weight is for, like “squats 40 kg”.');
  const touched = new Set<string>();
  const next = {
    ...d,
    routines: d.routines.map((r) =>
      !hit(r)
        ? r
        : {
            ...r,
            exercises: r.exercises.map((x) => {
              if (e ? x.exerciseId !== e.id : false) return x;
              touched.add(r.id);
              return { ...x, ...patch, ...(more ? { sets: Math.max(1, Math.min(10, x.sets + more)) } : {}), ...(plus ? { weight: Math.max(0, x.weight + plus) } : {}) };
            }),
          },
    ),
  };
  const rs = d.routines.filter((r) => touched.has(r.id));
  if (!rs.length) throw new Cannot(where ? `${where.name} has no exercises yet.` : 'I couldn’t find that exercise in your routines.');
  const now = byId(next, rs[0].id)!.exercises.find((x) => (e ? x.exerciseId === e.id : true))!;
  const dose = `${now.sets} × ${now.reps}${now.repsMax ? `–${now.repsMax}` : ''}${now.kind === 'time' ? ' s' : ''}${now.weight ? ` @ ${fmtLoad(now.weight, now.load, d.settings.levelKg, d.settings.units)}` : ''}`;
  const what = e
    ? `${short(e.name)} is ${dose} now, in ${list(rs.map((r) => r.name))}.`
    : more
      ? `Every exercise in ${rs[0].name} has one set ${more > 0 ? 'more' : 'less'}.`
      : `Every exercise in ${rs[0].name} is ${[patch.sets && `${patch.sets} sets`, patch.reps && `${patch.reps}${patch.repsMax ? `–${patch.repsMax}` : ''} reps`].filter(Boolean).join(' of ')} now.`;
  return { d: next, lines: [what], go: open(rs[0]), last: rs[0].id, confirm: sure || !e ? undefined : `Set ${short(e.name)} to ${dose} in ${list(rs.map((r) => r.name))}?` };
};

const add: Reader = (p, d, c) => {
  if (!p.eat(/\b(?:add|include|put)\b/) || p.has(/\bgoal\b/)) return null;
  const m = p.s.match(/^(.*) (?:to|in|into|on) (.+)$/);
  const what = p.fork(m ? m[1] : p.s);
  const spot = p.fork(m ? m[2] : '');
  const found: ExerciseDef[] = [];
  const before = what.fork();
  for (let e; found.length < 8 && (e = what.exercise()); ) if (!found.some((x) => x.id === e!.id)) found.push(e);
  let r = m ? named(spot, d, c) : null;
  if (m && !r) return null;
  if (!found.length) {
    const f = focusIn(before);
    before.eat(/\b(?:something|anything|an exercise|a move)\b/);
    before.eat(/\bstretch(?:es|ing)?\b/);
    if (!f.length || before.left().length) return null;
    r ??= named(spot, d, c, true)!;
    const e = extraFor(d, r, f.flatMap(musclesOf));
    if (!e) throw new Cannot(`I couldn’t find anything new for that in ${r.name}.`);
    found.push(e);
    what.s = '';
  }
  r ??= named(spot, d, c, true)!;
  const fresh = found.filter((e) => !r!.exercises.some((x) => x.exerciseId === e.id));
  if (!fresh.length) throw new Cannot(`${list(found.map((e) => short(e.name)))} ${found.length > 1 ? 'are' : 'is'} already in ${r.name}.`);
  const gear = usableGear(d);
  const needs = fresh.filter((e) => !canDo(e, gear)).map((e) => `${short(e.name)} needs: ${needsText(e, gear).toLowerCase()}.`);
  return { d: editList(d, r.id, (l) => [...l, ...fresh.map((e) => newEntry(e, d.sessions))]), lines: [`Added ${list(fresh.map((e) => short(e.name)))} to ${r.name}.`, ...needs], go: open(r), last: r.id, left: [...what.left(), ...spot.left()] };
};

const size: Reader = (p, d, c) => {
  const by = p.eat(/\badd (\d+) minutes\b/);
  const word = by ? null : p.eat(/\b(shorter|quicker|shorten|trim|longer|lengthen|extend)\b/);
  const to = by || p.has(/\b(?:new|a|an|another)\b/) || !p.has(/\b(?:make|change|set|cut|get|shorten|shorter|longer|trim|lengthen|extend)\b|^\|/) ? null : p.eat(/\b(?:to )?(?:about |around )?(\d+)(?:-(\d+))? minutes(?: long)?\b/);
  if (!by && !word && !to) return null;
  p.eat(/\b(?:make|change|set|cut|get|down|bit|little|much)\b/);
  p.eat(/\b(?:a bit|a little|bit|much|down)\b/);
  const r = named(p, d, c, !!word && !p.left().length);
  if (!r && word && p.has(/^(?:\| )*(?:the |my )?\S+(?: \S+)?(?: \|)*$/)) throw missing(d);
  if (!r || !r.exercises.length) return null;
  const now = minutesOf(r);
  const shorter = word && /^(?:sh|q|t)/.test(word[1]);
  const goal = by ? now + Number(by[1]) : to ? (Number(to[1]) + Number(to[2] ?? to[1])) / 2 : shorter ? Math.max(5, now * 0.7) : now * 1.3 + 2;
  const next = resize(d, r, goal);
  const mins = minutesOf({ ...r, exercises: next });
  const gone = r.exercises.length - next.length;
  if (JSON.stringify(next) === JSON.stringify(r.exercises)) throw new Cannot(`${r.name} is already about ${now} minutes, and I couldn’t get it any closer.`);
  const how = gone > 0 ? `${next.length} exercises instead of ${r.exercises.length}` : gone < 0 ? `${-gone} more exercise${gone === -1 ? '' : 's'}` : shorter || goal < now ? 'fewer sets' : 'more sets';
  return { d: editList(d, r.id, () => next), lines: [`${r.name} takes about ${mins} minutes now (${how}).`], go: open(r), last: r.id };
};

const mark: Reader = (p, d, c) => {
  if (!p.has(/\b(?:use|mark|keep|save|do|make)\b/) || !p.eat(/\b(?:for|on|as|a|an|during)(?: (?:my|the|a))? rest ?days?(?: (?:routine|stretch|one))?\b/)) return null;
  const make = !!p.eat(/\bmake\b/);
  p.eat(/\b(?:use|mark|keep|save|do|only)\b/);
  const r = named(p, d, c);
  if (!r || (make && p.left().length)) return null;
  return { d: editRoutine(d, r.id, (x) => ({ ...x, rest: true })), lines: [`${r.name} is for rest days now. It’s offered then, and stays out of your workouts.`], go: open(r), last: r.id };
};

const remove: Reader = (p, d, c) => {
  if (!p.eat(/\b(?:delete|remove|erase|get rid of|throw away|trash|take|drop)\b/)) return null;
  p.eat(/\bout\b(?= of)/);
  if (p.has(/\b(?:all (?:my )?data|everything|my account|the app)\b/) && !p.has(/\b(?:from|of|in)\b/)) throw new Cannot('Clearing the whole app is only in Settings, so it can’t happen by accident.', '/settings');
  if (p.eat(/\blast (?:workout|session)\b/)) {
    const s = d.sessions[d.sessions.length - 1];
    if (!s) throw new Cannot('There’s no finished workout to delete.');
    const said = `${s.routineName} (${dateText(s.finishedAt!, { weekday: 'long', month: 'short', day: 'numeric' })})`;
    return { d: { ...d, sessions: d.sessions.filter((x) => x.id !== s.id) }, lines: [`Deleted ${said}.`], confirm: `Delete your last workout, ${said}?`, guard: true };
  }
  if (p.eat(/\blast (?:meal|food|snack)\b/)) {
    const m = [...d.meals].sort((a, b) => b.at - a.at)[0];
    if (!m) throw new Cannot('There’s no meal to delete.');
    return { d: { ...d, meals: d.meals.filter((x) => x.id !== m.id) }, lines: [`Deleted ${m.text}.`], confirm: `Delete “${m.text}”?`, guard: true };
  }
  if (p.eat(/\bgoals?\b/)) {
    p.eat(/\bof \d+\b|\b\d+\b/);
    const pool = d.goals.map((g) => defOf(d, { ...g, tips: [] }));
    const e = p.exercise(pool, true) ?? (pool.length === 1 && !p.left().length ? pool[0] : null);
    if (!e) return p.left().length ? null : { d, lines: [], go: { to: '/goals', label: 'Goals' } };
    return { d: { ...d, goals: d.goals.filter((g) => g.exerciseId !== e.id) }, lines: [`Deleted your ${short(e.name)} goal.`], confirm: `Delete your ${short(e.name)} goal?`, guard: true };
  }
  if (p.eat(/\ball (?:of )?(?:my |the )?routines\b/)) {
    if (!d.routines.length) throw new Cannot('You have no routines to delete.');
    return { d: { ...d, routines: [], nextRoutineIndex: 0 }, lines: ['Deleted all your routines.'], confirm: `Delete all ${d.routines.length} routines? Your past workouts stay.`, guard: true };
  }

  // an exercise out of a routine
  const from = p.s.match(/^(.*) (?:from|of|in) (.+)$/);
  if (from) {
    const spot = p.fork(from[2]);
    const r = named(spot, d, c);
    if (!r) return null;
    const what = p.fork(from[1]);
    const out: ExerciseDef[] = [];
    for (let e; (e = what.exercise(poolOf(d, [r]).filter((x) => !out.includes(x)), true)); ) out.push(e);
    if (!out.length) {
      const other = what.exercise();
      if (other) throw new Cannot(`${short(other.name)} isn’t in ${r.name}.`);
      return null;
    }
    const ids = new Set(out.map((e) => e.id));
    return { d: editList(d, r.id, (l) => l.filter((e) => !ids.has(e.exerciseId))), lines: [`Took ${list(out.map((e) => short(e.name)))} out of ${r.name}.`], go: open(r), last: r.id, left: [...what.left(), ...spot.left()] };
  }
  const a = p.fork();
  const doomed: Routine[] = [];
  for (let r; (r = named(a, d, c, false, d.routines.filter((x) => !doomed.includes(x)))); ) doomed.push(r);
  const b = p.fork();
  const ex = !doomed.length || a.left().length ? b.exercise(poolOf(d, d.routines), true) : null;
  if (ex && (!doomed.length || b.left().length < a.left().length)) {
    const rs = routinesWith(d, ex.id);
    return { d: { ...d, routines: d.routines.map((r) => ({ ...r, exercises: r.exercises.filter((e) => e.exerciseId !== ex.id) })) }, lines: [`Took ${short(ex.name)} out of ${list(rs.map((r) => r.name))}.`], go: open(rs[0]), last: rs[0].id, left: b.left() };
  }
  if (!doomed.length) {
    if (p.has(/\b(?:routine|workout)\b/)) throw missing(d);
    if (p.left().length) return null;
    doomed.push(named(p, d, c, true)!);
  }
  const ids = new Set(doomed.map((r) => r.id));
  const names = list(doomed.map((r) => r.name));
  return { d: { ...d, routines: d.routines.filter((r) => !ids.has(r.id)) }, lines: [`Deleted ${names}.`], confirm: `Delete ${names}? Past workouts stay.`, guard: true, left: a.left() };
};

// ——— building ———

// prettier-ignore
const FOCUS: [RegExp, Focus][] = [
  [/\b(?:full|whole|entire|total) ?body\b|\ball over\b/, 'full'],
  [/\bupper back\b/, 'upback'], [/\blower back\b|\bspine\b/, 'lowback'], [/\bupper chest\b/, 'upchest'], [/\blower abs\b/, 'lowabs'],
  [/\bside abs\b|\bobliques?\b/, 'obliques'], [/\binner thighs?\b|\badductors?\b|\bgroin\b/, 'adductors'], [/\bouter (?:hips?|thighs?)\b|\babductors?\b/, 'abductors'],
  [/\bfront (?:shoulders?|delts?)\b/, 'fdelt'], [/\brear (?:shoulders?|delts?)\b/, 'rdelt'], [/\bside (?:shoulders?|delts?)\b/, 'sdelt'],
  [/\bupper ?(?:body|half)?\b/, 'upper'], [/\blower ?(?:body|half)\b|\blegs?(?: day)?\b|\bthighs?\b/, 'lower'],
  [/\bpush(?: day)?\b/, 'push'], [/\bpull(?: day)?\b/, 'pull'],
  [/\bcore\b|\bstomach\b|\btummy\b|\bbelly\b|\bmidsection\b/, 'core'], [/\bback\b/, 'back'], [/\bshoulders?\b|\bdelts?\b/, 'shoulders'], [/\barms?\b/, 'arms'],
  [/\bhips?\b/, 'hips'], [/\bcardio\b/, 'cardio'], [/\bchest\b|\bpecs?\b/, 'chest'], [/\bglutes?\b|\bbutt\b|\bbum\b|\bbooty\b/, 'glutes'], [/\babs?\b|\bsix ?pack\b/, 'abs'],
  [/\bquads?\b/, 'quads'], [/\bhamstrings?\b|\bhams\b/, 'hams'], [/\bcalf\b|\bcalves\b/, 'calves'], [/\bbiceps?\b/, 'biceps'], [/\btriceps?\b/, 'triceps'],
  [/\bforearms?\b|\bwrists?\b/, 'forearms'], [/\blats?\b/, 'lats'], [/\btraps?\b|\bneck\b/, 'traps'], [/\bshins?\b/, 'shins'],
];
/** The areas named, in the order you said them. */
function focusIn(p: Part): Focus[] {
  const out: { f: Focus; i: number }[] = [];
  const text = p.s;
  for (const [r, f] of FOCUS) {
    const m = p.eat(r);
    if (m) out.push({ f, i: text.indexOf(m[0].trim()) });
  }
  return out.sort((a, b) => a.i - b.i).map((x) => x.f);
}

// prettier-ignore
const KIT: [string, Equipment[]][] = [
  ['dumbbells?|dbs?', ['dumbbell']], ['barbells?', ['barbell']], ['kettlebells?|kbs?', ['kettlebell']], ['(?:gym )?machines?', ['machine', 'cable']], ['cables?', ['cable']],
  ['(?:resistance )?bands?', ['band']], ['(?:pull ?up )?bar', ['bench-bar']], ['weights?', ['dumbbell', 'barbell', 'kettlebell', 'machine', 'cable']],
];

const SPLITS: Record<number, Focus[]> = { 2: ['upper', 'lower'], 3: ['push', 'pull', 'lower'], 4: ['upper', 'lower', 'push', 'pull'] };

const build: Reader = (p, d) => {
  if (p.has(/\bmorning\b|\b(?:delete|remove|erase|add|swap|replace|rename|start|begin|move|skip|show|open|shorter|longer|shorten|easier|harder|goal)\b/)) return null;
  const called = p.raw.match(/\b(?:called|named)\s+["“'‘]?(.+?)["”'’.!?]*$/i);
  if (called) p.s = p.s.replace(/\b(?:called|named) .*$/, '');
  const verb = p.eat(BUILD);
  p.eat(BUILD);
  p.eat(/\banother\b/);
  const rest = !!p.eat(/\b(?:(?:for|on|during|in) )?(?:(?:my|the|a) )?(?:rest|off|recovery|lazy)(?: |-)?days?\b/) || !!p.eat(/\b(?:my )?days? off\b|\brecovery\b/);
  const noun = p.has(/\b(?:workout|routine|session|exercises?|training)\b/);
  const split = p.eat(/\b(\d)(?: day)? (?:split|day (?:plan|program(?:me)?|routine|workout))\b/);

  // equipment to leave out, then to use
  const no: Equipment[] = [];
  let only: Equipment[] | undefined;
  const NO = '(?:without|no|not using|except|avoid)(?: (?:any|using|the|my))?';
  p.eat(/\b(?:only|just)\b/);
  if (p.eat(re(`\\b${NO} (?:equipment|gear|gym)\\b`)) || p.eat(/\bbody ?weight(?: only)?\b|\bcalisthenics\b/)) only = ['none'];
  for (const [k, eq] of KIT) if (p.eat(re(`\\b${NO} (?:${k})\\b`))) no.push(...eq);
  if (no.length) for (const [k, eq] of KIT) if (p.eat(re(`\\b(?:or|and) (?:${k})\\b`))) no.push(...eq);
  const skip: string[] = [];
  if (p.has(re(`\\b${NO}\\b`))) {
    const [head, tail] = p.s.split(re(`\\b${NO}\\b`));
    const out = p.fork(tail);
    for (let e; skip.length < 5 && (e = out.exercise()); ) skip.push(e.id);
    if (skip.length) p.s = `${head} | ${out.s}`;
  }
  const notFor: Focus[] = [];
  if (!skip.length && p.has(re(`\\b${NO}\\b`))) {
    const [head, tail] = p.s.split(re(`\\b${NO}\\b`));
    const out = p.fork(tail);
    notFor.push(...focusIn(out));
    if (notFor.length) p.s = `${head} | ${out.s}`;
  }
  let include: ExerciseDef[] = [];
  const using = p.s.match(/\b(?:with|including|includes?)\b(.*)$/);
  if (using) {
    const inn = p.fork(using[1]);
    for (let e; include.length < 6 && (e = inn.exercise()); ) if (!include.some((x) => x.id === e!.id)) include.push(e);
    if (include.length) p.s = `${p.s.slice(0, using.index)} | ${inn.s}`;
  }
  for (const [k, eq] of KIT) if (p.eat(re(`\\b(?:(?:with|using|on) (?:(?:the|my|just|only) )?)?(?:${k})(?: only)?\\b`))) only = [...(only ?? []), ...eq];
  if (p.eat(/\bat home\b|\bhome\b/)) no.push('machine', 'cable');

  let stretch = !!p.eat(/\b(?:stretch(?:es|ing|y)?|mobility|flexibility|yoga|cool ?downs?|loosen(?: up)?)\b/);
  p.eat(/\b(?:stretch(?:es|ing)?|mobility)\b/);
  const m = p.eat(/\b(?:about |around )?(\d+)(?:-(\d+))? minutes(?: long)?\b/);
  let minutes = m ? (Number(m[1]) + Number(m[2] ?? m[1])) / 2 : undefined;
  if (minutes !== undefined) between(minutes, 1, 180, 'Minutes');
  const quick = !m && p.eat(/\b(quick|short|long)\b/);
  const easy = !!p.eat(/\b(?:easy|gentle|light|beginner|simple|relaxed|relaxing)\b/);
  const focus = split ? [] : focusIn(p);
  const plainRest = rest && !stretch && !easy;
  // "something for my rest days" means something light
  if (rest && !focus.length && !only && !stretch) stretch = true;
  if (quick) minutes = quick[1] === 'long' ? (stretch ? 20 : 45) : stretch ? 6 : 15;
  if (split && (split[1] in SPLITS)) {
    let next = d;
    const made: Routine[] = [];
    for (const f of SPLITS[Number(split[1])]) {
      const r = buildRoutine(next, { stretch: false, rest: false, focus: [f], minutes, only, no, easy });
      if (!r) continue;
      made.push(r);
      next = { ...next, routines: [...next.routines, r] };
    }
    if (!made.length) throw new Cannot('I couldn’t build that with your equipment.');
    return { d: next, lines: [`Made ${made.length} routines: ${list(made.map((r) => r.name))}. They take turns with your other workouts.`], go: { to: '/', label: 'See them' }, last: made[0].id };
  }
  if (split) return null;
  const detail = focus.length || notFor.length || stretch || minutes !== undefined || only || no.length || rest || include.length;
  // enough to go on: "legs without machines", "20 minute workout", "make me a workout"
  const score = (verb ? 1 : 0) + (noun ? 1 : 0) + (focus.length || notFor.length ? 1 : 0) + (stretch && !plainRest ? 1 : 0) + (minutes !== undefined ? 1 : 0) + (only || no.length ? 1 : 0) + (rest ? 1 : 0) + (include.length ? 1 : 0);
  if (score < 2 || !(detail || (verb && noun))) return null;
  // a wish without saying what for ("I want legs") is too thin
  if (!noun && !stretch && !rest && minutes === undefined && !only && !no.length && !/make|create|build|generate|design/.test(verb?.[0] ?? '')) return null;
  p.eat(/\b(?:exercise|workout|routine|session)\b/);
  const areas = focus.includes('full') ? (['full'] as Focus[]) : focus;
  const wish: Wish = { stretch, rest, focus: areas, minutes, only, no, skip, notFor, include, easy, name: called ? freeName(cap(called[1].trim()).slice(0, 40), d.routines) : undefined };
  const r = buildRoutine(d, wish);
  if (!r) throw new Cannot('I couldn’t find exercises for that with your equipment. Try another area, or leave the equipment out.');
  const mins = minutesOf(r);
  const names = r.exercises.map((e) => short(e.name));
  const lines = [`Made ${r.name}: ${names.length} ${stretch ? (names.length === 1 ? 'stretch' : 'stretches') : names.length === 1 ? 'exercise' : 'exercises'}, about ${mins} minute${mins === 1 ? '' : 's'}.`, `${list(names)}.`];
  if (r.rest) lines.push(rest ? 'It’s offered on your rest days and doesn’t count as a workout.' : 'It’s kept for rest days, so it won’t replace a workout.');
  if (minutes && Math.abs(mins - minutes) > Math.max(5, minutes * 0.3)) lines.push('That’s as close as I could get to the time you asked for.');
  return { d: { ...d, routines: [...d.routines, r] }, lines, go: open(r), last: r.id };
};

const morning: Reader = (p, d) => {
  if (!p.eat(/\bmornings?(?: (?:routine|stretch(?:es|ing)?|workout|exercises?|moves|session))?\b/)) return null;
  const m = p.eat(/\b(\d+)(?:-(\d+))? minutes(?: long)?\b/);
  const quick = p.eat(/\b(?:quick|short)\b/);
  const verb = p.eat(BUILD) ?? p.eat(/\b(?:change|set)\b/);
  p.eat(/\b(?:stretch(?:es|ing)?|every day|daily)\b/);
  if (!m && !quick && !verb) return null;
  const moves = buildMorning(between(m ? Number(m[2] ?? m[1]) : quick ? 3 : 5, 1, 20, 'Minutes'));
  const mins = morningMinutes(moves);
  return {
    d: { ...d, morning: moves },
    lines: [`Your morning routine is ${moves.length} moves, about ${mins} minute${mins === 1 ? '' : 's'}: ${list(moves.map((x) => x.name))}.`],
    go: { to: '/morning', label: 'Open morning routine' },
    confirm: d.morning.length ? `Replace your morning routine (${d.morning.length} moves) with a new ${mins}-minute one?` : undefined,
    guard: d.morning.length > 0,
  };
};

const READERS: Reader[] = [undo, choose, remove, rename, copy, schedule, steps, water, weight, goal, settings, meal, mark, amounts, size, swap, add, morning, begin, go, build];

// ——— the whole request ———

export interface Done {
  kind: 'do';
  /** what changes, in plain words */
  lines: string[];
  /** ask this first */
  confirm: string | null;
  /** words or parts that weren't understood */
  missed: string[];
  data: AppData;
  changed: boolean;
  guard: boolean;
  go?: { to: string; label: string };
  start?: Routine;
  undo: boolean;
  last?: string;
}
export type Reply =
  | Done
  | { kind: 'pick'; question: string; key: string; options: { label: string; value: string }[] }
  | { kind: 'cannot'; message: string; open?: string }
  | { kind: 'lost'; tries: string[] };

/** Refusals, questions and things already done are never read as orders. */
const NEVER = /\b(?:dont|do not|didnt|did not|never|shouldnt|havent|wont|cannot|cant|isnt|arent|wasnt|stop asking|not)\b/;
const QUESTION = /^(?:how|what|why|when|who|which|where|is|are|does|do i|did|should|am)\b/;
const TOLD = new Set('did done finished was were yesterday if unless except never not dont remind alarm timer call buy book email text message'.split(' '));
/** Telling, not asking: only things you log can come from it. */
const PAST = /\b(?:did|done|finished|walked|had|ate)\b/;
const LOGS = () => [steps, water, weight, meal];
const VERBS = '(?:make|create|build|generate|give me|add|delete|remove|get rid of|erase|rename|swap|replace|switch|change|set|move|skip|log|start|begin|open|show|go to|turn|had|ate|drank|drink|walked|i weigh|weigh|duplicate|copy|undo|put|train|keep|mark|shorten|use (?:kg|kilos|pounds|lbs?)|call (?:it|that)|goal|my goal|step goal|water goal|rest (?:for |timer |time |to )*\\d|(?:dark|light) (?:mode|theme)|(?:bigger|larger|smaller) text|\\d[\\d,.]*k? steps|\\d+ glass(?:es)?|(?:a|an|another) (?:[a-z0-9-]+ ){0,5}(?:workout|stretch|routine|session)\\b)';
const LEAD = '(?:(?:please|also|then|and|i|i’ve|i\'ve|can you|could you|to) )*';
const WHY = re(`(?<=\\S)[\\s,]+(?:so that|so (?=(?:i|im|i'm|i’m|my)\\b)|because|cause|cuz|since (?=i\\b)|in order to)\\b.*?(?=(?:\\s*,)?\\s+(?:and|then|also)\\s+${LEAD}${VERBS}\\b|$)`);

/** Several things asked for at once, split where a new one starts. */
export function splitUp(text: string): string[] {
  const clean = text
    .replace(/\s+/g, ' ')
    .replace(/^\s*(?:(?:so|ok|okay|hey|hi|hello|well|um)\b[\s,]*)+(?:steady\b[\s,]*)?/i, '')
    .replace(new RegExp(WHY.source, 'gi'), '');
  return clean
    .split(new RegExp(`\\s*(?:(?:,(?!\\d)|;|\\.(?!\\d)|!|&)\\s*(?:(?:and|then|also|plus)\\s+)*|\\s(?:and|then|plus)\\s+(?:(?:then|also)\\s+)?)(?=${LEAD}${VERBS}\\b)`, 'i'))
    .map((s) => s.trim().replace(/[.,;!?]+$/, ''))
    .filter(Boolean);
}

type Reading = { act: Act; left: string[] } | Pick | Cannot | null;

function read(raw: string, d: AppData, c: Ctx & { last?: string }, safe: ReadonlySet<string>): Reading {
  const whole = new Part(raw, { ...c, d }, safe);
  whole.s = whole.s.replace(/^(?:please |can you |could you |would you |will you |id like (?:you )?to |i want you to )+/, '');
  if (NEVER.test(whole.s)) return null;
  const asking = QUESTION.test(whole.s);
  let best: Reading = null;
  let cost = Infinity;
  for (const reader of READERS) {
    if (asking && reader !== go) continue;
    if (PAST.test(whole.s) && !LOGS().includes(reader)) continue;
    const p = whole.fork();
    let got: Reading = null;
    let price = Infinity;
    try {
      const act = reader(p, d, { ...c, d });
      if (act) {
        const left = act.left ?? p.left();
        if (left.length > 3 || left.some((w) => TOLD.has(w))) continue;
        got = { act, left };
        price = left.length;
      }
    } catch (x) {
      if (!(x instanceof Pick) && !(x instanceof Cannot)) throw x;
      got = x;
      price = x instanceof Pick ? 0.6 : 0.8;
    }
    if (price < cost) {
      best = got;
      cost = price;
    }
    if (cost === 0) break;
  }
  return best;
}

/** What a request means and what it would change. Changes nothing itself. */
export function understand(text: string, d: AppData, opts: { now?: number; last?: string; choices?: Record<string, string> } = {}): Reply {
  const c = { d, now: opts.now ?? Date.now(), choices: opts.choices ?? {}, last: opts.last };
  // your own names are never "corrected"
  const safe = new Set([...d.routines.map((r) => r.name), ...d.customExercises.map((e) => e.name)].flatMap((n) => n.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 2));
  const parts = splitUp(text);
  const acts: Act[] = [];
  const missed: string[] = [];
  let cur = d;
  for (const raw of parts) {
    const got = read(raw, cur, c, safe);
    if (got instanceof Pick) return { kind: 'pick', question: got.question, key: got.key, options: got.options };
    if (got instanceof Cannot) return { kind: 'cannot', message: got.message, open: got.open };
    if (!got) {
      missed.push(raw);
      continue;
    }
    acts.push(got.act);
    missed.push(...got.left);
    cur = got.act.d;
    if (got.act.last) c.last = got.act.last;
  }
  if (!acts.length) return { kind: 'lost', tries: closest(text, d) };
  const lines = acts.flatMap((a) => a.lines);
  const asks = acts.map((a) => a.confirm).filter(Boolean) as string[];
  const start = [...acts].reverse().find((a) => a.start)?.start;
  return {
    kind: 'do',
    lines,
    confirm: asks.length ? asks.join(' ') : null,
    missed,
    data: cur,
    changed: cur !== d,
    guard: acts.some((a) => a.guard),
    go: [...acts].reverse().find((a) => a.go)?.go,
    start,
    undo: acts.some((a) => a.undo),
    last: c.last,
  };
}

// ——— examples ———

interface Example {
  text: string;
  about: RegExp;
}
/** Things to ask for that fit what you have. */
export function examples(d: AppData): Example[] {
  const r = readyRoutines(d.routines).find((x) => x.exercises.length > 1) ?? readyRoutines(d.routines)[0];
  const e = r?.exercises.find((x) => !isStretch(x.exerciseId) && findExercise(x.exerciseId));
  const out: Example[] = [
    { text: 'Full body stretch for my rest days', about: /stretch|rest|lazy|mobil|yoga|flex|recover|sore/i },
    { text: '20 minute leg workout without machines', about: /workout|routine|make|build|leg|exercise|train|machine|minute/i },
  ];
  if (r && e) out.push({ text: `Swap ${short(e.name).toLowerCase()} for something easier`, about: /swap|easier|harder|replace|change|instead|hard/i });
  if (r) out.push({ text: `Make ${r.name} shorter`, about: /short|long|time|quick|routine/i });
  out.push(
    { text: '8000 steps and 2 glasses of water', about: /step|water|walk|drink|drank|log/i },
    { text: 'I train Monday, Wednesday and Friday', about: /day|week|schedule|train|plan|move/i },
    { text: 'Move today’s workout to tomorrow', about: /move|skip|today|tomorrow|day/i },
    { text: 'Rest 60 seconds and turn on light mode', about: /rest|timer|mode|setting|dark|light|text|colou?r/i },
    { text: 'Goal: 15 push-ups', about: /goal|target|reach|push|pull/i },
    { text: 'Had dal and rice for lunch', about: /food|eat|ate|had|lunch|dinner|breakfast|meal/i },
  );
  if (r) out.push({ text: `Start ${r.name}`, about: /start|begin|go|do/i });
  return out;
}

const closest = (text: string, d: AppData) => {
  const all = examples(d);
  const words = text.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const score = (e: Example) => words.filter((w) => new RegExp(e.about.source, 'i').test(w)).length;
  return [...all].sort((a, b) => score(b) - score(a)).slice(0, 3).map((e) => e.text);
};

import type { AppData, ExerciseDef, Routine } from '../types';
import { LIBRARY } from '../library';
import { near } from '../foods';
import { STARTERS } from '../ladders';

/** Asks you to choose: the answer comes back in `choices` under `key`. */
export class Pick extends Error {
  constructor(public question: string, public key: string, public options: { label: string; value: string }[]) {
    super(question);
  }
}
/** Understood, but it can't be done; says why. */
export class Cannot extends Error {
  constructor(message: string, public open?: string) {
    super(message);
  }
}

// prettier-ignore
const NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fortyfive: 45, fifty: 50, sixty: 60, ninety: 90 };

/** Words worth fixing when they're one letter off. */
// prettier-ignore
const KNOWN = 'make create build generate routine workout stretch stretching session minute minutes second seconds delete remove rename replace switch duplicate start tomorrow yesterday today monday tuesday wednesday thursday friday saturday sunday shorter longer easier harder shoulders shoulder chest triceps biceps glutes hamstrings hamstring calves quads forearms morning weight weigh water glasses breakfast lunch dinner snack light screen bigger smaller larger dumbbell dumbbells barbell kettlebell machine machines equipment without bodyweight upper lower whole steps settings progress goals undo something exercise exercises mobility cardio settings theme sets reps rest days'.split(' ');
/** Short words people often mistype. */
// prettier-ignore
const SLIPS: Record<string, string> = { mak: 'make', maek: 'make', amke: 'make', ful: 'full', fulll: 'full', bdy: 'body', wrkout: 'workout', workot: 'workout', wokrout: 'workout', excercise: 'exercise', excercises: 'exercises', strt: 'start', mintue: 'minutes', mintues: 'minutes', tmrw: 'tomorrow', tmr: 'tomorrow', tomorow: 'tomorrow', tommorow: 'tomorrow', wednsday: 'wednesday', pls: 'please', sqauts: 'squats', sqats: 'squats', w: 'with' };
const KNOWN_SET = new Set(KNOWN);
/** Real words that sit one letter away from a command: never "fixed". */
// prettier-ignore
const REAL = new Set('todays tomorrows yesterdays deleted removed created renamed replaced switched started starts makes builds built weighed walked stretched stretches workouts routines sessions trust chess cheat boring mourning height eight later water waiter lighter tight fight sight might right night after other lunge dinners lunches snacks steep stops setting taking baking hester goal reset resets rests exercised crest quest'.split(' '));

const fixed = (w: string, safe: ReadonlySet<string>) => {
  if (own(SLIPS, w) && !safe.has(w)) return SLIPS[w];
  if (w.length < 5 || KNOWN_SET.has(w) || REAL.has(w) || safe.has(w) || /\d/.test(w)) return w;
  const hits = KNOWN.filter((k) => k.length >= 5 && near(w, k));
  return hits.length === 1 || (hits.length > 1 && hits.every((h) => h.replace(/s$/, '') === hits[0].replace(/s$/, ''))) ? hits[0] : w;
};

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’‘`]/g, '')
    .replace(/(\d)[,\s](?=\d{3}\b)/g, '$1')
    .replace(/(\d+(?:\.\d+)?)\s?k\b/g, (_, n) => String(Math.round(Number(n) * 1000)))
    .replace(/(\d)\s*[-–—]\s*(\d)/g, '$1~$2')
    .replace(/[-–—/_()"“”!?:]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/,/g, ' , ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/~/g, '-')
    .replace(/\b(push|pull|chin|sit|step|muscle|press|warm|cool|v)\s+(up|down)(s?)\b/g, '$1$2$3')
    .replace(/\bpressup/g, 'pushup')
    .replace(/\s+/g, ' ')
    .trim();

/** One tidy, lower-case line: numbers as digits, compound words joined, small typos fixed. */
export function tidy(text: string, safe: ReadonlySet<string> = new Set()): string {
  return plain(text)
    .replace(/\bhalf an hour\b|\bhalf hour\b/g, '30 minutes')
    .replace(/\b(?:an|one|1) hour\b/g, '60 minutes')
    .replace(/\bforty five\b/g, '45')
    .replace(/\bone (?=(?:glass|cup|rep|set|minute|more)\b)/g, '1 ')
    .replace(/(\d) ?x ?(?=\d)/g, '$1 x ')
    .replace(/(\d)(mins?|minutes?|secs?|seconds?|kgs?|kilos?|lbs?|s|x|glasses|steps|reps)\b/g, '$1 $2')
    .split(' ')
    .map((w) => (w in NUMBERS && !safe.has(w) ? String(NUMBERS[w]) : fixed(w, safe)))
    .join(' ')
    .replace(/\bmins?\b/g, 'minutes')
    .replace(/\bminute\b/g, 'minutes')
    .replace(/\b(?:secs?|second)\b/g, 'seconds');
}

const single = (w: string) => (w.length <= 3 || /ss$/.test(w) ? w : /(?:ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? `${w.slice(0, -3)}y` : w.replace(/s$/, ''));
// prettier-ignore
const SHORT: Record<string, string> = { db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', ohp: 'overhead press', rdl: 'romanian deadlift', situp: 'crunch', bicep: 'biceps', bicycle: 'bicycle', tricep: 'triceps', pec: 'pec', delt: 'delt', pulldown: 'lat pulldown', farmer: 'farmer', bw: 'bodyweight', pike: 'pike' };
const KEEP = new Set(['biceps', 'triceps', 'abs', 'press', 'cross', 'pec']);
export const keyWords = (s: string, short = true): string[] =>
  plain(s.replace(/\((seconds|knees bent|legs straight)\)/gi, ''))
    .split(' ')
    .filter((w) => w && w !== ',')
    .map((w) => (KEEP.has(w) ? w : single(w)))
    .flatMap((w) => (short && own(SHORT, w) ? SHORT[w].split(' ') : [w]));
function own(o: object, k: string) {
  return Object.prototype.hasOwnProperty.call(o, k);
}

const same = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && near(a, b));
/** Where `part` sits in `list`, or -1. */
const inside = (list: string[], part: string[], eq = same) => {
  for (let i = 0; i + part.length <= list.length; i++) if (part.every((w, k) => eq(list[i + k], w))) return i;
  return -1;
};

/** What a request is being read against. */
export interface Ctx {
  d: AppData;
  now: number;
  choices: Record<string, string>;
}

/** One part of a request. Whatever is recognised is eaten; what's left over wasn't understood. */
export class Part {
  s: string;
  constructor(public raw: string, public c: Ctx, safe: ReadonlySet<string>) {
    this.s = tidy(raw, safe);
  }
  /** The same request, reading only this bit of it. */
  fork(s = this.s): Part {
    const p: Part = Object.create(Part.prototype);
    return Object.assign(p, { raw: this.raw, c: this.c, s });
  }
  has(re: RegExp) {
    return re.test(this.s);
  }
  eat(re: RegExp): RegExpMatchArray | null {
    const m = this.s.match(re);
    if (m) this.s = `${this.s.slice(0, m.index)} | ${this.s.slice(m.index! + m[0].length)}`.replace(/\s+/g, ' ').trim();
    return m;
  }
  /** Take out words i…i+n. */
  private cut(i: number, n: number) {
    const w = this.s.split(' ');
    w.splice(i, n, '|');
    this.s = w.join(' ');
  }

  /** The routine named here, if any. Asks when several fit. */
  routine(opts: { must?: boolean; pool?: Routine[] } = {}): Routine | 'last' | null {
    const pool = opts.pool ?? this.c.d.routines;
    const words = this.s.split(' ');
    const keys = pool.map((r) => ({ r, k: keyWords(r.name, false) })).filter((x) => x.k.length);
    const simple = (w: string) => (KEEP.has(w) ? w : single(w));
    const list = words.map(simple);
    // the whole name, longest first
    const whole = keys
      .map((x) => {
        const full = inside(list, x.k);
        if (full >= 0) return { ...x, i: full, n: x.k.length };
        const core = x.k.filter((w) => !GENERIC.has(w));
        const i = core.length ? inside(list, core) : -1;
        return { ...x, i, n: core.length };
      })
      .filter((x) => x.i >= 0)
      .sort((a, b) => b.n - a.n);
    if (whole.length) {
      const tied = whole.filter((x) => x.n === whole[0].n && x.i === whole[0].i);
      const { i, n } = whole[0];
      const r = this.choose('routine', words.slice(i, i + n).join(' '), tied.map((x) => x.r));
      this.cut(i, n);
      return r;
    }
    // part of a name: "full body" for "Full Body A"
    for (let n = Math.min(4, words.length); n >= 1; n--)
      for (let i = 0; i + n <= words.length; i++) {
        const part = list.slice(i, i + n);
        if (part.includes('|') || part.every((w) => GENERIC.has(w) || w.length < 3 || SMALL.has(w))) continue;
        const hits = keys.filter((x) => inside(x.k, part) >= 0).map((x) => x.r);
        if (!hits.length) continue;
        const r = this.choose('routine', words.slice(i, i + n).join(' '), hits);
        this.cut(i, n);
        return r;
      }
    if (this.has(/\b(it|that one)\b/)) {
      this.eat(/\b(it|that one)\b/);
      return 'last';
    }
    if (opts.must) {
      if (pool.length === 1) return pool[0];
      if (!pool.length) throw new Cannot('You don’t have a routine for that yet. Ask me to make one, like “30 minute full body workout”.');
      return this.choose('routine', '', pool);
    }
    return null;
  }
  private choose(kind: string, said: string, list: Routine[]): Routine {
    const key = `${kind}:${said}`;
    const picked = list.find((r) => r.id === this.c.choices[key]);
    if (picked) return picked;
    if (list.length === 1) return list[0];
    const twins = new Set(list.map((r) => r.name)).size < list.length;
    throw new Pick('Which routine?', key, list.slice(0, 6).map((r) => ({ label: twins ? `${r.name} · ${r.exercises.length} exercises` : r.name, value: r.id })));
  }

  /** The exercise named here, if any, from everything the app knows or just from `pool`. */
  exercise(pool?: ExerciseDef[], near = false): ExerciseDef | null {
    const all = pool ?? [...this.c.d.customExercises, ...LIBRARY];
    const words = this.s.split(' ');
    const list = words.map((w) => (KEEP.has(w) ? w : single(w)));
    const keys = all.map((e) => ({ e, k: keyOf(e) }));
    for (let n = Math.min(6, words.length); n >= 1; n--)
      for (let i = 0; i + n <= words.length; i++) {
        const seg = list.slice(i, i + n);
        if (seg.includes('|') || seg.includes(',')) continue;
        const part = seg.flatMap((w) => (own(SHORT, w) ? SHORT[w].split(' ') : [w]));
        const exact = keys.filter((x) => x.k.length === part.length && inside(x.k, part) === 0);
        const hits = exact.length ? exact : part.every((w) => LOOSE.has(w) || SMALL.has(w) || w.length < 3) ? [] : keys.filter((x) => part.every((w) => !SMALL.has(w) && x.k.some((y) => same(y, w))));
        if (!hits.length) continue;
        const said = words.slice(i, i + n).join(' ');
        const e = this.chooseExercise(said, [...new Map(hits.map((x) => [x.e.id, x.e])).values()], near);
        this.cut(i, n);
        return e;
      }
    return null;
  }
  private chooseExercise(said: string, list: ExerciseDef[], only: boolean): ExerciseDef {
    const key = `exercise:${said}`;
    const picked = list.find((e) => e.id === this.c.choices[key]);
    if (picked) return picked;
    if (list.length === 1) return list[0];
    const { sessions, routines } = this.c.d;
    const known = new Map<string, number>();
    for (const x of [...sessions.slice(-30).flatMap((s) => s.exercises), ...routines.flatMap((r) => r.exercises)]) known.set(x.exerciseId, (known.get(x.exerciseId) ?? 0) + 1);
    // the only one of these you've ever used is the one you mean
    const mine = list.filter((e) => known.has(e.id));
    if (mine.length === 1 && !only) return mine[0];
    const easy = new Set(Object.values(STARTERS).flat());
    const rank = (e: ExerciseDef) => (known.get(e.id) ?? 0) * 10 + (easy.has(e.id) ? 5 : 0) - e.name.length / 10;
    throw new Pick(`Which ${said}?`, key, [...list].sort((a, b) => rank(b) - rank(a)).slice(0, 6).map((e) => ({ label: short(e.name), value: e.id })));
  }

  /** Words that didn't mean anything here. */
  left(): string[] {
    return this.s.split(' ').filter((w) => w && w !== '|' && w !== ',' && !FILLER.has(w));
  }
}

const keyCache = new Map<string, string[]>();
function keyOf(e: ExerciseDef): string[] {
  let k = keyCache.get(e.id + e.name);
  if (!k) keyCache.set(e.id + e.name, (k = keyWords(e.name)));
  return k;
}
export const short = (name: string) => name.replace(/ \(seconds\)$/, '');

const GENERIC = new Set('day workout routine session training'.split(' '));
/** Never enough on their own to mean an exercise. */
// prettier-ignore
const LOOSE = new Set('leg arm single one 1 bodyweight machine dumbbell barbell kettlebell cable band wide close seated standing lying side low high front back reverse hip chest shoulder core lat calf glute biceps triceps wall floor bar bench body knee toe ab abs grip press hold stretch jump twist walk supported assisted elevated rear shin wrist neck ankle ring one-arm slow light power pause box forward deep cross overhead open book the'.split(' '));
const SMALL = new Set('a an the my me to of in on for and or with at by it is as up i do no new all this that so'.split(' '));
// prettier-ignore
export const FILLER = new Set('a an the my me mine i id im ill you your we us our lets let please pls plz can could would will like want wanna need gotta to for of with in on at from into and or also then plus just some any that this it its these those is are be am as by do does have has get got go going give now ok okay hey hi hello steady thanks thank kindly maybe really very new nice good great bit so up out too again here there exercise exercises routine routines workout workouts session sessions training day days set plan thing things one ones something quickly background during every each about around roughly like'.split(' '));

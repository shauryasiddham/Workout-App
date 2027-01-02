import { isStretch } from '../domain/muscles';
import { create } from 'zustand';
import type { AppData, ExerciseDef, Feel, Goal, Meal, MorningMove, PathId, Profile, Readiness, Routine, RoutineExercise, Session, SessionExercise, SetLog, Settings } from '../domain/types';
import { newlyReached } from '../domain/goals';
import { dayKey } from '../domain/week';
import { checkLevelUps, editedByHand, planRoutines, planSessions, stampOf, type CoachReview } from '../domain/coach';
import { pathById, previousLevelIndex } from '../domain/paths';
import { emptyData } from './migrations';
import { addPoint, saveSoon } from './persist';
import type { Change } from '../domain/review';
import { aimFor, isEased, planOf, weightStep, type AimContext } from '../domain/aim';
import { usableGear } from '../domain/ladders';
import { learn } from '../domain/foods';
import { withPhoneSteps, type PhoneSteps } from '../domain/phoneSteps';
import type { Suggestion } from '../domain/tidy';

export interface Toast {
  id: number;
  text: string;
  undo: boolean;
}

interface State {
  ready: boolean;
  data: AppData;
  past: { label: string; data: AppData; key?: string; at: number }[];
  toast: Toast | null;
  /** Transient celebration for PBs during a workout. */
  pbFlash: { text: string; id: number } | null;
  /** What the coach decided after the last finished workout (for the finish screen). */
  coachResult: (CoachReview & { sessionId: string; goalsReached: string[] }) | null;
  /** goal just reached from a quick attempt (for a celebration) */
  goalFlash: { goalId: string; id: number } | null;
  /** the last save didn't go through; it keeps retrying */
  saveFailed: boolean;
  /** saved data couldn't be read at startup; nothing is saved until that's sorted out */
  loadFailed: boolean;

  hydrate(d: AppData): void;
  /** Show someone else's data; null when theirs can't be read. */
  become(d: AppData | null): void;
  /** Another open copy of Steady saved something newer. */
  adopt(d: AppData): void;
  commit(label: string, fn: (d: AppData) => AppData, opts?: { toast?: string | false; undoable?: boolean; coalesce?: string }): void;
  undo(): void;
  showToast(text: string, undo?: boolean): void;
  hideToast(): void;
  flashPB(text: string): void;

  // actions
  saveRoutine(r: Routine): void;
  /** Live edit (autosaved). Rapid edits with the same key merge into one undo step. */
  editRoutine(id: string, fn: (r: Routine) => Routine, label?: string, merge?: boolean): void;
  ensureRoutine(r: Routine): void;
  duplicateRoutine(id: string): string | null;
  addCustomExercise(e: ExerciseDef): void;
  setDraft(key: string, fields: Record<string, string> | null): void;
  editSet(exIndex: number, setIndex: number, patch: Partial<SetLog> | null): void;
  deleteRoutine(id: string): void;
  startWorkout(routineId: string): void;
  /** Put a workout on Today, just for today. Null goes back to the usual order. */
  pickWorkout(routineId: string | null): void;
  /** Start a rest-day stretch; it doesn't need to be a saved routine. */
  startRest(r: Routine): void;
  logSet(exIndex: number, set: SetLog): void;
  setCursor(i: number): void;
  finishWorkout(): Session | null;
  discardWorkout(): void;
  deleteSession(id: string): void;
  updateSession(s: Session): void;
  updateSettings(p: Partial<Settings>): void;
  replaceAll(d: AppData, label: string): void;

  // coach
  setupCoach(profile: Profile, weeklyGoal: number): void;
  updateCoach(patch: Partial<Profile>, weeklyGoal?: number): void;
  /** Apply a held plan update (overwrites hand edits) or keep your changes. */
  resolveCoachUpdate(apply: boolean): void;
  stepBack(path: PathId): void;
  dismissCoachPrompt(): void;
  endWarmup(): void;

  // daily
  setSteps(steps: number, key?: string): void;
  /** The phone's own count, from the helper app. */
  takePhoneSteps(s: PhoneSteps): void;
  // the helper and suggestions
  /** Everything one request changes, as a single undo step. `guard` keeps a restore point first. */
  runAsk(label: string, fn: (d: AppData) => AppData, guard: boolean): void;
  rememberAsk(text: string): void;
  hush(key: string): void;
  /** Hide something for now, without counting it as an answer to a suggestion. */
  hushQuietly(key: string): void;
  /** Say yes to a suggestion. */
  accept(s: Suggestion): void;
  completeMorning(): void;
  saveMorning(moves: MorningMove[]): void;
  setWorkoutDays(days: number[]): void;
  // goals
  addGoal(g: Omit<Goal, 'id' | 'createdAt'>): string;
  editGoal(id: string, patch: Partial<Goal>): void;
  deleteGoal(id: string): void;
  logAttempt(exerciseId: string, set: SetLog): Goal[];
  // fresh start
  startFresh(): void;
  dismissFreshStart(): void;
  // body (private)
  setBirthYear(y: number | undefined): void;
  logWeight(kg: number, at?: number): void;
  deleteWeight(at: number): void;
  /** Save a rest time for one exercise in its routine (and the running workout). */
  setExerciseRest(routineId: string, exerciseId: string, seconds: number | undefined): void;
  markExported(): void;
  snoozeBackup(): void;
  // ratings, swaps and suggestions
  /** Rate an exercise in the running workout (sessionId null) or a finished one. */
  setFeel(sessionId: string | null, exIndex: number, feel: Feel | undefined): void;
  setNote(sessionId: string, note: string): void;
  /** Swap an exercise in the running workout. Logged sets stay; the new exercise takes the sets that are left. */
  swapInWorkout(exIndex: number, to: ExerciseDef, opts?: { feel?: Feel; routineToo?: boolean }): void;
  /** Apply a suggestion to the routine, so it's there next time. */
  applyChange(routineId: string, exerciseId: string, change: Change): void;
  addToRoutine(routineId: string, e: ExerciseDef): void;
  // targets
  /** How you feel today: works out the targets of everything you haven't started yet. */
  setReadiness(r: Readiness): void;
  /** Go up in weight now instead of next time. */
  goUpToday(exIndex: number): void;
  /** Start a 7-day lighter week for one exercise, or end it. */
  setEasing(exerciseId: string, name: string, on: boolean): void;
  // food
  saveMeal(m: Omit<Meal, 'id'> & { id?: string }): void;
  deleteMeal(id: string): void;
  addWater(day: string, glasses: number): void;
  // weekly report
  openReport(key: string, focus: { week: string; text: string }): void;
}

/** What today's targets depend on. */
export const aimContext = (d: AppData, readiness?: Readiness, now = Date.now()): AimContext => ({
  sessions: d.sessions,
  levelKg: d.settings.levelKg,
  units: d.settings.units,
  gear: usableGear(d),
  easing: d.easing,
  readiness,
  now,
});

/** Work out the target of every exercise that has no sets yet. */
const withAims = (d: AppData, s: Session): Session => {
  const c = aimContext(d, s.readiness);
  return { ...s, exercises: s.exercises.map((e) => (e.sets.length ? e : { ...e, aim: aimFor(planOf(e), c), eased: isEased(e.exerciseId, c) || undefined })) };
};

const byLevel = (e: ExerciseDef) => e.equipment === 'machine' || e.equipment === 'cable';

/** A routine entry for an exercise, with the weight you last used on it. */
export function newEntry(e: ExerciseDef, sessions: Session[], like?: RoutineExercise): RoutineExercise {
  const sameKind = like && (like.kind ?? 'reps') === e.kind;
  return {
    id: like?.id ?? uid(),
    exerciseId: e.id,
    name: e.name,
    tips: e.tips,
    sets: like?.sets ?? (isStretch(e.id) ? 2 : 3),
    reps: sameKind ? like.reps : isStretch(e.id) ? 30 : e.kind === 'time' ? 20 : 8,
    repsMax: sameKind ? like.repsMax : undefined,
    weight: lastWeights(sessions)[e.id] ?? 0,
    kind: e.kind,
    load: byLevel(e) ? 'level' : 'kg',
    restSeconds: like?.restSeconds ?? (isStretch(e.id) ? 0 : undefined),
  };
}

/** Move a skill one level down and rebuild the coach's plan. */
function stepBackData(d: AppData, pid: PathId): AppData {
  if (!d.profile) return d;
  const cur = d.profile.paths[pid] ?? 0;
  const prev = previousLevelIndex(pathById(pid), cur, d.profile.gear);
  if (prev == null) return d;
  return regenerate(
    {
      ...d,
      profile: { ...d.profile, paths: { ...d.profile.paths, [pid]: prev } },
      levelLog: [...d.levelLog, { path: pid, from: cur, to: prev, at: Date.now() }],
    },
    true,
  );
}

/** Put a suggestion into a routine. */
export function changeRoutine(d: AppData, routineId: string, exerciseId: string, change: Change): AppData {
  const r = d.routines.find((x) => x.id === routineId);
  const cur = r?.exercises.find((e) => e.exerciseId === exerciseId);
  if (!r || !cur) return d;
  // Coach sessions: an easier version of a skill is the coach's own step back, so the plan stays in step with you.
  if (r.coach && cur.path && change.kind === 'swap' && d.profile) {
    const path = pathById(cur.path);
    const prev = previousLevelIndex(path, d.profile.paths[cur.path] ?? 0, d.profile.gear);
    if (prev !== null && path.levels[prev].exercises.includes(change.to.id)) return stepBackData(d, cur.path);
  }
  const exercises = r.exercises.map((e) => (e.id !== cur.id ? e : change.kind === 'swap' ? newEntry(change.to, d.sessions, e) : { ...e, ...change.patch }));
  // A suggested weight or rep change isn't a hand edit the coach should ask about.
  const coachStamp = change.kind === 'set' && r.coach && !editedByHand(r) ? stampOf(exercises) : r.coachStamp;
  return { ...d, routines: d.routines.map((x) => (x.id === routineId ? { ...x, exercises, coachStamp } : x)) };
}

/** Whole-app changes keep a restore point of how things were. */
const keepPoint = (label: string, d: AppData) => void addPoint(`Before: ${label.toLowerCase()}`, d);

/** Mark goals your history now reaches. */
export function markGoals(d: AppData, at: number): { data: AppData; reached: Goal[] } {
  const reached = newlyReached(d.goals, d.sessions, d.attempts);
  if (!reached.length) return { data: d, reached };
  const ids = new Set(reached.map((g) => g.id));
  return { data: { ...d, goals: d.goals.map((g) => (ids.has(g.id) ? { ...g, achievedAt: at } : g)) }, reached };
}

/** Last weight you used per exercise, so regenerated plans keep your numbers. */
export function lastWeights(sessions: Session[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sessions) for (const e of s.exercises) if (e.sets.length) out[e.exerciseId] = e.sets[e.sets.length - 1].weight;
  return out;
}

/** Rewrite the coach routines for the current profile. Holds the update if you edited one by hand, unless forced. */
export function regenerate(d: AppData, force: boolean): AppData {
  const p = d.profile;
  if (!p || !p.coach) return d;
  if (!force && d.routines.some(editedByHand)) return { ...d, coachUpdatePending: true };
  const plan = planSessions(p, d.settings.weeklyGoal, lastWeights(d.sessions));
  const fresh = planRoutines(plan, d.routines, uid);
  const others = d.routines.filter((r) => !r.coach);
  return { ...d, routines: [...fresh, ...others], coachUpdatePending: false };
}

// 2 sessions for up to 3 a week, 3 for more: the coach rebuilds the plan when that changes.
const sessionsFor = (g: number) => (g >= 4 ? 3 : 2);

export function withSettings(d: AppData, p: Partial<Settings>): AppData {
  const next = { ...d, settings: { ...d.settings, ...p } };
  return p.weeklyGoal && sessionsFor(p.weeklyGoal) !== sessionsFor(d.settings.weeklyGoal) ? regenerate(next, false) : next;
}

/** Your workout days; the weekly goal follows them. */
export function withDays(d: AppData, days: number[]): AppData {
  const workoutDays = [...new Set(days)].sort();
  return withSettings(d, { workoutDays, weeklyGoal: workoutDays.length || d.settings.weeklyGoal });
}

export function withWeight(d: AppData, kg: number, at = Date.now()): AppData {
  const key = dayKey(at);
  // one entry per day: logging again the same day replaces it
  const weights = [...d.body.weights.filter((w) => dayKey(w.at) !== key), { at, kg }].sort((a, b) => a.at - b.at);
  const latest = weights[weights.length - 1].kg;
  return { ...d, body: { ...d.body, weights }, profile: d.profile ? { ...d.profile, bodyweight: latest } : d.profile };
}

/** A fresh workout from a routine, nothing logged yet. */
const sessionFrom = (r: Routine): Session => ({
  id: uid(),
  routineId: r.id,
  routineName: r.name,
  startedAt: Date.now(),
  cursor: 0,
  exercises: r.exercises.map((e) => ({
    exerciseId: e.exerciseId,
    name: e.name,
    targetSets: e.sets,
    targetReps: e.reps,
    targetWeight: e.weight,
    kind: e.kind,
    path: e.path,
    why: e.why,
    targetRepsMax: e.repsMax,
    load: e.load,
    restSeconds: e.restSeconds,
    sets: [],
  })),
  warmup: r.coach ? true : undefined,
  rest: r.rest || undefined,
});

/** Swap an exercise in the running workout. Logged sets stay; the new exercise takes the sets that are left. */
export function swapActive(d: AppData, exIndex: number, to: ExerciseDef, opts: { feel?: Feel; routineToo?: boolean } = {}): AppData {
  const was = d.active?.exercises[exIndex];
  if (!d.active || !was) return d;
  const old = opts.feel ? { ...was, feel: opts.feel } : was;
  const like: RoutineExercise = { id: '', exerciseId: old.exerciseId, name: old.name, tips: [], sets: old.targetSets, reps: old.targetReps, repsMax: old.targetRepsMax, weight: old.targetWeight, kind: old.kind };
  const n = newEntry(to, d.sessions, like);
  const next: SessionExercise = {
    exerciseId: to.id,
    name: to.name,
    targetSets: Math.max(1, old.targetSets - old.sets.length),
    targetReps: n.reps,
    targetRepsMax: n.repsMax,
    targetWeight: n.weight,
    kind: n.kind,
    load: n.load,
    restSeconds: old.restSeconds,
    sets: [],
  };
  const list = [...d.active.exercises];
  if (old.sets.length || old.feel) list.splice(exIndex, 1, { ...old, targetSets: old.sets.length }, next);
  else list[exIndex] = next;
  const swapped: AppData = { ...d, active: withAims(d, { ...d.active, exercises: list, cursor: list.indexOf(next) }) };
  return opts.routineToo ? changeRoutine(swapped, d.active.routineId, old.exerciseId, { kind: 'swap', to }) : swapped;
}

/** Remember an answered suggestion, and that today's has been answered. */
const quieted = (d: AppData, key: string) => [...d.quiet.filter((k) => k !== key && !k.startsWith('answered:')), key, `answered:${dayKey(Date.now())}`].slice(-200);

let toastSeq = 0;

/** Your workouts, in rotation. Drafts without exercises and rest-day routines aren't part of it. */
export const readyRoutines = (rs: Routine[]) => rs.filter((r) => r.exercises.length > 0 && !r.rest);

/** Today's workout: the one you chose for today, or the next in line. */
export function nextRoutine(d: Pick<AppData, 'routines' | 'nextRoutineIndex' | 'picked'>, now = Date.now()): Routine | null {
  const ready = readyRoutines(d.routines);
  const chosen = d.picked?.day === dayKey(now) ? ready.find((r) => r.id === d.picked!.routineId) : undefined;
  return chosen ?? ready[d.nextRoutineIndex % Math.max(1, ready.length)] ?? null;
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const useStore = create<State>((setState, get) => ({
  ready: false,
  data: emptyData(),
  past: [],
  toast: null,
  pbFlash: null,
  coachResult: null,
  goalFlash: null,
  saveFailed: false,
  loadFailed: false,

  hydrate(d) {
    setState({ data: d, ready: true });
  },

  become(d) {
    // nothing of the last person stays behind: above all no undo, which would put their data here
    setState({ data: d ?? emptyData(), ready: !!d, loadFailed: !d, past: [], toast: null, pbFlash: null, coachResult: null, goalFlash: null, saveFailed: false });
  },

  adopt(d) {
    if (!get().ready) return;
    // undo would bring back how things were before the other copy's changes
    setState({ data: d, past: [], toast: null });
  },

  commit(label, fn, opts = {}) {
    const prev = get().data;
    const next = fn(prev);
    const undoable = opts.undoable !== false;
    const now = Date.now();
    setState((s) => {
      if (!undoable) return { data: next };
      const last = s.past[s.past.length - 1];
      // Merge rapid edits of the same thing (e.g. typing a name) into one undo step.
      if (opts.coalesce && last?.key === opts.coalesce && now - last.at < 4000) {
        return { data: next, past: [...s.past.slice(0, -1), { ...last, at: now }] };
      }
      return { data: next, past: [...s.past.slice(-29), { label, data: prev, key: opts.coalesce, at: now }] };
    });
    saveSoon(next);
    if (opts.toast !== false) get().showToast(opts.toast ?? label, undoable);
  },

  undo() {
    const past = get().past;
    const last = past[past.length - 1];
    if (!last) return;
    const now = get().data;
    // undoing something else doesn't un-count your steps
    const daily = { ...last.data.daily };
    for (const [k, v] of Object.entries(now.daily)) if (v.phoneAt && v.phoneAt > (last.data.phoneStepsAt ?? 0)) daily[k] = { ...daily[k], steps: v.steps, phoneAt: v.phoneAt };
    setState({ data: { ...last.data, daily, phoneStepsAt: now.phoneStepsAt, drafts: get().data.drafts, asked: get().data.asked, quiet: get().data.quiet }, past: past.slice(0, -1) });
    saveSoon(get().data);
    get().showToast(`Undone: ${last.label.toLowerCase()}`, false);
  },

  showToast(text, undo = false) {
    setState({ toast: { id: ++toastSeq, text, undo } });
  },
  hideToast() {
    setState({ toast: null });
  },
  flashPB(text) {
    setState({ pbFlash: { text, id: ++toastSeq } });
  },

  saveRoutine(r) {
    const exists = get().data.routines.some((x) => x.id === r.id);
    get().commit(exists ? 'Routine saved' : 'Routine created', (d) => ({
      ...d,
      routines: exists ? d.routines.map((x) => (x.id === r.id ? r : x)) : [...d.routines, r],
    }));
  },

  editRoutine(id, fn, label = 'Routine changed', merge = true) {
    get().commit(
      label,
      (d) => ({ ...d, routines: d.routines.map((r) => (r.id === id ? fn(r) : r)) }),
      { toast: false, coalesce: merge ? `routine:${id}:${label}` : undefined },
    );
  },

  ensureRoutine(r) {
    if (get().data.routines.some((x) => x.id === r.id)) return;
    get().commit('Routine created', (d) => ({ ...d, routines: [...d.routines, { ...r, createdAt: r.createdAt ?? Date.now() }] }), { toast: false, undoable: false });
  },

  duplicateRoutine(id) {
    const r = get().data.routines.find((x) => x.id === id);
    if (!r) return null;
    const copy: Routine = { ...r, id: uid(), name: `${r.name} (copy)`, createdAt: Date.now(), exercises: r.exercises.map((e) => ({ ...e, id: uid() })) };
    get().commit('Routine duplicated', (d) => ({ ...d, routines: [...d.routines, copy] }));
    return copy.id;
  },

  addCustomExercise(e) {
    get().commit(
      'Exercise saved',
      (d) => ({ ...d, customExercises: [...d.customExercises.filter((x) => x.id !== e.id), e] }),
      { toast: false },
    );
  },

  setDraft(key, fields) {
    get().commit(
      'Draft',
      (d) => {
        const drafts = { ...d.drafts };
        if (fields) drafts[key] = fields;
        else delete drafts[key];
        return { ...d, drafts };
      },
      { toast: false, undoable: false },
    );
  },

  editSet(exIndex, setIndex, patch) {
    get().commit(patch ? 'Set updated' : 'Set removed', (d) => {
      if (!d.active) return d;
      const exercises = d.active.exercises.map((e, i) =>
        i !== exIndex
          ? e
          : { ...e, sets: patch ? e.sets.map((s, k) => (k === setIndex ? { ...s, ...patch } : s)) : e.sets.filter((_, k) => k !== setIndex) },
      );
      return { ...d, active: { ...d.active, exercises } };
    });
  },

  deleteRoutine(id) {
    get().commit('Routine deleted', (d) => ({ ...d, routines: d.routines.filter((r) => r.id !== id) }));
  },

  pickWorkout(routineId) {
    get().commit('Workout chosen', (d) => ({ ...d, picked: routineId ? { day: dayKey(Date.now()), routineId } : undefined }), { toast: false, undoable: false });
  },

  startWorkout(routineId) {
    const r = get().data.routines.find((x) => x.id === routineId);
    if (!r) return;
    get().startRest(r);
  },

  startRest(r) {
    const session = sessionFrom(r);
    get().commit('Workout started', (d) => ({ ...d, active: withAims(d, session) }), { toast: false });
  },

  logSet(exIndex, set) {
    get().commit(`Set ${(get().data.active?.exercises[exIndex]?.sets.length ?? 0) + 1} logged`, (d) => {
      if (!d.active) return d;
      const exercises = d.active.exercises.map((e, i) => (i === exIndex ? { ...e, sets: [...e.sets, set] } : e));
      return { ...d, active: { ...d.active, exercises } };
    });
  },

  setCursor(i) {
    get().commit(
      'Moved exercise',
      (d) => (d.active ? { ...d, active: { ...d.active, cursor: i } } : d),
      { toast: false, undoable: false },
    );
  },

  finishWorkout() {
    const d = get().data;
    if (!d.active) return null;
    const now = Date.now();
    // Closed long after the last set (say, the next morning)? It belongs to when you trained.
    const started = d.active.startedAt;
    const lastSet = Math.max(0, ...d.active.exercises.flatMap((e) => e.sets.map((s) => s.at)).filter((t) => t > started && t <= now));
    const finishedAt = lastSet && now - lastSet > 3600_000 ? lastSet : now;
    if (d.active.rest) {
      const stretch: Session = { ...d.active, finishedAt };
      get().commit('Stretch finished', (x) => ({ ...x, active: null, restLog: [...x.restLog, stretch] }), { toast: false, undoable: false });
      setState({ past: [], toast: null, coachResult: null });
      return stretch;
    }
    const done: Session = { ...d.active, finishedAt, goal: d.settings.weeklyGoal, warmup: undefined };
    const ready = readyRoutines(d.routines);
    const idx = ready.findIndex((r) => r.id === done.routineId);
    const review = d.profile?.coach ? checkLevelUps(done, d.profile, d.sessions) : null;
    let goalsReached: string[] = [];
    get().commit(
      'Workout finished',
      (x) => {
        let next: AppData = {
          ...x,
          active: null,
          picked: undefined,
          sessions: [...x.sessions, done],
          nextRoutineIndex: idx >= 0 ? (idx + 1) % Math.max(1, ready.length) : x.nextRoutineIndex,
        };
        if (review && review.ups.length && next.profile) {
          const paths = { ...next.profile.paths };
          for (const u of review.ups) paths[u.path] = u.to;
          next = {
            ...next,
            profile: { ...next.profile, paths },
            levelLog: [...next.levelLog, ...review.ups.map((u) => ({ ...u, at: now }))],
          };
          next = regenerate(next, false);
        }
        const g = markGoals(next, now);
        goalsReached = g.reached.map((x) => x.id);
        return g.data;
      },
      { toast: false, undoable: false },
    );
    // A finished workout is a clean slate: older undo steps would resurrect the session.
    setState({ past: [], toast: null, coachResult: { ups: review?.ups ?? [], tooHard: review?.tooHard ?? [], sessionId: done.id, goalsReached } });
    return done;
  },

  discardWorkout() {
    get().commit('Workout discarded', (d) => ({ ...d, active: null }));
  },

  deleteSession(id) {
    get().commit('Workout deleted', (d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));
  },

  updateSession(s) {
    get().commit('Workout updated', (d) => ({ ...d, sessions: d.sessions.map((x) => (x.id === s.id ? s : x)) }));
  },

  updateSettings(p) {
    get().commit('Settings saved', (d) => withSettings(d, p), { toast: 'Saved' });
  },

  replaceAll(d, label) {
    keepPoint(label, get().data);
    get().commit(label, () => d);
  },

  setupCoach(profile, weeklyGoal) {
    get().commit(
      'Plan created',
      (d) => {
        const next = regenerate(
          { ...d, profile, settings: { ...d.settings, weeklyGoal }, coachPromptDismissed: true },
          true,
        );
        return { ...next, nextRoutineIndex: 0 };
      },
      { toast: false },
    );
  },

  updateCoach(patch, weeklyGoal) {
    get().commit('Plan updated', (d) => {
      if (!d.profile) return d;
      const wasCoach = d.profile.coach;
      const profile = { ...d.profile, ...patch };
      let next: AppData = { ...d, profile, settings: weeklyGoal ? { ...d.settings, weeklyGoal } : d.settings };
      if (wasCoach && !profile.coach) {
        // Coach off: keep the routines as your own.
        return { ...next, routines: next.routines.map((r) => ({ ...r, coach: undefined, coachStamp: undefined })), coachUpdatePending: false };
      }
      next = regenerate(next, true);
      return next;
    });
  },

  resolveCoachUpdate(apply) {
    get().commit(apply ? 'Plan updated' : 'Kept your changes', (d) =>
      apply
        ? regenerate(d, true)
        : // Keep your edits; the coach asks again at the next level-up.
          { ...d, coachUpdatePending: false },
    );
  },

  stepBack(pid) {
    get().commit('Switched to the easier version', (d) => stepBackData(d, pid));
  },

  dismissCoachPrompt() {
    get().commit('Dismissed', (d) => ({ ...d, coachPromptDismissed: true }), { toast: false, undoable: false });
  },

  setSteps(steps, key = dayKey(Date.now())) {
    get().commit(
      'Steps saved',
      (d) => ({ ...d, daily: { ...d.daily, [key]: { ...d.daily[key], steps: Math.max(0, Math.round(steps)), phoneAt: undefined } } }),
      { toast: false, coalesce: `steps:${key}` },
    );
  },

  takePhoneSteps(s) {
    if (withPhoneSteps(get().data, s) === get().data) return;
    get().commit('Steps from your phone', (d) => withPhoneSteps(d, s), { toast: false, undoable: false });
  },

  completeMorning() {
    const key = dayKey(Date.now());
    get().commit('Morning routine done', (d) => ({ ...d, daily: { ...d.daily, [key]: { ...d.daily[key], morningAt: Date.now() } } }), { toast: false });
  },

  saveMorning(moves) {
    get().commit('Morning routine changed', (d) => ({ ...d, morning: moves }), { toast: false, coalesce: 'morning' });
  },

  setWorkoutDays(days) {
    get().commit('Schedule saved', (d) => withDays(d, days), { toast: 'Saved' });
  },

  addGoal(g) {
    const goal: Goal = { ...g, id: uid(), createdAt: Date.now() };
    get().commit('Goal added', (d) => markGoals({ ...d, goals: [...d.goals, goal] }, Date.now()).data);
    return goal.id;
  },

  editGoal(id, patch) {
    get().commit('Goal changed', (d) => {
      const goals = d.goals.map((g) => (g.id === id ? { ...g, ...patch, achievedAt: undefined } : g));
      return markGoals({ ...d, goals }, Date.now()).data;
    });
  },

  deleteGoal(id) {
    get().commit('Goal deleted', (d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id) }));
  },

  logAttempt(exerciseId, set) {
    let reached: Goal[] = [];
    get().commit('Attempt logged', (d) => {
      const r = markGoals({ ...d, attempts: [...d.attempts, { exerciseId, set }] }, set.at);
      reached = r.reached;
      return r.data;
    });
    if (reached.length) setState({ goalFlash: { goalId: reached[0].id, id: ++toastSeq } });
    return reached;
  },

  startFresh() {
    keepPoint('Started fresh', get().data);
    get().commit('Started fresh', (d) => {
      const fresh = emptyData();
      const { theme, mode, units, restSeconds } = d.settings;
      return { ...fresh, settings: { ...fresh.settings, theme, mode, units, restSeconds }, body: d.body, meals: d.meals, foodMemory: d.foodMemory, freshStartOffered: true };
    });
  },

  dismissFreshStart() {
    get().commit('Dismissed', (d) => ({ ...d, freshStartOffered: true }), { toast: false, undoable: false });
  },

  endWarmup() {
    get().commit(
      'Warm-up done',
      (d) => (d.active ? { ...d, active: { ...d.active, warmup: false } } : d),
      { toast: false, undoable: false },
    );
  },

  setBirthYear(y) {
    get().commit('Age saved', (d) => ({ ...d, body: { ...d.body, birthYear: y } }), { toast: 'Saved', coalesce: 'birthYear' });
  },

  logWeight(kg, at = Date.now()) {
    if (!(kg > 0)) return;
    get().commit('Weight logged', (d) => withWeight(d, kg, at), { toast: 'Weight logged', coalesce: `weight:${dayKey(at)}` });
  },

  deleteWeight(at) {
    get().commit('Weight entry removed', (d) => {
      const weights = d.body.weights.filter((w) => w.at !== at);
      const latest = weights[weights.length - 1]?.kg;
      return { ...d, body: { ...d.body, weights }, profile: d.profile ? { ...d.profile, bodyweight: latest } : d.profile };
    });
  },

  setExerciseRest(routineId, exerciseId, seconds) {
    get().commit(
      'Rest time saved',
      (d) => ({
        ...d,
        routines: d.routines.map((r) =>
          r.id !== routineId ? r : { ...r, exercises: r.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, restSeconds: seconds } : e)) },
        ),
        active:
          d.active && d.active.routineId === routineId
            ? { ...d.active, exercises: d.active.exercises.map((e) => (e.exerciseId === exerciseId ? { ...e, restSeconds: seconds } : e)) }
            : d.active,
      }),
      { toast: 'Rest time saved' },
    );
  },

  markExported() {
    get().commit('Exported', (d) => ({ ...d, lastExportAt: Date.now() }), { toast: false, undoable: false });
  },

  snoozeBackup() {
    get().commit('Dismissed', (d) => ({ ...d, backupSnoozedAt: Date.now() }), { toast: false, undoable: false });
  },

  setFeel(sessionId, exIndex, feel) {
    const rate = (s: Session): Session => ({ ...s, exercises: s.exercises.map((e, i) => (i === exIndex ? { ...e, feel } : e)) });
    get().commit(
      'Rating saved',
      (d) =>
        sessionId === null
          ? { ...d, active: d.active ? rate(d.active) : null }
          : { ...d, sessions: d.sessions.map((s) => (s.id === sessionId ? rate(s) : s)) },
      { toast: false, coalesce: `feel:${sessionId}:${exIndex}` },
    );
  },

  setNote(sessionId, note) {
    get().commit(
      'Note saved',
      (d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === sessionId ? { ...s, note: note || undefined } : s)) }),
      { toast: false, coalesce: `note:${sessionId}` },
    );
  },

  swapInWorkout(exIndex, to, opts = {}) {
    get().commit(`Swapped to ${to.name.replace(/ \(seconds\)$/, '')}`, (d) => swapActive(d, exIndex, to, opts));
  },

  applyChange(routineId, exerciseId, change) {
    const r = get().data.routines.find((x) => x.id === routineId);
    if (!r?.exercises.some((e) => e.exerciseId === exerciseId)) return;
    get().commit(change.kind === 'swap' ? `${change.to.name.replace(/ \(seconds\)$/, '')} is in ${r.name}` : `${r.name} updated`, (d) => changeRoutine(d, routineId, exerciseId, change));
  },

  addToRoutine(routineId, e) {
    const r = get().data.routines.find((x) => x.id === routineId);
    if (!r) return;
    get().commit(`Added ${e.name.replace(/ \(seconds\)$/, '')} to ${r.name}`, (d) => ({
      ...d,
      routines: d.routines.map((x) => (x.id === routineId ? { ...x, exercises: [...x.exercises, newEntry(e, d.sessions)] } : x)),
    }));
  },

  setReadiness(readiness) {
    get().commit('Targets updated', (d) => (d.active ? { ...d, active: withAims(d, { ...d.active, readiness }) } : d), { toast: false, coalesce: 'readiness' });
  },

  goUpToday(exIndex) {
    const d = get().data;
    const e = d.active?.exercises[exIndex];
    if (!d.active || !e?.aim) return;
    const { levelKg, units } = d.settings;
    const weight = +(e.aim.weight + weightStep(e.load, levelKg, units)).toFixed(2);
    const routineId = d.active.routineId;
    get().commit('Moved up', (x) => {
      const up = changeRoutine(x, routineId, e.exerciseId, { kind: 'set', patch: { weight } });
      return { ...up, active: x.active && withAims(x, { ...x.active, exercises: x.active.exercises.map((y, i) => (i === exIndex ? { ...y, targetWeight: weight } : y)) }) };
    });
  },

  setEasing(exerciseId, name, on) {
    get().commit(on ? `Lighter week for ${name}` : `${name} is back to normal`, (d) => {
      const easing = { ...d.easing };
      if (on) easing[exerciseId] = Date.now() + 7 * 86_400_000;
      else delete easing[exerciseId];
      return { ...d, easing };
    });
  },

  saveMeal(m) {
    const meal: Meal = { ...m, id: m.id ?? uid() };
    get().commit(m.id ? 'Meal changed' : 'Meal saved', (d) => ({
      ...d,
      meals: m.id ? d.meals.map((x) => (x.id === m.id ? meal : x)) : [...d.meals, meal],
      foodMemory: learn(m.text, m.groups, d.foodMemory),
    }));
  },

  deleteMeal(id) {
    get().commit('Meal deleted', (d) => ({ ...d, meals: d.meals.filter((m) => m.id !== id) }));
  },

  addWater(day, glasses) {
    get().commit(glasses > 0 ? 'Glass of water added' : 'Glass removed', (d) => ({
      ...d,
      daily: { ...d.daily, [day]: { ...d.daily[day], water: Math.max(0, (d.daily[day]?.water ?? 0) + glasses) } },
    }));
  },

  runAsk(label, fn, guard) {
    if (guard) keepPoint(label, get().data);
    get().commit(label, fn, { toast: false });
  },

  rememberAsk(text) {
    const said = text.trim().replace(/\s+/g, ' ');
    if (!said) return;
    get().commit('Asked', (d) => ({ ...d, asked: [said, ...d.asked.filter((x) => x.toLowerCase() !== said.toLowerCase())].slice(0, 6) }), { toast: false, undoable: false });
  },

  hush(key) {
    get().commit('Hidden', (d) => ({ ...d, quiet: quieted(d, key) }), { toast: false, undoable: false });
  },

  hushQuietly(key) {
    get().commit('Hidden', (d) => ({ ...d, quiet: [...d.quiet.filter((k) => k !== key && !k.startsWith('rest-day:')), key] }), { toast: false, undoable: false });
  },

  accept(s) {
    const w = s.does;
    if (w.kind === 'remove') keepPoint(s.done, get().data);
    get().commit(s.done, (d) => {
      // answered: undo brings your data back, not the question
      const x = { ...d, quiet: quieted(d, s.key) };
      if (w.kind === 'move') return { ...x, moved: { ...x.moved, [w.from]: 'off', [w.to]: 'on' } };
      if (w.kind === 'days') return withDays(x, w.days);
      if (w.kind === 'remove') return { ...x, routines: x.routines.filter((r) => r.id !== w.routineId) };
      const patch = w.kind === 'rest' ? { restSeconds: w.seconds } : w.patch;
      return { ...x, routines: x.routines.map((r) => (r.id !== w.routineId ? r : { ...r, exercises: r.exercises.map((e) => (e.exerciseId === w.exerciseId ? { ...e, ...patch } : e)) })) };
    });
  },

  openReport(key, focus) {
    get().commit(
      'Report opened',
      (d) => ({ ...d, reportSeen: d.reportSeen && d.reportSeen > key ? d.reportSeen : key, focus: d.focus && d.focus.week >= focus.week ? d.focus : focus }),
      { toast: false, undoable: false },
    );
  },
}));

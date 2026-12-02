import { create } from 'zustand';
import type { AppData, ExerciseDef, Routine, Session, SetLog, Settings } from '../domain/types';
import { emptyData } from './migrations';
import { saveSoon } from './persist';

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

  hydrate(d: AppData): void;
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
  logSet(exIndex: number, set: SetLog): void;
  setCursor(i: number): void;
  finishWorkout(): Session | null;
  discardWorkout(): void;
  deleteSession(id: string): void;
  updateSession(s: Session): void;
  updateSettings(p: Partial<Settings>): void;
  replaceAll(d: AppData, label: string): void;
}

let toastSeq = 0;

/** Routines that can be started (drafts without exercises are skipped). */
export const readyRoutines = (rs: Routine[]) => rs.filter((r) => r.exercises.length > 0);
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const useStore = create<State>((setState, get) => ({
  ready: false,
  data: emptyData(),
  past: [],
  toast: null,
  pbFlash: null,

  hydrate(d) {
    setState({ data: d, ready: true });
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
    setState({ data: { ...last.data, drafts: get().data.drafts }, past: past.slice(0, -1) });
    saveSoon(last.data);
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
    get().commit('Routine created', (d) => ({ ...d, routines: [...d.routines, r] }), { toast: false, undoable: false });
  },

  duplicateRoutine(id) {
    const r = get().data.routines.find((x) => x.id === id);
    if (!r) return null;
    const copy: Routine = { ...r, id: uid(), name: `${r.name} (copy)`, exercises: r.exercises.map((e) => ({ ...e, id: uid() })) };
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

  startWorkout(routineId) {
    const r = get().data.routines.find((x) => x.id === routineId);
    if (!r) return;
    const session: Session = {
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
        sets: [],
      })),
    };
    get().commit('Workout started', (d) => ({ ...d, active: session }), { toast: false });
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
    const done: Session = { ...d.active, finishedAt: Date.now(), goal: d.settings.weeklyGoal };
    const ready = readyRoutines(d.routines);
    const idx = ready.findIndex((r) => r.id === done.routineId);
    get().commit(
      'Workout finished',
      (x) => ({
        ...x,
        active: null,
        sessions: [...x.sessions, done],
        nextRoutineIndex: idx >= 0 ? (idx + 1) % Math.max(1, ready.length) : x.nextRoutineIndex,
      }),
      { toast: false, undoable: false },
    );
    // A finished workout is a clean slate: older undo steps would resurrect the session.
    setState({ past: [], toast: null });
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
    const label = 'Settings saved';
    get().commit(label, (d) => ({ ...d, settings: { ...d.settings, ...p } }), { toast: 'Saved' });
  },

  replaceAll(d, label) {
    get().commit(label, () => d);
  },
}));

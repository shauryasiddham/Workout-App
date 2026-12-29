import { DEFAULT_SETTINGS, type AppData } from '../domain/types';

export const SCHEMA_VERSION = 9;

export function emptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    routines: [],
    sessions: [],
    active: null,
    settings: { ...DEFAULT_SETTINGS },
    nextRoutineIndex: 0,
    customExercises: [],
    drafts: {},
    profile: null,
    levelLog: [],
    coachUpdatePending: false,
    coachPromptDismissed: false,
    daily: {},
    morning: [],
    goals: [],
    attempts: [],
    // nothing to wipe on a new install
    freshStartOffered: true,
    body: { weights: [] },
    meals: [],
    foodMemory: {},
    easing: {},
    restLog: [],
    moved: {},
    asked: [],
    quiet: [],
  };
}

type Migration = (d: any) => any;

/** migrations[n] upgrades data from version n to n+1. Never drops user history. */
const migrations: Record<number, Migration> = {
  0: (d) => ({ ...emptyData(), ...d, settings: { ...DEFAULT_SETTINGS, ...(d?.settings ?? {}) }, schemaVersion: 1 }),
  1: (d) => ({ ...d, customExercises: d.customExercises ?? [], drafts: d.drafts ?? {}, schemaVersion: 2 }),
  2: (d) => ({ ...d, profile: d.profile ?? null, levelLog: d.levelLog ?? [], coachUpdatePending: false, coachPromptDismissed: false, schemaVersion: 3 }),
  3: (d) => ({ ...d, daily: d.daily ?? {}, morning: d.morning ?? [], goals: d.goals ?? [], attempts: d.attempts ?? [], freshStartOffered: false, schemaVersion: 4 }),
  4: (d) => {
    const bw = d.profile?.bodyweight;
    const weights = typeof bw === 'number' && bw > 0 ? [{ at: Date.now(), kg: bw }] : [];
    return { ...d, body: d.body ?? { weights }, schemaVersion: 5 };
  },
  // ratings, notes and look choices are all optional or have defaults
  5: (d) => ({ ...d, settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) }, schemaVersion: 6 }),
  // food, targets and lighter weeks: only additions
  6: (d) => ({ ...d, meals: d.meals ?? [], foodMemory: d.foodMemory ?? {}, easing: d.easing ?? {}, settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) }, schemaVersion: 7 }),
  // font and keeping the screen on: two new settings
  7: (d) => ({ ...d, settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) }, schemaVersion: 8 }),
  // rest days, one-off schedule changes, the helper and suggestions: only additions
  8: (d) => ({ ...d, restLog: d.restLog ?? [], moved: d.moved ?? {}, asked: d.asked ?? [], quiet: d.quiet ?? [], settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) }, schemaVersion: 9 }),
};

export function migrate(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') return emptyData();
  let d: any = raw;
  let v: number = typeof d.schemaVersion === 'number' ? d.schemaVersion : 0;
  while (v < SCHEMA_VERSION) {
    const m = migrations[v];
    if (!m) break;
    d = m(d);
    v = d.schemaVersion;
  }
  // Fill anything missing defensively.
  return {
    ...emptyData(),
    ...d,
    settings: { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) },
    body: { weights: [], ...(d.body ?? {}) },
  };
}

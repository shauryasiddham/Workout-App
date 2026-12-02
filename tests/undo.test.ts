import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {} }));
import { useStore } from '../src/store/store';

describe('undo', () => {
  it('logs a set and undoes it', () => {
    const st = useStore.getState();
    st.saveRoutine({ id: 'r1', name: 'A', exercises: [{ id: 'e', exerciseId: 'squat', name: 'Squat', tips: [], sets: 3, reps: 10, weight: 20 }] });
    useStore.getState().startWorkout('r1');
    useStore.getState().logSet(0, { reps: 10, weight: 20, goodForm: true, at: 1 });
    expect(useStore.getState().data.active!.exercises[0].sets).toHaveLength(1);
    expect(useStore.getState().toast?.undo).toBe(true);
    useStore.getState().undo();
    expect(useStore.getState().data.active!.exercises[0].sets).toHaveLength(0);
  });
  it('finishing records the goal and advances the rotation', () => {
    useStore.getState().saveRoutine({ id: 'r2', name: 'B', exercises: [{ id: 'e2', exerciseId: 'push-up', name: 'Push-up', tips: [], sets: 3, reps: 10, weight: 0 }] });
    const done = useStore.getState().finishWorkout()!;
    expect(done.goal).toBe(3);
    expect(useStore.getState().data.sessions).toHaveLength(1);
    expect(useStore.getState().data.nextRoutineIndex).toBe(1);
  });
});

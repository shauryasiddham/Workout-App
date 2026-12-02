import type { ExerciseDef } from './types';

/** Built-in exercises with short, plain-language form tips. */
export const LIBRARY: ExerciseDef[] = [
  { id: 'squat', name: 'Squat', tips: ['Feet shoulder-width, toes slightly out', 'Knees track over toes', 'Chest up, brace your core'] },
  { id: 'goblet-squat', name: 'Goblet Squat', tips: ['Hold the weight close to your chest', 'Sit down between your heels', 'Elbows inside the knees at the bottom'] },
  { id: 'deadlift', name: 'Deadlift', tips: ['Bar over mid-foot', 'Flat back, push the floor away', 'Lock out with your hips, not your lower back'] },
  { id: 'rdl', name: 'Romanian Deadlift', tips: ['Soft knees, hinge at the hips', 'Keep the weight close to your legs', 'Stop when you feel a hamstring stretch'] },
  { id: 'lunge', name: 'Lunge', tips: ['Long enough step so the front knee stays over the ankle', 'Back knee drops straight down', 'Stay tall'] },
  { id: 'split-squat', name: 'Split Squat', tips: ['Most weight on the front foot', 'Lower slowly', 'Keep hips square'] },
  { id: 'hip-thrust', name: 'Hip Thrust', tips: ['Upper back on the bench edge', 'Chin tucked, ribs down', 'Squeeze at the top for a second'] },
  { id: 'glute-bridge', name: 'Glute Bridge', bodyweight: true, tips: ['Heels close to your hips', 'Push through your heels', 'Pause at the top'] },
  { id: 'calf-raise', name: 'Calf Raise', tips: ['Full stretch at the bottom', 'Rise high onto the balls of your feet', 'Control the way down'] },
  { id: 'leg-press', name: 'Leg Press', tips: ['Lower back stays on the pad', 'Don’t lock your knees at the top', 'Controlled depth'] },
  { id: 'bench-press', name: 'Bench Press', tips: ['Shoulder blades squeezed together', 'Bar to lower chest', 'Feet planted, slight arch'] },
  { id: 'db-bench', name: 'Dumbbell Bench Press', tips: ['Elbows about 45° from your body', 'Lower until a light chest stretch', 'Press up and slightly in'] },
  { id: 'incline-db', name: 'Incline Dumbbell Press', tips: ['Bench at 30–45°', 'Wrists stacked over elbows', 'Smooth, even tempo'] },
  { id: 'push-up', name: 'Push-up', bodyweight: true, tips: ['Body in one straight line', 'Hands under shoulders', 'Chest to just above the floor'] },
  { id: 'ohp', name: 'Overhead Press', tips: ['Squeeze glutes and brace', 'Press in a straight line past your face', 'Head through at the top'] },
  { id: 'db-shoulder', name: 'Dumbbell Shoulder Press', tips: ['Start at ear height', 'Don’t arch your lower back', 'Press up without clanging'] },
  { id: 'lateral-raise', name: 'Lateral Raise', tips: ['Slight bend in the elbows', 'Lead with your elbows', 'Stop at shoulder height'] },
  { id: 'pull-up', name: 'Pull-up', bodyweight: true, tips: ['Start from a full hang', 'Pull elbows down to your ribs', 'Chin over the bar, then lower slowly'] },
  { id: 'lat-pulldown', name: 'Lat Pulldown', tips: ['Lean back slightly', 'Pull the bar to your upper chest', 'Control it back up'] },
  { id: 'barbell-row', name: 'Barbell Row', tips: ['Hinge to about 45°', 'Pull to your lower ribs', 'Keep your back flat'] },
  { id: 'db-row', name: 'Dumbbell Row', tips: ['Hand and knee on the bench', 'Pull toward your hip', 'Don’t twist your torso'] },
  { id: 'cable-row', name: 'Seated Cable Row', tips: ['Sit tall', 'Squeeze shoulder blades together', 'Let your arms fully extend'] },
  { id: 'face-pull', name: 'Face Pull', tips: ['Rope at face height', 'Pull toward your forehead, elbows high', 'Squeeze the back of your shoulders'] },
  { id: 'bicep-curl', name: 'Biceps Curl', tips: ['Elbows pinned to your sides', 'No swinging', 'Lower slowly'] },
  { id: 'hammer-curl', name: 'Hammer Curl', tips: ['Palms face each other', 'Elbows stay still', 'Full range of motion'] },
  { id: 'triceps-pushdown', name: 'Triceps Pushdown', tips: ['Elbows by your sides', 'Fully straighten your arms', 'Control the return'] },
  { id: 'dips', name: 'Dips', bodyweight: true, tips: ['Slight forward lean', 'Lower until elbows reach about 90°', 'Shoulders down, away from ears'] },
  { id: 'plank', name: 'Plank (seconds)', bodyweight: true, tips: ['Elbows under shoulders', 'Squeeze glutes, tuck ribs', 'Breathe steadily'] },
  { id: 'dead-bug', name: 'Dead Bug', bodyweight: true, tips: ['Lower back pressed into the floor', 'Move slowly, opposite arm and leg', 'Exhale as you reach'] },
  { id: 'kb-swing', name: 'Kettlebell Swing', tips: ['Hinge, don’t squat', 'Snap your hips forward', 'Arms just guide the bell'] },
];

export function findExercise(id: string): ExerciseDef | undefined {
  return LIBRARY.find((e) => e.id === id);
}

/** Friendly copy. No guilt, no shaming, no body talk. */
const FINISH = [
  'Nice work. That one counts.',
  'Done and dusted. Enjoy the rest of your day.',
  'Strong session. Future you says thanks.',
  'You showed up. That’s the whole trick.',
  'Good work today. Rest well.',
];

const GREETING_NOT_MET = [
  'Ready when you are.',
  'A little movement goes a long way.',
  'Your next workout is lined up.',
];

const GREETING_FRESH_WEEK = ['New week, fresh start.', 'Fresh week. Let’s ease in.'];

const GREETING_MET = [
  'Goal met — rest or bonus session, your call.',
  'Weekly goal done. Rest is training too.',
];

function pick(list: string[], seed: number): string {
  return list[Math.abs(seed) % list.length];
}

export function finishMessage(seed: number): string {
  return pick(FINISH, seed);
}

export function todayMessage(count: number, goal: number, seed: number): string {
  if (count >= goal) return pick(GREETING_MET, seed);
  if (count === 0) return pick(GREETING_FRESH_WEEK, seed);
  return pick(GREETING_NOT_MET, seed);
}

export function goalLine(count: number, goal: number): string {
  const left = goal - count;
  if (left <= 0) return 'Weekly goal reached';
  return `${left} more to reach your weekly goal`;
}

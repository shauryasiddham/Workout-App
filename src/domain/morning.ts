import type { MorningMove } from './types';

/** One-tap suggestions for a morning mobility routine. */
export const MORNING_SUGGESTIONS: Omit<MorningMove, 'id'>[] = [
  { name: 'Arm Swings', seconds: 45, tips: ['Swing forward and back, then across your chest', 'Loose shoulders, easy breathing'] },
  { name: 'Leg Swings', seconds: 60, tips: ['Hold a wall for balance', 'Front-to-back, then side-to-side; switch legs halfway'] },
  { name: 'Hip Circles', seconds: 45, tips: ['Hands on hips, big slow circles', 'Change direction halfway'] },
  { name: 'Wrist Turns', seconds: 30, tips: ['Interlace fingers and roll both wrists', 'Change direction halfway'] },
  { name: 'Ankle Turns', seconds: 30, tips: ['Lift one foot, draw slow circles', 'Switch feet halfway'] },
  { name: 'Neck Turns', seconds: 30, tips: ['Slow, gentle half-circles side to side', 'Never force the range'] },
  { name: 'Wall Clock Stretch', seconds: 60, tips: ['Hand on the wall, walk it round like clock hands', 'Turn your body away gently; switch arms halfway'] },
  { name: 'Cat–Cow', seconds: 45, tips: ['On hands and knees', 'Round your back, then arch it, with your breath'] },
  { name: 'Shoulder Rolls', seconds: 30, tips: ['Roll shoulders up, back and down', 'Then the other way'] },
  { name: 'Hip Flexor Stretch', seconds: 60, tips: ['Half-kneel, squeeze the back glute', 'Shift forward gently; switch sides halfway'] },
  { name: 'Deep Squat Hold', seconds: 45, tips: ['Heels down, chest up', 'Hold something if you need to'] },
  { name: 'Thoracic Rotations', seconds: 45, tips: ['On all fours, hand behind your head', 'Rotate elbow to the ceiling; switch sides halfway'] },
  { name: 'Toe Touches', seconds: 30, tips: ['Soft knees', 'Let your head hang and breathe'] },
];

export const morningMinutes = (moves: { seconds: number }[]) => Math.max(1, Math.round(moves.reduce((n, m) => n + m.seconds, 0) / 60));

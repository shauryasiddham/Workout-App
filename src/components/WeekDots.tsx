export function WeekDots({ count, goal }: { count: number; goal: number }) {
  const n = Math.max(goal, count);
  return (
    <div className="week-dots" role="img" aria-label={`${count} of ${goal} workouts this week`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={'week-dot' + (i < count ? ' on' : '')} />
      ))}
    </div>
  );
}

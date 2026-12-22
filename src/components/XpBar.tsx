import { useMemo } from 'react';
import { useStore } from '../store/store';
import { playerLevel, totalXp } from '../domain/xp';

/** "Lv 4 · 320 / 500 XP" with a thin progress bar. */
export function XpBar() {
  const sessions = useStore((s) => s.data.sessions);
  const levelLog = useStore((s) => s.data.levelLog);
  const weeklyGoal = useStore((s) => s.data.settings.weeklyGoal);
  const xp = useMemo(() => totalXp(sessions, levelLog, weeklyGoal), [sessions, levelLog, weeklyGoal]);
  const { level, into, need } = playerLevel(xp);
  return (
    <div className="xp" role="group" aria-label={`Level ${level}, ${into} of ${need} XP to the next level`}>
      <span className="xp-level num" aria-hidden="true">Lv {level}</span>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.round((into / need) * 100)}%` }} />
      </div>
      <span className="muted-small num" aria-hidden="true">
        {into}/{need} XP
      </span>
    </div>
  );
}

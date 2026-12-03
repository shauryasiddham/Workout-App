import { useStore } from '../store/store';
import { playerLevel, totalXp } from '../domain/xp';

/** "Lv 4 · 320 / 500 XP" with a thin progress bar. */
export function XpBar() {
  const { sessions, levelLog, settings } = useStore((s) => s.data);
  const xp = totalXp(sessions, levelLog, settings.weeklyGoal);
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

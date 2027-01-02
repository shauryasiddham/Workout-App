import { Bar } from './Bar';
import { Sheet } from './Sheet';
import { NumberInput } from './NumberInput';
import { usePeople } from '../store/people';
import { ME } from '../store/persist';
import { useStore } from '../store/store';
import { useNav } from '../nav';
import { buzz } from '../haptics';
import { dateText } from '../domain/dates';
import { dayKey } from '../domain/week';
import { refreshLink } from '../domain/phoneSteps';
import { Icon } from './Icon';

export const stepsHelp = () => new URL(`${import.meta.env.BASE_URL}settings/training#phone-steps`, location.origin).href;

/** Today's steps: from the phone if the helper app is set up, or typed in. */
export function StepsSheet({ onClose }: { onClose: () => void }) {
  const nav = useNav();
  // the helper counts this phone, so it's no use to anyone else
  const mine = usePeople((s) => s.current === ME);
  const { daily, settings, phoneStepsAt } = useStore((s) => s.data);
  const setSteps = useStore((s) => s.setSteps);
  const key = dayKey(Date.now());
  const v = daily[key]?.steps ?? 0;
  const phoneAt = daily[key]?.phoneAt;
  const save = (n: number) => {
    setSteps(n, key);
    if (n >= settings.stepGoal && v < settings.stepGoal) buzz([20, 60, 20]);
  };
  return (
    <Sheet title="Today’s steps" onClose={onClose}>
      <p className="muted-small" style={{ margin: 0 }}>
        {phoneAt
          ? `From your phone at ${dateText(phoneAt, { hour: 'numeric', minute: '2-digit' })}. You can still type over it.`
          : phoneStepsAt
            ? 'No steps from your phone yet today. Refresh, or type the number.'
            : 'Type the number from your step counter. Saved as you type.'}
      </p>
      <div className="stepper-value" style={{ justifyContent: 'center' }}>
        <NumberInput className="big-input num" value={v} onChange={save} aria-label="Steps today" style={{ width: '6.2ch' }} onEnter={onClose} />
        <span className="big-unit">steps</span>
      </div>
      <Bar id="steps-sheet" value={v / settings.stepGoal} />
      <p className="muted-small num" style={{ margin: 0, textAlign: 'center' }}>
        {v >= settings.stepGoal ? 'Daily goal reached' : `${(settings.stepGoal - v).toLocaleString()} to go · goal ${settings.stepGoal.toLocaleString()}`}
      </p>
      {!mine ? null : phoneStepsAt ? (
        <a className="btn outline" href={refreshLink(stepsHelp())}>
          <Icon name="phone" size={18} /> Refresh from phone
        </a>
      ) : (
        <button
          className="btn outline"
          onClick={() => {
            onClose();
            nav('/settings/training#phone-steps');
          }}
        >
          <Icon name="phone" size={18} /> Fill this in automatically
        </button>
      )}
      <div className="chips" role="group" aria-label="Quick add" style={{ justifyContent: 'center' }}>
        {[1000, 2500].map((n) => (
          <button key={n} className="chip-btn num" onClick={() => save(v + n)}>
            +{n.toLocaleString()}
          </button>
        ))}
        <button className="chip-btn" onClick={() => save(Math.max(v, settings.stepGoal))}>
          Hit {settings.stepGoal.toLocaleString()}
        </button>
      </div>
      <button className="btn primary big" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

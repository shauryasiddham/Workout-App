import { dateText } from '../domain/dates';
import { refreshLink } from '../domain/phoneSteps';
import { nameOf, usePeople } from '../store/people';
import { ME } from '../store/persist';
import { useStore } from '../store/store';
import { Icon } from './Icon';
import { stepsHelp } from './StepsSheet';

/** Settings: get the helper app that reads the phone's step count. */
export function PhoneSteps() {
  const at = useStore((s) => s.data.phoneStepsAt);
  const file = `${import.meta.env.BASE_URL}steady-steps.apk`;
  const people = usePeople();
  if (people.current !== ME)
    return (
      <section className="card tight" id="phone-steps" aria-labelledby="phone-steps-h">
        <h3 id="phone-steps-h">Steps from your phone</h3>
        <p className="muted-small" style={{ margin: 0 }}>
          Steady Steps counts this phone, so those steps always go to {nameOf(people.list.find((p) => p.id === ME))}. Everyone else can type theirs in by tapping Steps on Today.
        </p>
      </section>
    );
  return (
    <section className="card tight" id="phone-steps" aria-labelledby="phone-steps-h">
      <h3 id="phone-steps-h">Steps from your phone</h3>
      {at ? (
        <>
          <p className="muted-small" style={{ margin: 0 }}>
            Last read {dateText(at, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}. Open Steady with the Steady Steps icon and it’s up to date each time.
          </p>
          <a className="btn outline" href={refreshLink(stepsHelp())}>
            <Icon name="phone" size={18} /> Refresh now
          </a>
        </>
      ) : (
        <p className="muted-small" style={{ margin: 0 }}>
          Web apps can’t read your step count, so this takes a small helper app. It’s for Android 14 or newer, reads steps and nothing else, and has no internet access.
        </p>
      )}
      <details className="tips-box" open={!at}>
        <summary>
          <Icon name="chevron" size={16} stroke={2.4} /> {at ? 'Install it again, or fix the number' : 'How to set it up'}
        </summary>
        <ol className="steps-how">
          <li>Download the helper and open the file. Android warns about apps from outside the Play Store, and asks you to allow it once.</li>
          <li>Open <strong>Steady Steps</strong> and allow it to read steps.</li>
          <li>If it finds more than one source, pick the one that matches your step widget.</li>
          <li>From now on, open Steady with that icon. It’s the same Steady with the same data. You can take the old icon off your home screen, but don’t uninstall it.</li>
        </ol>
        <p className="muted-small" style={{ margin: 0 }}>
          No steps showing? In your health app (such as OHealth or Google Fit), look for data sharing and turn on Health Connect. To change the source later, hold the Steady Steps icon and tap Settings.
        </p>
        <a className="btn outline" href={file} download="steady-steps.apk">
          <Icon name="down" size={18} /> Download the helper
        </a>
      </details>
    </section>
  );
}

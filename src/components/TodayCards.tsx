import { useState } from 'react';
import { dateText } from '../domain/dates';
import { MUSCLE_NAMES } from '../domain/muscles';
import { listOf } from '../domain/habits';
import { restKey, routineMinutes, type RestOffer } from '../domain/restDay';
import type { Suggestion } from '../domain/tidy';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import { Icon } from './Icon';

/** One small offer. Yes does it (with undo); no hides it for good. */
export function SuggestionCard({ s }: { s: Suggestion }) {
  const accept = useStore((x) => x.accept);
  const hush = useStore((x) => x.hush);
  return (
    <section className="card tight suggest" aria-label="Suggestion">
      <h3>{s.title}</h3>
      <p className="dim" style={{ margin: 0 }}>{s.text}</p>
      <div className="row wrap">
        <button className="btn small outline" onClick={() => accept(s)}>
          {s.yes}
        </button>
        <button className="btn small ghost" onClick={() => hush(s.key)}>
          {s.no ?? 'No thanks'}
        </button>
      </div>
    </section>
  );
}

/** A workout that's been open for hours: finish it at the time it really ended, go on, or drop it. */
export function ForgotCard({ last, sets, rest }: { last: number; sets: number; rest: boolean }) {
  const nav = useNav();
  const finish = useStore((s) => s.finishWorkout);
  const discard = useStore((s) => s.discardWorkout);
  const toast = useStore((s) => s.showToast);
  const today = new Date(last).toDateString() === new Date().toDateString();
  const when = `${today ? '' : `${dateText(last, { weekday: 'long' })} `}${dateText(last, { hour: 'numeric', minute: '2-digit' })}`;
  const what = rest ? 'stretch' : 'workout';
  return (
    <section className="card tight suggest" aria-label={`Unfinished ${what}`}>
      <h3>Still going?</h3>
      <p className="dim" style={{ margin: 0 }}>
        {sets ? `Your last set was at ${when}. I can finish the ${what} with that as the end time.` : `You opened this ${what} at ${when} and didn’t log anything.`}
      </p>
      <div className="row wrap">
        {sets > 0 && (
          <button
            className="btn small outline"
            onClick={() => {
              const s = finish();
              if (s && !s.rest) nav(`/progress/workout/${s.id}`);
              else toast('Stretch finished');
            }}
          >
            Finish at {dateText(last, { hour: 'numeric', minute: '2-digit' })}
          </button>
        )}
        <button className="btn small outline" onClick={() => nav('/workout')}>
          Continue
        </button>
        <button className="btn small ghost" onClick={discard}>
          Discard
        </button>
      </div>
    </section>
  );
}

/** Rest days: a short, easy stretch that's ready to go. */
export function RestOfferView({ offer, now }: { offer: RestOffer; now: number }) {
  const nav = useNav();
  const start = useStore((s) => s.startRest);
  const hush = useStore((s) => s.hushQuietly);
  const [look, setLook] = useState(false);
  const { routine, own, after } = offer;
  const mins = routineMinutes(routine.exercises);
  const names = after.slice(0, 3).map((m) => MUSCLE_NAMES[m].toLowerCase());
  return (
    <div className="rest-offer">
      <button className="rest-look" aria-expanded={look} onClick={() => setLook((v) => !v)}>
        <span className="mark"><Icon name="moon" size={20} /></span>
        <span style={{ flex: 1 }}>
          <strong>{routine.name}</strong>
          <br />
          <span className="muted-small">
            {routine.exercises.length} {routine.exercises.length === 1 ? 'move' : 'moves'} · about {mins} min
            {!own && names.length > 0 ? ` · for your ${listOf(names)}` : ''}
          </span>
        </span>
        <Icon name={look ? 'up' : 'down'} size={18} />
      </button>
      {look && (
        <ul className="plan-list reveal">
          {routine.exercises.map((e) => (
            <li key={e.id} className="row between">
              <span>{e.name.replace(/ \(seconds\)$/, '')}</span>
              <span className="muted-small num">
                {e.sets} × {e.reps}
                {e.kind === 'time' ? ' s' : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button
          className="btn outline"
          style={{ flex: 1 }}
          onClick={() => {
            start(routine);
            nav('/workout');
          }}
        >
          Start stretch
        </button>
        <button className="btn ghost" onClick={() => hush(restKey(now))}>
          Not today
        </button>
      </div>
    </div>
  );
}

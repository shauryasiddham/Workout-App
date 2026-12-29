import { dateText } from '../domain/dates';
import type { StripDay } from '../domain/daily';

/** Mon–Sun with workout days marked; filled when done. */
export function WeekStrip({ days }: { days: StripDay[] }) {
  return (
    <ol className="week-strip" aria-label="This week">
      {days.map((d) => {
        const parts = [
          dateText(d.t, { weekday: 'long' }),
          d.today ? 'today' : '',
          d.scheduled ? 'workout day' : '',
          d.workedOut ? 'worked out' : '',
          d.stretched ? 'stretched' : '',
          d.morning ? 'morning routine done' : '',
          d.steps ? 'step goal hit' : '',
        ].filter(Boolean);
        return (
          <li key={d.key} className={'wd' + (d.today ? ' today' : '') + (d.future ? ' future' : '')} aria-label={parts.join(', ')}>
            <span className="wd-label" aria-hidden="true">{d.label}</span>
            <span className={'wd-dot' + (d.workedOut ? ' done' : d.stretched ? ' eased' : d.scheduled ? ' planned' : '')} aria-hidden="true">
              {d.date}
            </span>
            <span className="wd-pips" aria-hidden="true">
              <i className={d.morning ? 'on' : ''} />
              <i className={d.steps ? 'on' : ''} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

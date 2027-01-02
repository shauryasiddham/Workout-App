import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { alreadyDone, homeOf, markDone, useClaude } from '../claude';
import { applyActions } from '../domain/claude/actions';
import { here, nameOf, shared, switchTo, usePeople } from '../store/people';
import { useStore } from '../store/store';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** What the Claude coach wants to change, for you to say yes to. */
export function CoachChanges() {
  const { changes, note } = useClaude();
  const data = useStore((s) => s.data);
  const [anyway, setAnyway] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stuck, setStuck] = useState(false);
  const nav = useNavigate();
  const people = usePeople();
  const close = () => useClaude.setState({ changes: null, note: null });
  useEffect(() => {
    setAnyway(false);
    setCopied(false);
    setStuck(false);
  }, [changes]);
  const out = useMemo(() => (changes ? applyActions(data, changes.actions) : null), [changes, data]);

  if (note)
    return (
      <Sheet title="Claude coach" onClose={close}>
        <p style={{ margin: 0 }}>{note}</p>
        <button className="btn primary big" onClick={close}>
          OK
        </button>
      </Sheet>
    );
  if (!changes || !out) return null;

  // for someone else on this phone: go there first, then look at the changes
  const theirs = here(people.list).find((p) => p.id !== people.current && homeOf(p.id) === changes.home);
  if (theirs)
    return (
      <Sheet title={`These are for ${nameOf(theirs)}`} onClose={close}>
        <p style={{ margin: 0 }}>
          {nameOf(people.list.find((p) => p.id === people.current))} is open now, so nothing has changed.
        </p>
        {stuck && (
          <p role="alert" style={{ margin: 0 }}>
            That didn’t work just now. Nothing was changed, so you can try again.
          </p>
        )}
        <button className="btn primary big" onClick={async () => setStuck((await switchTo(theirs.id, () => nav('/'))) !== 'open')}>
          Switch to {nameOf(theirs)} and look
        </button>
        <button className="btn outline" onClick={close}>
          Not now
        </button>
      </Sheet>
    );

  const done = alreadyDone(changes.id);
  // a browser can hold a second Steady that isn't the one you use
  const elsewhere = !!changes.home && changes.home !== homeOf() && !anyway;
  const apply = () => {
    const good = out.lines.filter((l) => !l.no);
    useStore.getState().runAsk(good.length === 1 ? good[0].text.replace(/[:.].*$/, '') : `${good.length} changes from Claude`, () => out.data, out.guard);
    markDone(changes.id);
    close();
    useStore.getState().showToast(good.length === 1 ? 'Change made' : `${good.length} changes made`, true);
  };

  return (
    <Sheet title={elsewhere ? 'A different Steady' : shared(people) ? `Changes for ${nameOf(people.list.find((p) => p.id === people.current))}` : 'Changes from Claude'} onClose={close}>
      {elsewhere ? (
        <>
          <p style={{ margin: 0 }}>These changes are for another copy of Steady than the one that just opened, so nothing has changed.</p>
          <ol className="steps-how">
            <li>Tap <strong>Copy the changes</strong>.</li>
            <li>Open Steady the way you usually do.</li>
            <li>Tap <strong>Ask</strong>, then <strong>Ask Claude</strong>, and paste them under “Changes from Claude”.</li>
          </ol>
          <button
            className="btn primary big"
            onClick={async () => {
              const { packChanges } = await import('../domain/claude/pack');
              await navigator.clipboard.writeText(`#claude=${await packChanges(changes)}`).then(() => setCopied(true), () => setCopied(false));
            }}
          >
            {copied ? 'Copied' : 'Copy the changes'}
          </button>
          {(data.routines.length > 0 || data.sessions.length > 0) && (
            <button className="btn ghost" onClick={() => setAnyway(true)}>
              This is the right one
            </button>
          )}
        </>
      ) : (
        <>
          {done && <p style={{ margin: 0 }}>You’ve already made these changes. Apply them again only if you want them twice.</p>}
          <ul className="coach-lines">
            {out.lines.map((l, i) => (
              <li key={i} className={l.no ? 'dim' : ''}>
                <Icon name={l.no ? 'close' : 'check'} size={18} stroke={2.4} />
                <span>
                  {l.text}
                  {l.no && <small>Skipped. {l.no}</small>}
                </span>
              </li>
            ))}
          </ul>
          {data.active && <p className="muted-small" style={{ margin: 0 }}>The workout you’re in the middle of stays as it is.</p>}
          <button className="btn primary big" disabled={!out.ok} onClick={apply}>
            {out.ok ? 'Apply' : 'Nothing to apply'}
          </button>
          <button className="btn ghost" onClick={close}>
            Cancel
          </button>
        </>
      )}
    </Sheet>
  );
}

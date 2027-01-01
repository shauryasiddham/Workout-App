import { useEffect, useMemo, useRef, useState } from 'react';
import { examples, understand, type Done, type Reply } from '../domain/helper/understand';
import { useNav } from '../nav';
import { useStore } from '../store/store';
import { AskClaude } from './AskClaude';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** The routine "it" means, kept while the app is open. */
let last: string | undefined;

type View =
  | { kind: 'home' }
  | { kind: 'confirm'; text: string; r: Done; choices: Record<string, string> }
  | { kind: 'pick'; text: string; r: Extract<Reply, { kind: 'pick' }>; choices: Record<string, string> }
  | { kind: 'done'; lines: string[]; go?: Done['go']; undo: boolean }
  | { kind: 'note'; text: string; open?: string }
  | { kind: 'lost'; tries: string[]; said: string }
  | { kind: 'claude'; question?: string };

export function AskSheet({ onClose }: { onClose: () => void }) {
  const nav = useNav();
  const asked = useStore((s) => s.data.asked);
  const [text, setText] = useState('');
  const [view, setView] = useState<View>({ kind: 'home' });
  const answer = useRef<HTMLDivElement>(null);
  const mark = useRef<unknown>(null);
  const tries = useMemo(() => examples(useStore.getState().data), []);
  const store = useStore.getState;

  // the answer is what matters now: bring it into view and let screen readers find it
  useEffect(() => {
    if (view.kind === 'home') return;
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    answer.current?.focus({ preventScroll: true });
    answer.current?.scrollIntoView({ block: 'nearest' });
  }, [view]);

  const leave = (to: string) => {
    onClose();
    nav(to);
  };

  const apply = (r: Done, said: string) => {
    last = r.last ?? last;
    if (r.undo) {
      const label = store().past[store().past.length - 1]?.label;
      if (!label) return setView({ kind: 'note', text: 'There’s nothing to undo.' });
      store().undo();
      store().hideToast();
      setText('');
      return setView({ kind: 'done', lines: [`Undone: ${label.charAt(0).toLowerCase()}${label.slice(1)}.`], undo: false });
    }
    if (r.changed) {
      store().runAsk((r.lines[0] ?? 'Your request').replace(/\.$/, ''), () => r.data, r.guard);
      mark.current = store().past[store().past.length - 1];
    }
    // only what worked, and never a delete, is worth offering again
    if (!r.guard) store().rememberAsk(said);
    if (r.start) {
      store().startRest(r.start);
      return leave('/workout');
    }
    if (!r.changed && !r.lines.length && r.go) return leave(r.go.to);
    setText('');
    setView({ kind: 'done', lines: r.lines, go: r.go, undo: r.changed });
  };

  const run = (said: string, choices: Record<string, string> = {}, sure = false) => {
    if (!said.trim()) return;
    const r = understand(said, store().data, { last, choices });
    if (r.kind === 'pick') return setView({ kind: 'pick', text: said, r, choices });
    if (r.kind === 'cannot') return setView({ kind: 'note', text: r.message, open: r.open });
    if (r.kind === 'lost') return setView({ kind: 'lost', tries: r.tries, said: said.trim() });
    if (!sure && (r.confirm || r.missed.length)) return setView({ kind: 'confirm', text: said, r, choices });
    apply(r, said);
  };

  const ask = (t: string) => {
    setText(t);
    run(t);
  };
  const chips = (l: string[], label: string) => (
    <div className="stack" style={{ gap: 8 }}>
      <span className="label">{label}</span>
      <div className="ask-list">
        {l.map((t) => (
          <button key={t} className="ask-chip" onClick={() => ask(t)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Sheet title="Ask Steady" onClose={onClose}>
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
        }}
      >
        <input
          className="input"
          aria-label="What should I do?"
          placeholder="Tell me what you want"
          value={text}
          onChange={(e) => setText(e.target.value)}
          enterKeyHint="go"
          autoComplete="off"
          maxLength={300}
        />
        <button className="btn primary" type="submit" disabled={!text.trim()}>
          Go
        </button>
      </form>

      <div ref={answer} tabIndex={-1} className="ask-answer" aria-live="polite">
        {view.kind === 'done' && (
          <div className="card tight ask-done reveal" key={view.lines.join()}>
            <ul>
              {view.lines.map((l, i) => (
                <li key={i} className={i ? 'dim' : ''}>
                  {i === 0 && <Icon name="check" size={18} stroke={2.6} />}
                  <span>{l}</span>
                </li>
              ))}
            </ul>
            {(view.go || view.undo) && (
              <div className="row wrap">
                {view.go && (
                  <button className="btn small outline" onClick={() => leave(view.go!.to)}>
                    {view.go.label}
                  </button>
                )}
                {view.undo && (
                  <button
                    className="btn small ghost"
                    onClick={() => {
                      const { past, undo, hideToast } = store();
                      if (past[past.length - 1] !== mark.current) return setView({ kind: 'note', text: 'Something else changed since then, so I left it alone.' });
                      undo();
                      hideToast();
                      setView({ kind: 'done', lines: ['Undone. Everything is as it was.'], undo: false });
                    }}
                  >
                    Undo
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {view.kind === 'confirm' && (
          <div className="card tight reveal">
            {view.r.missed.length > 0 && (
              <>
                <p style={{ margin: 0 }}>
                  I didn’t understand <strong>“{view.r.missed.join(' ')}”</strong>. Nothing has changed yet.
                </p>
                <p className="dim" style={{ margin: 0 }}>
                  {view.r.lines.length ? `I’d do this: ${view.r.lines[0]}` : view.r.start ? `I’d start ${view.r.start.name}.` : view.r.go ? `I’d open ${view.r.go.label.replace(/^Open /, '')}.` : 'I can do the rest.'}
                </p>
              </>
            )}
            {view.r.confirm && <p style={{ margin: 0 }}>{view.r.confirm}</p>}
            <div className="row wrap">
              <button className={'btn small ' + (view.r.guard ? 'danger outline' : 'primary')} onClick={() => run(view.text, view.choices, true)}>
                {view.r.guard ? 'Yes, do it' : view.r.missed.length ? 'Do that' : 'Yes'}
              </button>
              <button className="btn small ghost" onClick={() => setView({ kind: 'home' })}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {view.kind === 'pick' && (
          <div className="card tight reveal" key={view.r.key}>
            <strong>{view.r.question}</strong>
            <div className="ask-list">
              {view.r.options.map((o) => (
                <button key={o.value} className="ask-chip" onClick={() => run(view.text, { ...view.choices, [view.r.key]: o.value })}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {view.kind === 'note' && (
          <div className="card tight reveal" key={view.text}>
            <p style={{ margin: 0 }}>{view.text}</p>
            {view.open && (
              <button className="btn small outline" onClick={() => leave(view.open!)}>
                {({ '/workout': 'Go to the workout', '/settings': 'Open Settings', '/food': 'Open Food' } as Record<string, string>)[view.open] ?? 'Open it'}
              </button>
            )}
          </div>
        )}
        {view.kind === 'lost' && (
          <div className="card tight reveal">
            <p style={{ margin: 0 }}>I didn’t get that, so nothing changed. The closest things I can do:</p>
            {chips(view.tries, 'Try')}
            <button className="btn outline" onClick={() => setView({ kind: 'claude', question: view.said })}>
              <Icon name="sparkle" size={18} /> Ask Claude this
            </button>
          </div>
        )}
        {view.kind === 'claude' && <AskClaude question={view.question} />}
      </div>

      {view.kind === 'home' && (
        <button className="ask-claude" onClick={() => setView({ kind: 'claude', question: text.trim() || undefined })}>
          <Icon name="sparkle" size={20} />
          <span>
            <strong>Ask Claude</strong>
            <small>For real questions about your training</small>
          </span>
          <Icon name="chevron" size={18} />
        </button>
      )}
      {view.kind !== 'lost' && view.kind !== 'pick' && view.kind !== 'confirm' && view.kind !== 'claude' && (
        <>
          {asked.length > 0 && chips(asked.slice(0, 4), 'Again')}
          {chips(tries.map((t) => t.text).filter((t) => !asked.slice(0, 4).includes(t)).slice(0, view.kind === 'home' ? 8 : 3), 'For example')}
        </>
      )}
      <p className="muted-small" style={{ margin: 0 }}>
        {view.kind === 'claude'
          ? 'Claude needs internet and counts toward your Claude plan’s limits.'
          : 'Ask Steady isn’t AI. It knows a fixed list of requests, works offline, and nothing you type here leaves your phone.'}
      </p>
    </Sheet>
  );
}

import { useEffect, useRef, useState } from 'react';
import { connect, copyForClaude, takeChanges, useClaude } from '../claude';
import { currentPerson, nameOf, shared, usePeople } from '../store/people';
import { Icon } from './Icon';

/** Paste the address of your coach page, once. */
export function ConnectClaude() {
  const [link, setLink] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <form
      className="stack"
      style={{ gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        setBad(!connect(link));
      }}
    >
      <p className="muted-small" style={{ margin: 0 }}>
        Your coach is a private page in Claude. Open it and tap Connect to Steady, or paste its link here.
      </p>
      <div className="ask-form">
        <input className="input" aria-label="Link to your coach page" placeholder="https://claude.ai/…" inputMode="url" autoComplete="off" value={link} onChange={(e) => setLink(e.target.value)} />
        <button className="btn primary" type="submit" disabled={!link.trim()}>
          Connect
        </button>
      </div>
      {bad && (
        <p role="alert" style={{ margin: 0 }}>
          That isn’t a link to a page in Claude.
        </p>
      )}
    </form>
  );
}

/** Hand a copy of Steady, and maybe your question, to the coach page in Claude. */
export function AskClaude({ question }: { question?: string }) {
  const page = useClaude((s) => s.page);
  const people = usePeople();
  const name = shared(people) ? nameOf(currentPerson(people)) : '';
  const code = useRef<Promise<string> | null>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);

  // ready before you tap, so the copy and the opening both count as your tap
  useEffect(() => {
    if (page) code.current = copyForClaude(question).catch(() => '');
  }, [page, question]);

  if (!page) return <ConnectClaude />;

  const copy = async () => {
    const c = (await code.current) || '';
    const ok = !!c && (await navigator.clipboard.writeText(c).then(() => true, () => false));
    setState(ok ? 'copied' : 'failed');
  };

  return (
    <div className="stack" style={{ gap: 12 }}>
      {question && <p style={{ margin: 0 }}>Your question goes along: “{question}”</p>}
      {state !== 'copied' ? (
        <>
          <button className="btn primary" onClick={copy}>
            <Icon name="list" size={18} /> {name ? `Copy ${name}’s Steady data` : 'Copy my Steady data'}
          </button>
          {state === 'failed' && (
            <p role="alert" style={{ margin: 0 }}>
              Your phone didn’t allow copying. Save a backup file in Settings, Your data instead{name ? ` (Back up only ${name})` : ''}. The coach page can open that too.
            </p>
          )}
          <p className="muted-small" style={{ margin: 0 }}>
            The copy has everything {name ? `${name} has` : ''} in Steady, including food and body details. It goes to Claude only if you paste it there.
          </p>
        </>
      ) : (
        <div className="card tight reveal" role="status">
          <strong>Copied. Now give it to Claude:</strong>
          <ol className="steps-how">
            <li>Tap <strong>Open my coach</strong>.</li>
            <li>Hold your finger in the big box until a small menu shows, then tap <strong>Paste</strong>.</li>
          </ol>
          <a className="btn primary" href={page} target="_blank" rel="noopener">
            Open my coach
          </a>
        </div>
      )}
      {state !== 'copied' && (
        <a className="btn outline" href={page} target="_blank" rel="noopener">
          Just open my coach
        </a>
      )}
      <details className="tips-box">
        <summary>
          <Icon name="chevron" size={16} stroke={2.4} /> Changes from Claude
        </summary>
        <p className="muted-small" style={{ margin: 0 }}>
          Changes normally arrive by themselves. If you copied them instead, paste them here.
        </p>
        <input
          className="input"
          aria-label="Paste changes from Claude"
          placeholder="Paste here"
          autoComplete="off"
          value={text}
          onChange={async (e) => {
            const v = e.target.value;
            setText(v);
            setBad(false);
            if (!v.trim()) return;
            if (await takeChanges(v)) setText('');
            else setBad(true);
          }}
        />
        {bad && (
          <p role="alert" style={{ margin: 0 }}>
            Those aren’t changes from the coach. Copy them again and paste all of it.
          </p>
        )}
      </details>
    </div>
  );
}

/** Settings: the coach in Claude. */
export function ClaudeSettings() {
  const page = useClaude((s) => s.page);
  return (
    <section className="card tight" id="claude-coach" aria-labelledby="claude-coach-h">
      <h3 id="claude-coach-h">Claude coach</h3>
      <p className="muted-small" style={{ margin: 0 }}>
        Ask Claude about your training on your own Claude plan. It sees a copy of Steady that you paste, and every change waits for your yes.
      </p>
      {page ? (
        <>
          <a className="btn outline" href={page} target="_blank" rel="noopener">
            Open my coach
          </a>
          <button className="btn ghost" onClick={() => connect(null)}>
            Disconnect
          </button>
          <p className="muted-small" style={{ margin: 0 }}>
            The coach keeps the last copy you pasted in your Claude account. To remove it, tap Forget my data on the coach page.
          </p>
        </>
      ) : (
        <ConnectClaude />
      )}
    </section>
  );
}

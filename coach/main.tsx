import { StrictMode, useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './coach.css';
import { changesLink, looksLikeCopy, packChanges, packCopy, readCopy, type Copy } from '../src/domain/claude/pack';
import { askClaude, ours, problem, type ModelName, type Msg, type Proposal } from './ask';
import { asText, findProblem, report, type Step } from './check';
import { forgetCopy, keepCopy, keptCopy, local } from './keep';

const IDEAS = ['Am I getting stronger?', 'What should I change in my workouts?', 'Plan my next seven days', 'Make my next workout shorter'];
const CONNECT = __PAGE__ && __SITE__ ? `${__SITE__}#claude-page=${encodeURIComponent(__PAGE__)}` : '';

/** Short answers only need paragraphs, lists and bold. Everything stays text. */
function Rich({ text }: { text: string }) {
  const bold = (s: string): ReactNode[] => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x));
  const out: ReactNode[] = [];
  let items: string[] = [];
  const close = () => {
    if (items.length) out.push(<ul key={out.length}>{items.map((x, i) => <li key={i}>{bold(x)}</li>)}</ul>);
    items = [];
  };
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    const item = l.match(/^(?:[-*•]|\d+\.)\s+(.*)/);
    if (item) items.push(item[1]);
    else {
      close();
      if (l) out.push(<p key={out.length}>{bold(l.replace(/^#+\s*/, ''))}</p>);
    }
  }
  close();
  return <>{out}</>;
}

const when = (t: number) => {
  const d = new Date(t);
  const days = Math.round((new Date().setHours(12, 0, 0, 0) - new Date(t).setHours(12, 0, 0, 0)) / 864e5);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return days <= 0 ? `today at ${time}` : days === 1 ? `yesterday at ${time}` : `${days} days ago`;
};

function PasteBox({ onText, busy, why, first }: { onText(t: string): void; busy: boolean; why: string; first: boolean }) {
  const [v, setV] = useState('');
  useEffect(() => setV(''), [why, busy]);
  return (
    <>
    {first && CONNECT && (
      <section className="card">
        <h2>First, connect once</h2>
        <p>This lets Steady know where your coach is. You only do it the first time.</p>
        <a className="btn" href={CONNECT} target="_blank" rel="noopener">Connect to Steady</a>
      </section>
    )}
    <section className="card">
      <h2>{first ? 'Then, show me your training' : 'Paste a newer copy'}</h2>
      <ol>
        <li>In Steady, tap <strong>Ask</strong>, then <strong>Ask Claude</strong>, then <strong>Copy my Steady data</strong>.</li>
        <li>Come back here and <strong>hold your finger in the box below</strong>. A small menu shows up.</li>
        <li>Tap <strong>Paste</strong> in that menu. That’s it.</li>
      </ol>
      <textarea
        id="paste"
        className="paste"
        aria-label="Paste your copy from Steady here"
        placeholder={busy ? 'Reading it…' : 'Hold here, then tap Paste'}
        value={v}
        readOnly={busy}
        spellCheck={false}
        onChange={(e) => {
          setV(e.target.value.length > 200 ? '' : e.target.value);
          if (e.target.value.length > 12) onText(e.target.value);
        }}
      />
      {why && <p role="alert" className="bad">{why}</p>}
      <label className="file">
        Pasting doesn’t work? <span>Choose a Steady backup file</span>
        <input id="file" type="file" accept=".json,.txt,application/json,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onText(await f.text()); }} />
      </label>
    </section>
    </>
  );
}

function Changes({ m, onSent }: { m: Msg; onSent(): void }) {
  const p = m.proposal!;
  const [copied, setCopied] = useState('');
  const copy = async () => {
    const t = p.link ?? `#claude=${await packChanges({ id: p.id, home: p.home ?? '', actions: p.actions })}`;
    await navigator.clipboard.writeText(t).then(() => (setCopied('Copied. In Steady, tap Ask, then Ask Claude, and paste under “Changes from Claude”.'), onSent()), () => setCopied('Your phone didn’t allow copying.'));
  };
  return (
    <div className="changes">
      <h3>{p.lines.length === 1 ? 'Suggested change' : `${p.lines.length} suggested changes`}</h3>
      <ul>{p.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {p.link && <a className="btn" href={p.link} target="_blank" rel="noopener" onClick={onSent}>Send to Steady</a>}
      <button className="btn quiet" onClick={copy}>{p.link ? 'Copy instead' : 'Copy for Steady'}</button>
      <p className="dim small" role="status">{copied || (p.sentAt ? 'Sent. It counts once you tap Apply in Steady.' : 'Nothing changes until you tap Apply in Steady.')}</p>
    </div>
  );
}

const MARK = { running: '…', ok: '✓', failed: '✕', stopped: '–' };
const SAYS = { running: 'checking', ok: 'works', failed: 'refused', stopped: 'stopped' };

function CopyText({ text, children }: { text: string; children: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => setSaid(''), [text]);
  return <button className="btn quiet" onClick={() => navigator.clipboard.writeText(text).then(() => setSaid('Copied'), () => setSaid('Your phone didn’t allow copying'))}>{said || children}</button>;
}

function Check({ steps, running, model, onStop, onClose }: { steps: Step[]; running: boolean; model: ModelName; onStop(): void; onClose(): void }) {
  const failed = steps.some((s) => s.state === 'failed');
  return (
    <section className="card" aria-label="Find the problem">
      <h2>{running ? 'Looking for the problem…' : failed ? 'Found something' : steps.some((s) => s.state === 'stopped') ? 'Stopped' : 'Everything worked'}</h2>
      <ul className="steps">
        {steps.map((s, i) => (
          <li key={i} className={s.state}>
            <span role="img" aria-label={SAYS[s.state]}>{MARK[s.state]}</span>
            <div>{s.name}{s.state === 'failed' && <p className="dim small">{[s.code, s.message].filter(Boolean).join(': ')}</p>}</div>
          </li>
        ))}
      </ul>
      {running ? <button key="stop" type="button" className="btn quiet" onClick={onStop}>Stop checking</button> : (
        <>
          <p className="dim small">{failed ? 'Copy this and send it to whoever is fixing the page.' : 'If a question still fails, copy this and send it along.'} It has none of your own text in it.</p>
          <CopyText text={asText(steps, model)}>Copy result</CopyText>
          <button key="close" className="btn quiet" onClick={onClose}>Close</button>
        </>
      )}
    </section>
  );
}

function App() {
  const [copy, setCopy] = useState<Copy | null>(null);
  const [loading, setLoading] = useState(true);
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState('');
  const [chat, setChat] = useState<Msg[]>(() => local.get<Msg[]>('chat', []));
  const [draft, setDraft] = useState(() => local.get('draft', ''));
  const [model, setModel] = useState<ModelName>(() => local.get<ModelName>('model', 'sonnet'));
  const [live, setLive] = useState<{ text: string; looking: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const [details, setDetails] = useState('');
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [checking, setChecking] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const got = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 10_000);
    keptCopy().then(async (s) => {
      if (s && !got.current) {
        const r = await readCopy(s);
        if (r.ok && !got.current) setCopy(r.copy);
      }
      clearTimeout(t);
      setLoading(false);
    });
    return () => clearTimeout(t);
  }, []);
  useEffect(() => local.set('chat', chat.slice(-40)), [chat]);
  // someone else's Steady: their own chat, so answers never mix two people up
  useEffect(() => {
    if (!copy?.home) return;
    const was = local.get('home', '');
    if (was && was !== copy.home) setChat([]);
    local.set('home', copy.home);
  }, [copy?.home]);
  useEffect(() => local.set('draft', draft), [draft]);
  useEffect(() => local.set('model', model), [model]);
  const shown = live ? live.text.length > 0 : false;
  useEffect(() => {
    if (chat.length || live || steps || details) end.current?.scrollIntoView({ block: 'end' });
  }, [chat.length, !!live, shown, steps?.length, checking, details]); // eslint-disable-line

  const take = async (t: string) => {
    setBusy(true);
    setWhy('');
    const r = await readCopy(t);
    if (!r.ok) {
      setBusy(false);
      return setWhy(r.why);
    }
    got.current = true;
    setCopy(r.copy);
    setPasting(false);
    setBusy(false);
    if (r.copy.question) setDraft(r.copy.question);
    setNote('Got it. Ask me anything.');
    const kept = await keepCopy(looksLikeCopy(t) ? t.trim() : await packCopy(r.copy));
    if (!kept) setNote('Got it. I couldn’t save the copy, so you’ll need to paste again next time.');
  };

  const ready = async (p?: Pick<Proposal, 'actions' | 'lines'>): Promise<Proposal | undefined> => {
    const id = Math.random().toString(36).slice(2, 12);
    return p && copy ? { ...p, id, home: copy.home, link: await changesLink(copy.site || __SITE__, { id, home: copy.home, actions: p.actions }) } : undefined;
  };

  const ask = async (q: string) => {
    const said = q.trim();
    if (!said || live || checking || !copy) return;
    const next: Msg[] = [...chat, { who: 'me', text: said }];
    setChat(next);
    setDraft('');
    setNote('');
    setDetails('');
    setSteps(null);
    setLive({ text: '', looking: false });
    const ctl = (stop.current = new AbortController());
    let soFar = '';
    try {
      const sample = window.claude ? await window.claude.use('sample').catch(() => null) : null;
      if (!sample) throw { code: 'capability_disabled' };
      const r = await askClaude(sample, copy, next, { model, signal: ctl.signal, onText: (t) => ((soFar = t), setLive({ text: t, looking: false })), onLook: () => setLive({ text: soFar, looking: true }) });
      const proposal = await ready(r.proposal);
      const says = [r.truncated ? 'This answer was cut short. Ask for less at a time.' : '', r.other ? `${model === 'sonnet' ? 'Sonnet' : 'Haiku'} wasn’t available, so Claude’s usual model answered.` : ''].filter(Boolean).join(' ');
      setChat([...next, { who: 'coach', text: r.text, note: says || undefined, proposal }]);
    } catch (e) {
      const { code, text, proposal: p } = (e ?? {}) as { code?: string; text?: string; proposal?: Pick<Proposal, 'actions' | 'lines'> };
      const proposal = await ready(p).catch(() => undefined);
      if (!proposal && ours(e)) {
        const r = report(e, copy, next);
        setDetails([r.code, r.message].filter(Boolean).join(': '));
      }
      if (proposal) setChat([...next, { who: 'coach', text: text || 'Here’s what I suggest.', note: text ? 'The answer was cut short, but these changes are ready.' : undefined, proposal }]);
      else if (text) setChat([...next, { who: 'coach', text, note: code === 'cancelled' ? 'Stopped.' : problem(e) }]);
      else {
        // nothing came back: the question goes back in the box, ready to send again
        setChat(chat);
        setDraft(said);
        if (code !== 'cancelled') setNote(problem(e));
      }
    } finally {
      setLive(null);
      stop.current = null;
    }
  };

  const check = async () => {
    if (live || checking || !copy) return;
    setNote('');
    setDetails('');
    setSteps([]);
    setChecking(true);
    const ctl = (stop.current = new AbortController());
    try {
      const sample = window.claude ? await window.claude.use('sample').catch(() => null) : null;
      if (!sample) throw { code: 'capability_disabled' };
      await findProblem(sample, copy, chat, { model, signal: ctl.signal, onSteps: setSteps });
    } catch (e) {
      setSteps((s) => [...(s ?? []), { name: 'Starting the check', state: 'failed', ...report(e, copy, chat) }]);
    } finally {
      setChecking(false);
      stop.current = null;
    }
  };

  const old = copy && Date.now() - copy.at > 2 * 864e5;
  return (
    <main>
      <header>
        <h1>Steady Coach</h1>
        {copy && (
          <details className="menu">
            <summary aria-label="Options">Options</summary>
            <div className="card">
              <fieldset>
                <legend>Who answers</legend>
                {(['sonnet', 'haiku'] as const).map((x) => (
                  <label key={x}><input type="radio" name="model" id={`model-${x}`} checked={model === x} onChange={() => setModel(x)} /> {x === 'sonnet' ? 'Sonnet: better answers' : 'Haiku: lighter on your limits'}</label>
                ))}
              </fieldset>
              <button className="btn quiet" disabled={!chat.length || !!live || checking} onClick={(e) => { setChat([]); e.currentTarget.closest('details')!.open = false; }}>Start a new chat</button>
              {CONNECT && <a className="btn quiet" href={CONNECT} target="_blank" rel="noopener">Connect to Steady</a>}
              <button className="btn quiet" disabled={!!live || checking} onClick={(e) => { e.currentTarget.closest('details')!.open = false; void check(); }}>Find the problem</button>
              <button className="btn quiet" disabled={!!live || checking} onClick={async () => {
                if (!sure) return setSure(true);
                setSure(false);
                if (!(await forgetCopy())) return setNote('I couldn’t remove the saved copy. Check your connection and try again.');
                local.clear();
                setChat([]); setDraft(''); setCopy(null); setNote(''); setDetails(''); setSteps(null);
              }}>{sure ? 'Tap again to forget it all' : 'Forget my data'}</button>
              <p className="dim small">Forgetting removes the copy and this chat from this page. Steady keeps everything.</p>
            </div>
          </details>
        )}
      </header>

      {loading && !copy && <p className="dim" role="status">Opening your last copy…</p>}
      {(!loading || got.current) && !copy && <PasteBox onText={take} busy={busy} why={why} first />}
      {copy && (
        <div className={`fresh${old ? ' old' : ''}`}>
          <span>Your training up to {when(copy.at)}</span>
          <button disabled={!!live || checking} onClick={() => setPasting(!pasting)} aria-expanded={pasting}>{pasting ? 'Close' : 'Update'}</button>
        </div>
      )}
      {copy && pasting && <PasteBox onText={take} busy={busy} why={why} first={false} />}

      {copy && !chat.length && !live && !pasting && !steps && (
        <div className="ideas">
          <p>Ask about your training, or tell me what to change.</p>
          {IDEAS.map((t) => <button key={t} onClick={() => ask(t)}>{t}</button>)}
        </div>
      )}
      {copy && (
        <div className="chat" aria-live="polite">
          {chat.map((m, i) => (
            <article key={i} className={m.who} aria-label={m.who === 'me' ? 'You' : 'Coach'}>
              {m.who === 'me' ? <p>{m.text}</p> : <Rich text={m.text} />}
              {m.note && <p className="dim small">{m.note}</p>}
              {m.proposal && <Changes m={m} onSent={() => setChat((c) => c.map((x, n) => (n === i ? { ...x, proposal: { ...x.proposal!, sentAt: Date.now() } } : x)))} />}
            </article>
          ))}
          {live && (
            <article className="coach" aria-busy="true">
              {live.text && <Rich text={live.text} />}
              {(!live.text || live.looking) && <p className="thinking">{live.looking ? 'Looking at your training…' : 'Thinking…'}</p>}
            </article>
          )}
        </div>
      )}
      {note && <p className="note" role="status">{note}</p>}
      {copy && details && !live && (
        <div className="trouble">
          <p className="dim small">{details}</p>
          <button className="btn" onClick={check}>Find the problem</button>
          <CopyText text={details}>Copy details</CopyText>
          <p className="dim small">This asks Claude a few tiny questions to see which part it refuses. They count toward your limits.</p>
        </div>
      )}
      {copy && steps && <Check steps={steps} running={checking} model={model} onStop={() => stop.current?.abort()} onClose={() => setSteps(null)} />}
      <div ref={end} className="end" />
      {copy && (
        <form className="bar" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
          <textarea
            id="question"
            aria-label="Your question"
            placeholder="Ask your coach"
            rows={Math.min(5, Math.max(1, draft.split('\n').length, Math.ceil(draft.length / 34)))}
            value={draft}
            maxLength={looksLikeCopy(draft) ? undefined : 4000}
            onPaste={(e) => {
              const t = e.clipboardData.getData('text');
              if (looksLikeCopy(t)) { e.preventDefault(); void take(t); }
            }}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); void ask(draft); } }}
          />
          {live ? <button key="stop" type="button" className="btn" onClick={(e) => { e.preventDefault(); stop.current?.abort(); }}>Stop</button> : <button key="ask" className="btn" disabled={!draft.trim() || checking}>Ask</button>}
        </form>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

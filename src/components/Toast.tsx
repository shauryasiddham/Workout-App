import { useEffect, useRef } from 'react';
import { fadeAway, slideAway, useGhost } from '../motion';
import { useStore } from '../store/store';

export function Toast({ withTabs }: { withTabs: boolean }) {
  const toast = useStore((s) => s.toast);
  const hide = useStore((s) => s.hideToast);
  const undo = useStore((s) => s.undo);
  const canUndo = useStore((s) => s.past.length > 0);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(hide, toast.undo ? 5000 : 2500);
    return () => clearTimeout(t);
  }, [toast, hide]);

  if (!toast) return null;
  return <Message key={toast.id} text={toast.text} withTabs={withTabs} onUndo={toast.undo && canUndo ? undo : undefined} />;
}

function Message({ text, withTabs, onUndo }: { text: string; withTabs: boolean; onUndo?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useGhost(
    ref,
    (g) => [fadeAway(g, 180), slideAway(g.firstElementChild as HTMLElement, 'translateY(16px)', 200)],
    () => !!document.querySelector('.toast-wrap:not(.leaving)'),
  );
  return (
    <div className={'toast-wrap' + (withTabs ? '' : ' no-tabs')} ref={ref}>
      <div className="toast" role="status" aria-live="polite">
        <span style={{ flex: 1 }}>{text}</span>
        {onUndo && (
          <button className="btn small" onClick={onUndo}>
            Undo
          </button>
        )}
      </div>
    </div>
  );
}

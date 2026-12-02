import { useEffect } from 'react';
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
  return (
    <div className={'toast-wrap' + (withTabs ? '' : ' no-tabs')}>
      <div className="toast" role="status" aria-live="polite" key={toast.id}>
        <span style={{ flex: 1 }}>{toast.text}</span>
        {toast.undo && canUndo && (
          <button className="btn small" onClick={undo}>
            Undo
          </button>
        )}
      </div>
    </div>
  );
}

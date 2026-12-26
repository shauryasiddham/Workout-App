import type { Readiness } from '../domain/types';
import { useStore } from '../store/store';

const OPTIONS: { id: Readiness; label: string; note: string }[] = [
  { id: 'fresh', label: 'Fresh', note: 'Great. Go for the target, and enjoy it.' },
  { id: 'normal', label: 'Normal', note: 'Optional. Leave it here if you’re not sure.' },
  { id: 'tired', label: 'Tired', note: 'Targets are a little lower today. It won’t count against you.' },
];

/** Asked before the first set only. Leaving it alone means a normal day. */
export function ReadyPicker({ value = 'normal' }: { value?: Readiness }) {
  const set = useStore((s) => s.setReadiness);
  return (
    <section className="card tight" aria-label="How are you today?">
      <span className="label">How are you today?</span>
      <div className="segmented" role="group" aria-label="How are you today?">
        {OPTIONS.map((o) => (
          <button key={o.id} aria-pressed={value === o.id} onClick={() => set(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <span className="muted-small" role="status">{OPTIONS.find((o) => o.id === value)!.note}</span>
    </section>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden="true" />
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {hint && <span className="muted-small" style={{ display: 'block' }}>{hint}</span>}
      </span>
    </label>
  );
}

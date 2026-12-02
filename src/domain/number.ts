/** Parse what someone typed into a number box. Accepts "12,5" and "12.5"; returns null if empty/invalid. */
export function parseNumber(raw: string): number | null {
  const t = raw.trim().replace(',', '.');
  if (t === '' || t === '.' || t === '-') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(+n.toFixed(2));
}

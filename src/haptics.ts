/** Short buzz for completed actions; silent when the user prefers reduced motion. */
export function buzz(pattern: number | number[] = 15) {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

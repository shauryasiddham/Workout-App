const DAY = 86_400_000;
const today = () => {
  const d = new Date();
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY);
};

/**
 * Keeps the last few answers of a slow calculation. Your data is never changed in place, so the same
 * inputs mean the same answer; a new day starts afresh because many answers depend on today's date.
 */
export function remember<A extends unknown[], R>(fn: (...a: A) => R, keep = 4): (...a: A) => R {
  let day = 0;
  let list: { a: A; r: R }[] = [];
  return (...a) => {
    const now = today();
    if (now !== day) {
      day = now;
      list = [];
    }
    const hit = list.find((x) => x.a.length === a.length && x.a.every((v, i) => Object.is(v, a[i])));
    if (hit) return hit.r;
    const r = fn(...a);
    list = [{ a, r }, ...list].slice(0, keep);
    return r;
  };
}

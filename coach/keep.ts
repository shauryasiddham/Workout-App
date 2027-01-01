/** The last copy you pasted, in the page's own storage in your Claude account. Only its owner can read it. */
const PART = 180_000;
const db = () => (window.claude ? window.claude.use('db').catch(() => null) : Promise.resolve(null));

export async function keepCopy(text: string): Promise<boolean> {
  const d = await db();
  if (!d) return false;
  try {
    const before = Number((await d.doc('copy/info').get()).data()?.parts ?? 0);
    const id = Math.random().toString(36).slice(2);
    const parts = Math.ceil(text.length / PART);
    for (let i = 0; i < parts; i++) await d.doc(`copy/p${i}`).set({ id, text: text.slice(i * PART, (i + 1) * PART) });
    // last, so a half-saved copy is never mistaken for a whole one
    await d.doc('copy/info').set({ id, parts });
    for (let i = parts; i < before; i++) await d.doc(`copy/p${i}`).delete();
    return true;
  } catch {
    return false;
  }
}

export async function keptCopy(): Promise<string | null> {
  const d = await db();
  if (!d) return null;
  try {
    const info = (await d.doc('copy/info').get()).data();
    if (!info) return null;
    const parts = await Promise.all(Array.from({ length: Number(info.parts) }, (_, i) => d.doc(`copy/p${i}`).get()));
    const all = parts.map((p) => p.data());
    return all.every((p) => p && p.id === info.id) ? all.map((p) => String(p!.text)).join('') : null;
  } catch {
    return null;
  }
}

export async function forgetCopy(): Promise<boolean> {
  const d = await db();
  if (!d) return true;
  try {
    const n = Number((await d.doc('copy/info').get()).data()?.parts ?? 0);
    await d.doc('copy/info').delete();
    for (let i = 0; i < n; i++) await d.doc(`copy/p${i}`).delete();
    return true;
  } catch {
    return false;
  }
}

/** The chat and what you were typing: small conveniences that stay in this browser. */
export const local = {
  get<T>(k: string, or: T): T {
    try {
      return (JSON.parse(localStorage.getItem(`steady-coach-${k}`) ?? 'null') as T) ?? or;
    } catch {
      return or;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(`steady-coach-${k}`, JSON.stringify(v));
    } catch {
      /* not remembered */
    }
  },
  clear() {
    for (const k of ['chat', 'draft']) this.set(k, null);
  },
};

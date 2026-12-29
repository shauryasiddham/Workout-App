const made = new Map<string, Intl.DateTimeFormat>();

/** A date in the phone's language. Making a formatter is slow, so each kind is made once and shared. */
export function dateText(t: number | Date, opts: Intl.DateTimeFormatOptions): string {
  const at = typeof t === 'number' ? new Date(t) : t;
  // the time zone is part of the key: it can change while the app stays open
  const key = JSON.stringify(opts) + new Date().getTimezoneOffset();
  let f = made.get(key);
  if (!f) made.set(key, (f = new Intl.DateTimeFormat(undefined, opts)));
  return f.format(at);
}

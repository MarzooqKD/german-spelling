// Day keys are always built from the device's LOCAL clock (BRIEF §1: day boundary is
// local midnight). Never use toISOString() for a day key: that is UTC and would shift
// the day for any timezone other than UTC.

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' for the local calendar day of `d`. */
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight Date for a day key. */
export function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Day key `n` days after `key` (n may be negative). DST-safe: works on calendar days. */
export function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Whole calendar days from key `a` to key `b` (b - a). */
export function daysBetween(a, b) {
  return Math.round((fromKey(b) - fromKey(a)) / 86400000);
}

/** Day keys Monday..Sunday of the week containing `key`. */
export function weekKeys(key) {
  const d = fromKey(key);
  const mondayOffset = (d.getDay() + 6) % 7;
  const monday = addDays(key, -mondayOffset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const longDate = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

/** 'Dienstag, 22. Dezember' */
export function formatLongDate(d = new Date()) {
  return longDate.format(d);
}

/** 'morning' | 'day' | 'evening' for the greeting strings. */
export function partOfDay(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 18) return 'day';
  return 'evening';
}

// Derived numbers for Heute (and later Fehler). Pure functions of state + data.

import { data, itemById, isSentenceId, expectedAnswer } from './data.js';
import { addDays, dayKey, weekKeys } from './dates.js';
import { nextLevel, reviewsDueToday, newWordsToday, rollingAccuracy, LEVEL_UP_ACCURACY } from './srs.js';

// Letter badge per mistake type (design/Mistakes.html style).
export const TYPE_BADGE = {
  umlaut: 'ü', eszett: 'ß', 'ie-ei': 'ie', doppelkonsonant: 'tt', 'ck-tz': 'ck',
  grossschreibung: 'Aa', artikel: 'der', plural: 'Pl', 'dehnungs-h': 'eh', 'ig-ich-isch': 'ig',
  trennbar: 'auf', partizip: 'ge', 'das-dass': 'ss', 'seit-seid': 'td', komma: ',',
  kompositum: '+', adjektivendung: '-en', nominalisierung: 'Das', fremdwort: 'ph', konjunktiv: 'wä',
};

// words.json / sentences.json tags → mistake type ids. Tags are over-inclusive on
// purpose (BRIEF §2): they say which items *could* show a type, which is what we
// need for an accuracy denominator.
const TAG_TO_TYPE = {
  umlaut: 'umlaut', 'plural-umlaut': 'plural', 'plural-gleich': 'plural',
  eszett: 'eszett', ss: 'eszett', ie: 'ie-ei', ei: 'ie-ei',
  doppelkonsonant: 'doppelkonsonant', 'ck-tz': 'ck-tz', 'großschreibung': 'grossschreibung',
  'dehnungs-h': 'dehnungs-h', 'ig-ich-isch': 'ig-ich-isch', trennbar: 'trennbar',
  perfekt: 'partizip', 'das-dass': 'das-dass', 'seit-seid': 'seit-seid', komma: 'komma',
  kompositum: 'kompositum', nominalisierung: 'nominalisierung', fremdwort: 'fremdwort',
  konjunktiv: 'konjunktiv',
};

/** Type ids an item could produce a mistake of. */
export function candidateTypes(item) {
  const out = new Set();
  for (const tag of item.tags ?? []) if (TAG_TO_TYPE[tag]) out.add(TAG_TO_TYPE[tag]);
  if (item.pos === 'noun') { out.add('artikel'); if (item.plural) out.add('plural'); }
  return out;
}

/**
 * Per-type figures over `attempts`: total = attempts on items that could show the
 * type plus attempts classified as it; errors = attempts classified as it.
 */
export function typeStats(attempts) {
  const stats = new Map(data.drills.map((d) => [d.id, { id: d.id, total: 0, errors: 0, last: null }]));
  for (const a of attempts) {
    const item = itemById(a.item);
    const types = item ? candidateTypes(item) : new Set();
    if (!a.ok && a.type) types.add(a.type);
    for (const id of types) {
      const s = stats.get(id);
      if (!s) continue;
      s.total++;
      if (!a.ok && a.type === id) {
        s.errors++;
        s.last = a.t;
      }
    }
  }
  for (const s of stats.values()) {
    s.pct = s.total ? Math.round(((s.total - s.errors) / s.total) * 100) : null;
    s.mastered = s.total >= 30 && s.pct >= 95;
  }
  return stats;
}

/** Lowest-accuracy type with ≥ 10 attempts that is not mastered, or null. */
export function weakestType(attempts) {
  let worst = null;
  for (const s of typeStats(attempts).values()) {
    if (s.total < 10 || s.mastered || s.errors === 0) continue;
    if (!worst || s.pct < worst.pct || (s.pct === worst.pct && s.errors > worst.errors)) worst = s;
  }
  return worst;
}

/**
 * Rough wrong-letter marks on `expected` from a common prefix/suffix with `typed`.
 * Build step 3 replaces this with the checker's real diff.
 * Returns { start, end }: the range of `expected` to mark.
 */
export function roughMarks(typed, expected) {
  let p = 0;
  while (p < typed.length && p < expected.length && typed[p] === expected[p]) p++;
  let s = 0;
  while (
    s < typed.length - p && s < expected.length - p &&
    typed[typed.length - 1 - s] === expected[expected.length - 1 - s]
  ) s++;
  let end = expected.length - s;
  // A pure deletion (nothing missing from expected) still marks the letter after the gap.
  if (end <= p) end = Math.min(p + 1, expected.length);
  return { start: p, end };
}

function chipFor(item, typed) {
  const expected = expectedAnswer(item);
  const { start, end } = roughMarks(typed ?? '', expected);
  // Words: show only the form when the mistake is inside it ("Schlüssel", not the plural).
  let text = expected, offset = 0;
  if (!isSentenceId(item.id) && item.form) {
    const at = expected.indexOf(item.form);
    if (at >= 0 && start >= at && end <= at + item.form.length) {
      text = item.form;
      offset = at;
    }
  }
  const a = start - offset, b = end - offset;
  return [
    { text: text.slice(0, a), wrong: false },
    { text: text.slice(a, b), wrong: true },
    { text: text.slice(b), wrong: false },
  ].filter((seg) => seg.text);
}

const localDay = (iso) => dayKey(new Date(iso));

function streakNow(state, today) {
  const { current, last } = state.streak;
  return last === today || last === addDays(today, -1) ? Number(current) || 0 : 0;
}

/** Everything the Heute screen shows. */
export function buildHomeModel(state, now = new Date()) {
  const today = dayKey(now);
  const yesterday = addDays(today, -1);
  const sessionDays = new Set(state.sessions.map((s) => s.date));

  // Session card
  const reviews = reviewsDueToday(state, today);
  const newWords = newWordsToday(state);
  const sentences = state.settings.sentences;
  const weak = weakestType(state.attempts);
  const drillItems = weak ? 10 : 0;
  const seconds = (reviews + newWords + drillItems) * 20 + sentences * 40;
  const todaySessions = state.sessions.filter((s) => s.date === today);
  const done = todaySessions.length > 0;
  const sum = (arr, k) => arr.reduce((n, s) => n + (s[k] ?? 0), 0);
  const todayItems = sum(todaySessions, 'items');

  // Level card
  const acc = rollingAccuracy(state);
  const next = nextLevel(state.level);

  // Weak spot card
  const weakDrill = weak ? data.drillById.get(weak.id) : null;

  // Yesterday card
  const ySessions = state.sessions.filter((s) => s.date === yesterday);
  let yesterdayModel = null;
  if (ySessions.length) {
    const yAttempts = state.attempts.filter((a) => localDay(a.t) === yesterday);
    const seen = new Set(yAttempts.map((a) => a.item));
    const wrongFirst = new Map();
    for (const a of yAttempts) if (!a.ok && !wrongFirst.has(a.item)) wrongFirst.set(a.item, a.typed);
    const yItems = sum(ySessions, 'items');
    yesterdayModel = {
      words: [...seen].filter((id) => !isSentenceId(id)).length,
      sentences: [...seen].filter(isSentenceId).length,
      pct: yItems ? Math.round((sum(ySessions, 'correct') / yItems) * 100) : 0,
      chips: [...wrongFirst]
        .map(([id, typed]) => ({ id, item: itemById(id), typed }))
        .filter((x) => x.item)
        .slice(0, 6)
        .map((x) => chipFor(x.item, x.typed)),
    };
  }

  return {
    now,
    name: state.settings.name,
    session: {
      reviews, newWords, sentences,
      minutes: Math.max(1, Math.round(seconds / 60)),
      done,
      donePct: done && todayItems ? Math.round((sum(todaySessions, 'correct') / todayItems) * 100) : null,
    },
    streak: {
      days: streakNow(state, today),
      week: weekKeys(today).map((k) => sessionDays.has(k)),
    },
    level: {
      level: state.level,
      pct: acc.pct,
      next,
      target: Math.round(LEVEL_UP_ACCURACY * 100),
    },
    weak: weakDrill && {
      id: weak.id,
      badge: TYPE_BADGE[weak.id] ?? weak.id,
      name: weakDrill.name,
      pct: weak.pct,
      errors: weak.errors,
    },
    yesterday: yesterdayModel,
  };
}

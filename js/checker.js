// Answer checker (BRIEF §4): normalise, character diff, mistake classification.
// Pure functions, no DOM — unit-tested by tests/checker.test.html (and runnable in Node).
//
// How classification works
// ------------------------
// Character rules (ß, umlaut, ie/ei, ck/tz, double consonants, Dehnungs-h, Fremdwort)
// are tested by *repair*: a rule matches if applying its fix once, anywhere in what was
// typed, brings the answer closer to the expected one (smaller edit distance). This is
// robust against the several equally short ways an edit script can line letters up
// (veil/viel, Strasse/Straße) and never fires on a fix that doesn't help.
// Word rules (Artikel, das/dass, Großschreibung, endings, …) compare aligned words.
// Rules run in the brief's order; the first that matches wins. One deliberate change:
// `konjunktiv` is tested before `umlaut`, because the brief's own test (hatte/hätte →
// konjunktiv, "not plain umlaut") requires the more specific rule to win.

// ---------------------------------------------------------------- normalise

/**
 * trim, collapse spaces, NFC; keep case and ä ö ü ß; unify quotes, dashes, "..." and
 * the spacing around commas; strip terminal punctuation for single words/phrases only.
 */
export function normalise(s, { sentence = false } = {}) {
  let x = String(s ?? '').normalize('NFC');
  x = x
    .replace(/[„“”«»"]/g, '"')
    .replace(/[‚‘’‹›]/g, "'")
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\.\.\./g, '…');
  x = x.replace(/\s+/g, ' ').trim();
  x = x.replace(/\s*,\s*/g, ', ').trim();       // "Schlüssel ,die" → "Schlüssel, die"
  x = x.replace(/\s+([.!?…])/g, '$1');          // "kommt ." → "kommt."
  if (!sentence) x = x.replace(/[.!?…]+$/, '').trim();
  return x;
}

export function isCorrect(typed, expected, ctx = {}) {
  const sentence = inferSentence(expected, ctx);
  return normalise(typed, { sentence }) === normalise(expected, { sentence });
}

// ---------------------------------------------------------------- alignment

/**
 * Edit script between arrays/strings `a` (typed) and `b` (expected).
 * ops: 'eq' | 'sub' | 'ins' (extra in typed) | 'del' (missing from typed),
 * each with ai/bi indices (-1 where absent). Ties prefer eq/sub, so changes line up.
 */
export function align(a, b, eq = (x, y) => x === y) {
  const n = a.length, m = b.length;
  const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i;
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const c = eq(a[i - 1], b[j - 1]) ? 0 : 1;
      D[i][j] = Math.min(D[i - 1][j - 1] + c, D[i - 1][j] + 1, D[i][j - 1] + 1);
    }
  }
  const ops = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = eq(a[i - 1], b[j - 1]);
      if (D[i][j] === D[i - 1][j - 1] + (same ? 0 : 1)) {
        ops.push({ op: same ? 'eq' : 'sub', ai: i - 1, bi: j - 1 });
        i--; j--;
        continue;
      }
    }
    if (i > 0 && D[i][j] === D[i - 1][j] + 1) {
      ops.push({ op: 'ins', ai: i - 1, bi: -1 });
      i--;
    } else {
      ops.push({ op: 'del', ai: -1, bi: j - 1 });
      j--;
    }
  }
  return { distance: D[n][m], ops: ops.reverse() };
}

/** Levenshtein distance, two rows. */
export function distance(a, b) {
  if (a === b) return 0;
  const m = b.length;
  let prev = new Uint16Array(m + 1), cur = new Uint16Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ac = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      cur[j] = Math.min(prev[j - 1] + (ac === b.charCodeAt(j - 1) ? 0 : 1), prev[j] + 1, cur[j - 1] + 1);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m];
}

/**
 * Letter marks for the Korrektur panel.
 * typed[i]   true → that typed character is wrong (substituted or extra)
 * expected[j] true → that expected character was fixed (substituted or missing in typed)
 * gaps: typed indices before which something is missing (typed.length = at the end)
 */
export function diffMarks(typed, expected) {
  const a = [...typed], b = [...expected];
  const { ops } = align(a, b);
  const t = new Array(a.length).fill(false);
  const e = new Array(b.length).fill(false);
  const gaps = new Set();
  let nextA = 0;
  for (const o of ops) {
    if (o.op === 'sub') { t[o.ai] = true; e[o.bi] = true; }
    else if (o.op === 'ins') t[o.ai] = true;
    else if (o.op === 'del') { e[o.bi] = true; gaps.add(nextA); }
    if (o.ai >= 0) nextA = o.ai + 1;
  }
  return { typed: t, expected: e, gaps: [...gaps] };
}

// ---------------------------------------------------------------- helpers

const ARTICLES = new Set(['der', 'die', 'das']);
const NOMINAL_TRIGGERS = new Set(['das', 'zum', 'beim', 'am', 'etwas', 'nichts', 'alles', 'viel']);
const KONJUNKTIV = /^(hätt|wär|könnt|müsst|dürft|wüsst|käm|gäb|würd|bräucht)\p{L}*$/u;
const SEPARABLE = /^(ab|an|auf|aus|bei|dabei|dar|durch|ein|empor|entgegen|fern|fest|fort|her|herab|heran|herauf|heraus|herein|herum|herunter|hin|hinauf|hinaus|hinein|hinunter|los|mit|nach|nieder|statt|teil|um|vor|voran|voraus|vorbei|vorher|weg|weiter|wieder|zu|zurück|zusammen)$/i;
const ADJ_END = /(e|en|er|es|em)$/;
const IG_ENDINGS = ['isch', 'lich', 'ich', 'ig'];
const VOWELS = 'aeiouäöüAEIOUÄÖÜ';
const CONSONANTS = 'bcdfghjklmnpqrstvwxz';

const lower = (s) => s.toLowerCase();
const isUpper = (c) => !!c && c !== c.toLowerCase() && c === c.toUpperCase();
const isLower = (c) => !!c && c !== c.toUpperCase() && c === c.toLowerCase();

/** Word core without surrounding punctuation. */
const core = (tok) => tok.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const tokens = (s) => s.split(' ').filter(Boolean);

function inferSentence(expected, ctx) {
  return ctx.sentence ?? /[.!?…]$/.test(String(expected).trim());
}

/** Aligned word pairs that differ: [{ t, e, ti, ei }] (cores), plus the core arrays. */
function wordPairs(typed, expected) {
  const T = tokens(typed).map(core), E = tokens(expected).map(core);
  const { ops } = align(T, E);
  const pairs = ops.filter((o) => o.op === 'sub').map((o) => ({ t: T[o.ai], e: E[o.bi], ti: o.ai, ei: o.bi }));
  return { pairs, T, E };
}

/** True if any single repair candidate brings `typed` closer to `expected`. */
function repairHelps(typed, expected, candidates) {
  const base = distance(typed, expected);
  for (const c of candidates) if (distance(c, expected) < base) return true;
  return false;
}

/**
 * A character rule, tried word by word on the aligned words that differ (fast and
 * precise in long sentences); on the whole string only when no words line up.
 */
const charRule = (gen) => ({ pairs, typed, expected }) =>
  pairs.length
    ? pairs.some(({ t, e }) => isClose(t, e) && repairHelps(t, e, gen(t)))
    : repairHelps(typed, expected, gen(typed));

/** Words similar enough that a single spelling rule can explain the difference. */
const isClose = (t, e) => distance(t, e) <= Math.max(2, Math.ceil(e.length * 0.4));

/** All strings made by replacing one occurrence of `from` with `to` in `s`. */
function* replaceEach(s, pairs) {
  for (const [from, to] of pairs) {
    let i = s.indexOf(from);
    while (i !== -1) {
      yield s.slice(0, i) + to + s.slice(i + from.length);
      i = s.indexOf(from, i + 1);
    }
  }
}

const withCaps = (pairs) => pairs.flatMap(([f, t]) => {
  const F = f[0].toUpperCase() + f.slice(1), T = t[0].toUpperCase() + t.slice(1);
  return F === f ? [[f, t]] : [[f, t], [F, T]];
});

const ESZETT_REPAIRS = [['ss', 'ß'], ['s', 'ß'], ['ß', 'ss'], ['ß', 's']];
const UMLAUT_REPAIRS = withCaps([
  ['ae', 'ä'], ['oe', 'ö'], ['ue', 'ü'],
  ['a', 'ä'], ['o', 'ö'], ['u', 'ü'],
  ['ä', 'a'], ['ö', 'o'], ['ü', 'u'],
]);
const IE_EI_REPAIRS = withCaps([['ie', 'ei'], ['ei', 'ie']]);
const CK_TZ_REPAIRS = [
  ['kk', 'ck'], ['k', 'ck'], ['zz', 'tz'], ['z', 'tz'],
  ['ck', 'k'], ['ck', 'kk'], ['tz', 'z'], ['tz', 'zz'],
];
const FREMDWORT_REPAIRS = withCaps([
  ['f', 'ph'], ['t', 'th'], ['r', 'rh'], ['i', 'y'], ['ü', 'y'], ['kw', 'qu'],
  ['zion', 'tion'], ['ens', 'enz'],
]);

function* doubledConsonants(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!CONSONANTS.includes(c)) continue;
    if (s[i + 1] === c) yield s.slice(0, i) + s.slice(i + 1);          // XX → X
    else if (s[i - 1] !== c) yield s.slice(0, i + 1) + c + s.slice(i + 1); // X → XX
  }
}

function* dehnungsH(s) {
  for (let i = 0; i < s.length; i++) {
    if (!VOWELS.includes(s[i])) continue;
    if (s[i + 1] === 'h') yield s.slice(0, i + 1) + s.slice(i + 2);      // Vh → V
    else yield s.slice(0, i + 1) + 'h' + s.slice(i + 1);                 // V → Vh
  }
}

/** [stem, ending, inflection] splits of a word for -ig/-ich/-isch/-lich. */
function igSplits(w) {
  const out = [];
  const m = w.match(/^(.*?)(e|en|er|es|em|s)?$/);
  const candidates = [[w, '']];
  if (m && m[2]) candidates.push([m[1], m[2]]);
  for (const [body, infl] of candidates) {
    for (const end of IG_ENDINGS) {
      if (body.endsWith(end) && body.length > end.length) out.push([body.slice(0, -end.length), end, infl]);
    }
  }
  return out;
}

const foldUmlaut = (s) => lower(s).replace(/ae|ä/g, 'a').replace(/oe|ö/g, 'o').replace(/ue|ü/g, 'u');
const foldVowels = (s) => lower(s).replace(/[aeiouäöüy]+/g, '*');
const stripPartEnd = (s) => s.replace(/(en|et|t|n)$/, '');

// ---------------------------------------------------------------- rules

/** Each rule: (ctx) => boolean. ctx has typed/expected (normalised) and helpers. */
const RULES = [
  ['artikel', ({ noun, T, E }) => noun && T[0] !== E[0] && ARTICLES.has(T[0]) && ARTICLES.has(E[0])],

  ['plural', ({ noun, typed, expected }) => {
    if (!noun || !expected.includes(', ')) return false;
    const k = expected.indexOf(', ');
    const eb = expected.slice(0, k), ea = expected.slice(k + 2);
    const c = typed.indexOf(',');
    const tb = c < 0 ? typed : typed.slice(0, c).trim();
    const ta = c < 0 ? '' : typed.slice(c + 1).trim();
    return tb === eb && ta !== ea;
  }],

  ['das-dass', ({ pairs }) => pairs.some(({ t, e }) => {
    const p = [lower(t), lower(e)].sort().join('/');
    return p === 'das/dass';
  })],

  ['seit-seid', ({ pairs }) => pairs.some(({ t, e }) => [lower(t), lower(e)].sort().join('/') === 'seid/seit')],

  ['eszett', charRule((w) => replaceEach(w, ESZETT_REPAIRS))],

  ['konjunktiv', ({ pairs }) => pairs.some(({ t, e }) =>
    KONJUNKTIV.test(lower(e)) && t !== e && foldUmlaut(t) === foldUmlaut(e))],

  ['umlaut', charRule((w) => replaceEach(w, UMLAUT_REPAIRS))],

  ['ie-ei', charRule((w) => replaceEach(w, IE_EI_REPAIRS))],

  ['ck-tz', charRule((w) => replaceEach(w, CK_TZ_REPAIRS))],

  ['doppelkonsonant', charRule(doubledConsonants)],

  ['dehnungs-h', charRule(dehnungsH)],

  // Lowercase words only: these are adjective/adverb endings (fleißig, freundlich),
  // not nouns that happen to end in the same letters (Fleisch, Tisch).
  ['ig-ich-isch', ({ pairs }) => pairs.some(({ t, e }) => {
    if (!isLower(e[0])) return false;
    const es = igSplits(e);
    if (!es.length) return false;
    return igSplits(t).some(([ts, tend, tinf]) =>
      es.some(([s, end, inf]) => s === ts && inf === tinf && end !== tend));
  })],

  ['partizip', ({ pairs }) => pairs.some(({ t, e }) => {
    if (!/^ge/i.test(e) || t === e) return false;
    if (t === e.slice(2)) return true;                                  // ge- missing
    return foldVowels(stripPartEnd(t)) === foldVowels(stripPartEnd(e)); // -t/-en, stem vowel
  })],

  ['trennbar', ({ typed, expected, tags, T, E, pairs }) => {
    const tagged = tags.includes('trennbar');
    // (a) one expected word typed as two, split after a separable prefix
    for (let i = 0; i + 1 < T.length; i++) {
      const joined = T[i] + T[i + 1];
      if (E.includes(joined) && !E.includes(T[i]) && (tagged || SEPARABLE.test(T[i]))) return true;
    }
    // (b) ge- in the wrong place: aufgestanden ↔ geaufstanden
    return pairs.some(({ t, e }) => {
      const ti = lower(t).indexOf('ge'), ei = lower(e).indexOf('ge');
      if (ti < 0 || ei < 0 || ti === ei) return false;
      const without = (w, i) => w.slice(0, i) + w.slice(i + 2);
      if (without(t, ti) !== without(e, ei)) return false;
      return tagged || SEPARABLE.test(e.slice(0, Math.max(ti, ei)));
    });
  }],

  ['nominalisierung', ({ pairs, E }) => pairs.some(({ t, e, ei }) =>
    ei > 0 && NOMINAL_TRIGGERS.has(lower(E[ei - 1])) &&
    lower(t) === lower(e) && isUpper(e[0]) && isLower(t[0]))],

  ['grossschreibung', ({ pairs }) => pairs.some(({ t, e }) => t !== e && lower(t) === lower(e))],

  ['komma', ({ sentence, typed, expected }) => {
    if (!sentence) return false;
    const strip = (s) => s.replace(/,/g, '').replace(/\s+/g, ' ');
    return distance(strip(typed), strip(expected)) < distance(typed, expected);
  }],

  ['kompositum', ({ T, E, pairs }) => {
    const longWords = new Set(E.filter((w) => w.length >= 10).map(lower));
    // (a) a long expected word typed with a space or hyphen inside
    for (let i = 0; i < T.length; i++) {
      if (T[i].includes('-') && longWords.has(lower(T[i].replace(/-/g, '')))) return true;
      for (let n = 2; n <= 3 && i + n <= T.length; n++) {
        if (longWords.has(lower(T.slice(i, i + n).join('').replace(/-/g, '')))) return true;
      }
    }
    // (b) linking s / n / en / es added or missing inside a long word
    return pairs.some(({ t, e }) => {
      if (e.length < 10) return false;
      for (let i = 3; i <= t.length - 3; i++) {
        for (const link of ['s', 'n', 'en', 'es']) {
          if (t.slice(0, i) + link + t.slice(i) === e) return true;
          if (t.startsWith(link, i) && t.slice(0, i) + t.slice(i + link.length) === e) return true;
        }
      }
      return false;
    });
  }],

  ['adjektivendung', ({ E, pairs }) => E.length >= 2 && pairs.some(({ t, e }) =>
    t !== e && isLower(e[0]) && t.replace(ADJ_END, '') === e.replace(ADJ_END, ''))],

  ['fremdwort', charRule((w) => replaceEach(w, FREMDWORT_REPAIRS))],
];

export const RULE_ORDER = RULES.map(([id]) => id);

/**
 * Mistake type for a wrong answer, or null if the answer is correct.
 * ctx: { noun?, sentence?, tags? } — taken from the item; inferred when missing.
 */
export function classify(typedRaw, expectedRaw, ctx = {}) {
  const sentence = inferSentence(expectedRaw, ctx);
  const typed = normalise(typedRaw, { sentence });
  const expected = normalise(expectedRaw, { sentence });
  if (typed === expected) return null;

  const noun = ctx.noun ?? (!sentence && /^(der|die|das) \p{Lu}/u.test(expected));
  const { pairs, T, E } = wordPairs(typed, expected);
  const c = { typed, expected, sentence, noun, tags: ctx.tags ?? [], pairs, T, E };
  // Mostly wrong (a different word, a guess): after the exact structural checks
  // (article, plural), no spelling rule explains it, so don't accuse one.
  const far = distance(typed, expected) > Math.max(3, expected.length * 0.5);
  for (const [id, test] of RULES) {
    if (far && id !== 'artikel' && id !== 'plural') break;
    if (test(c)) return id;
  }
  return 'sonstiges';
}

/** Everything the drill needs for one submitted answer. */
export function check(typedRaw, expectedRaw, ctx = {}) {
  const sentence = inferSentence(expectedRaw, ctx);
  const typed = normalise(typedRaw, { sentence });
  const expected = normalise(expectedRaw, { sentence });
  const ok = typed === expected;
  return {
    ok,
    typed,
    expected,
    type: ok ? null : classify(typedRaw, expectedRaw, ctx),
    marks: ok ? null : diffMarks(typed, expected),
  };
}

/** Checker context for a words.json / sentences.json item. */
export function itemContext(item) {
  return {
    noun: item.pos === 'noun',
    sentence: item.sentence ?? String(item.id).startsWith('s'),
    tags: item.tags ?? [],
  };
}

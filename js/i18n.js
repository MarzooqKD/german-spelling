// Interface strings from data/ui_strings.json. German is shown; English is the gloss
// (long-press tooltip arrives in build step 6 — elements already carry data-gloss).

let strings = {};
let meta = {};

// Strings the app needs that data/ui_strings.json doesn't have yet. data/ is kept
// untouched for now; move these into ui_strings.json when that file is next edited.
// Keys in ui_strings.json always win.
const PENDING_STRINGS = {
  'settings.import.invalid': ['Diese Datei ist kein gültiger Fortschritt.', 'This file is not valid progress.'],
};

export async function loadStrings() {
  const res = await fetch('data/ui_strings.json');
  if (!res.ok) throw new Error(`ui_strings.json: HTTP ${res.status}`);
  const json = await res.json();
  strings = { ...PENDING_STRINGS, ...json.strings };
  meta = json.meta;
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** German string for `key`, with {placeholders} filled from `vars`. */
export function t(key, vars = {}) {
  const pair = strings[key];
  if (!pair) {
    console.warn(`i18n: missing key ${key}`);
    return key;
  }
  return fill(pair[0], vars);
}

/** English gloss for `key`. */
export function gloss(key, vars = {}) {
  const pair = strings[key];
  return pair ? fill(pair[1], vars) : '';
}

export function levelName(level) {
  return meta.levels_de?.[level] ?? level;
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ESC[c]);
}

/** `<tag data-gloss="…">German</tag>` — escaped, ready for a template string. */
export function tx(key, vars = {}, tag = 'span', attrs = '') {
  return `<${tag} data-gloss="${esc(gloss(key, vars))}"${attrs ? ' ' + attrs : ''}>${esc(t(key, vars))}</${tag}>`;
}

// Interface strings from data/ui_strings.json. German is shown; English is the gloss,
// shown by a long-press on any element carrying data-gloss (initGlossary).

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

// ---------------------------------------------------------------- long-press glossary

const HOLD_MS = 500;
const MOVE_PX = 10;

/** The gloss for a pressed element: its own, or that of the one label inside a button/link. */
function glossTarget(el) {
  const own = el.closest('[data-gloss]');
  if (own?.dataset.gloss) return own;
  const ctl = el.closest('button, a, label');
  const inner = ctl?.querySelectorAll('[data-gloss]');
  return inner?.length === 1 && inner[0].dataset.gloss ? inner[0] : null;
}

/** Long-press any label → tooltip with its English gloss (BRIEF §1). */
export function initGlossary() {
  let timer = null;
  let start = null;
  let tip = null;
  let swallowClick = false;

  const hide = () => { tip?.remove(); tip = null; };
  const cancel = () => { clearTimeout(timer); timer = null; };

  function show(el) {
    hide();
    tip = document.createElement('div');
    tip.className = 'gloss-tip';
    tip.setAttribute('role', 'tooltip');
    tip.lang = 'en';
    tip.textContent = el.dataset.gloss;
    document.body.append(tip);
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 8 >= 8 ? r.top - h - 8 : r.bottom + 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    setTimeout(() => { if (tip?.textContent === el.dataset.gloss) hide(); }, 2500);
  }

  document.addEventListener('pointerdown', (e) => {
    hide();
    cancel();
    swallowClick = false;
    const el = glossTarget(e.target);
    if (!el) return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      timer = null;
      swallowClick = true; // the tap that ends this press must not also act
      show(el);
    }, HOLD_MS);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_PX) cancel();
  }, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('click', (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  document.addEventListener('contextmenu', (e) => { if (glossTarget(e.target)) e.preventDefault(); }, true);
  window.addEventListener('scroll', hide, { passive: true });
}

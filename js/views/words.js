// Wörter — design/Words.html (BRIEF §3).

import { t, tx, esc } from '../i18n.js';
import { icons } from '../icons.js';
import { data } from '../data.js';
import { MASTERED_BOX } from '../srs.js';
import { dayKey, daysBetween } from '../dates.js';
import { speakItem } from '../speech.js';

// words.json tags → mistake type (for the chip label, taken from drills.json names).
const TAG_TYPE = {
  umlaut: 'umlaut', 'plural-umlaut': 'plural', 'plural-gleich': 'plural', eszett: 'eszett', ss: 'eszett',
  ie: 'ie-ei', ei: 'ie-ei', doppelkonsonant: 'doppelkonsonant', 'ck-tz': 'ck-tz',
  'großschreibung': 'grossschreibung', 'dehnungs-h': 'dehnungs-h', 'ig-ich-isch': 'ig-ich-isch',
  trennbar: 'trennbar', perfekt: 'partizip', kompositum: 'kompositum', fremdwort: 'fremdwort',
  nominalisierung: 'nominalisierung', konjunktiv: 'konjunktiv',
};

const FILTERS = [
  ['all', 'words.filter.all'],
  ['weak', 'words.filter.weak'],
  ['new', 'words.filter.new'],
  ['mastered', 'words.filter.mastered'],
];

// Kept while the app is open.
let query = '';
let filter = 'all';
let open = null;

const fmt = (n) => n.toLocaleString('de-DE');

function statusOf(p) {
  if (p?.box === undefined) return 'new';
  return p.box >= MASTERED_BOX ? 'mastered' : 'learning';
}

function matches(w, q) {
  if (!q) return true;
  return [w.form, w.de, w.en, w.plural].some((s) => s && s.toLowerCase().includes(q));
}

function passes(w, p) {
  const st = statusOf(p);
  if (filter === 'new') return st === 'new';
  if (filter === 'mastered') return st === 'mastered';
  if (filter === 'weak') return st === 'learning' && (p.wrong ?? 0) > 0;
  return true;
}

function whenText(nextDue, today) {
  const d = daysBetween(today, nextDue);
  if (d <= 0) return t('words.next.today');
  if (d === 1) return t('words.next.tomorrow');
  return t('words.next.days', { n: d });
}

function subLine(w, p, today) {
  const parts = [esc(w.en)];
  const st = statusOf(p);
  if (st === 'new') parts.push(tx('words.status.new'));
  else if (st === 'mastered') parts.push(tx('words.status.mastered'));
  else {
    if (p.wrong) parts.push(tx('words.status.learning', { n: p.wrong }));
    if (p.next_due) parts.push(tx('words.next', { when: whenText(p.next_due, today) }));
  }
  return parts.join(' · ');
}

function tagChips(w) {
  const names = new Set();
  for (const tag of w.tags ?? []) {
    if (tag === 'großschreibung' && w.pos === 'noun') continue; // every noun; says nothing
    const d = data.drillById.get(TAG_TYPE[tag]);
    if (d) names.add(d.name);
  }
  return [...names];
}

function rowHTML(w, p, today) {
  const expanded = open === w.id;
  const st = statusOf(p);
  const title = w.plural
    ? `${esc(w.de)}, <span class="muted">${esc(w.plural)}</span>`
    : esc(w.de);
  const chips = expanded ? tagChips(w) : [];
  const day = w.example?.daily_day;
  return `
    <div class="word-row${expanded ? ' open' : ''}" data-id="${w.id}">
      <button type="button" class="word-main" aria-expanded="${expanded}">
        <span class="dot ${st}" aria-hidden="true"></span>
        <span class="word-text">
          <span class="word-de de">${title}</span>
          <span class="word-sub">${subLine(w, p, today)}</span>
        </span>
        ${expanded ? '' : `<span class="word-chev" aria-hidden="true">${icons.chevron}</span>`}
      </button>
      ${expanded ? `
        <button type="button" class="word-speak" data-speak aria-label="${esc(t('words.listen'))}">${icons.speaker}</button>
        <div class="word-more">
          ${w.example ? `<p class="word-example de" aria-label="${esc(t('words.example'))}">${esc(w.example.de)}</p>` : ''}
          ${chips.length || day ? `<div class="chips">
            ${chips.map((c) => `<span class="tag-chip">${esc(c)}</span>`).join('')}
            ${day ? tx('words.daily', { n: day }, 'span', 'class="tag-chip"') : ''}
          </div>` : ''}
        </div>` : ''}
    </div>`;
}

export function renderWords(root, state) {
  const today = dayKey();
  let learned = 0, mastered = 0;
  for (const w of data.words) {
    const st = statusOf(state.items[w.id]);
    if (st !== 'new') learned++;
    if (st === 'mastered') mastered++;
  }

  root.innerHTML = `
    <header class="page-head">
      ${tx('words.title', {}, 'h1')}
      ${tx('words.subtitle', { learned: fmt(learned), mastered: fmt(mastered), total: fmt(data.words.length) }, 'p', 'class="page-sub"')}
    </header>
    <label class="search">
      ${icons.search}
      <input type="search" data-el="q" placeholder="${esc(t('words.search'))}" value="${esc(query)}"
        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" lang="de"
        aria-label="${esc(t('words.search'))}">
    </label>
    <div class="filter-chips" role="group">
      ${FILTERS.map(([v, k]) => `<button type="button" class="filter-chip" data-filter="${v}" aria-pressed="${filter === v}">${tx(k)}</button>`).join('')}
    </div>
    <div class="word-groups" data-el="list"></div>`;

  const list = root.querySelector('[data-el="list"]');

  function drawList() {
    const q = query.trim().toLowerCase();
    const groups = new Map();
    for (const w of data.words) {
      const p = state.items[w.id];
      if (!matches(w, q) || !passes(w, p)) continue;
      const key = `${w.level} · ${w.topic}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(w);
    }
    list.innerHTML = [...groups].map(([key, ws]) => `
      <section class="word-group">
        <div class="group-head">
          <h2 class="eyebrow">${esc(key)}</h2>
          ${tx('words.count', { n: fmt(ws.length) }, 'span', 'class="group-count"')}
        </div>
        <div class="card word-card">${ws.map((w) => rowHTML(w, state.items[w.id], today)).join('')}</div>
      </section>`).join('');
  }

  let timer = null;
  root.querySelector('[data-el="q"]').addEventListener('input', (e) => {
    query = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(drawList, 120);
  });
  root.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.filter;
    root.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    drawList();
  }));
  list.addEventListener('click', (e) => {
    const row = e.target.closest('.word-row');
    if (!row) return;
    if (e.target.closest('[data-speak]')) {
      const w = data.wordById.get(row.dataset.id);
      if (w) speakItem(w);
      return;
    }
    if (!e.target.closest('.word-main')) return;
    const id = row.dataset.id;
    const prevId = open;
    open = open === id ? null : id;
    // Redraw just the rows that changed.
    for (const rid of [prevId, open]) {
      if (!rid) continue;
      const el = list.querySelector(`.word-row[data-id="${rid}"]`);
      const w = data.wordById.get(rid);
      if (el && w) el.outerHTML = rowHTML(w, state.items[rid], today);
    }
  });

  drawList();
}

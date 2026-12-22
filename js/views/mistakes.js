// Fehler — design/Mistakes.html (BRIEF §3).

import { t, tx, esc } from '../i18n.js';
import { LEVELS } from '../srs.js';
import { mistakesModel } from '../stats.js';

const segsHTML = (segs) => segs.map((s) => (s.wrong ? `<u>${esc(s.text)}</u>` : esc(s.text))).join('');

// Kept across re-renders while the app is open.
let level = 'all';
let open = null;

function lastKey(days) {
  if (days === null) return null;
  if (days <= 0) return ['mistakes.last.today', {}];
  if (days === 1) return ['mistakes.last.yesterday', {}];
  return ['mistakes.last.days', { n: days }];
}

function typeCard(x, expanded) {
  const pctClass = x.mastered ? 'right' : x.pct !== null && x.pct < 80 ? 'wrong' : '';
  const last = lastKey(x.lastDays);
  const sub = [tx('mistakes.count', { n: x.errors })];
  if (last) sub.push(tx(last[0], last[1]));
  if (x.mastered) sub.push(tx('mistakes.mastered', {}, 'span', 'class="right"'));
  const width = x.pct ?? 0;

  return `
    <section class="card type-card${expanded ? ' open' : ''}" data-type="${esc(x.id)}">
      <button type="button" class="type-head" aria-expanded="${expanded}">
        <span class="weak-badge type-badge" aria-hidden="true">${esc(x.badge)}</span>
        <span class="type-text">
          <span class="type-name">${esc(x.name)}</span>
          <span class="type-sub">${sub.join(' · ')}</span>
        </span>
        <span class="type-pct ${pctClass}">${x.pct === null ? '–' : `${x.pct} %`}</span>
      </button>
      <div class="bar-track type-bar"><div class="bar-fill" style="width:${width}%"></div></div>
      ${expanded ? `
        <div class="type-body">
          <p class="type-rule">${tx('mistakes.rule')}: ${esc(x.rule)}</p>
          ${x.recent.length ? `<div class="chips" aria-label="${esc(t('mistakes.recent'))}">${x.recent.map((c) => `<span class="chip-de">${segsHTML(c)}</span>`).join('')}</div>` : ''}
          <button type="button" class="btn-primary type-drill" data-drill="${esc(x.id)}">${tx('mistakes.drill')}</button>
        </div>` : ''}
    </section>`;
}

/**
 * Render the Fehler tab. `params.type` opens that type (from the Schwachstelle card).
 * `onDrill(typeId)` must start the drill synchronously (iOS speech/keyboard rule).
 */
export function renderMistakes(root, state, { params, onDrill }) {
  const asked = params?.get('type');
  if (asked) open = asked;
  const currentIdx = LEVELS.indexOf(state.level);

  let scrollTo = asked;
  const draw = () => {
    const m = mistakesModel(state, level);
    const withData = m.types.filter((x) => x.pct !== null);
    // Default: the worst type is open (unless the learner closed it or picked another).
    if (open === null && !draw.touched) open = withData[0]?.id ?? null;

    const chip = (value, label, disabled = false) =>
      `<button type="button" class="filter-chip" data-level="${value}" aria-pressed="${level === value}"${disabled ? ' disabled' : ''}>${label}</button>`;

    root.innerHTML = `
      <header class="page-head">
        ${tx('mistakes.title', {}, 'h1')}
        ${m.any ? tx('mistakes.subtitle', { errors: m.errors, answers: m.answers }, 'p', 'class="page-sub"') : ''}
      </header>
      ${m.any ? `
        <div class="filter-chips" role="group">
          ${chip('all', tx('mistakes.all'))}
          ${LEVELS.map((l, i) => chip(l, esc(l), i > currentIdx)).join('')}
        </div>
        <div class="type-list">${m.types.map((x) => typeCard(x, x.id === open)).join('')}</div>`
      : tx('mistakes.empty', {}, 'p', 'class="empty-note"')}`;

    root.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
      level = b.dataset.level;
      draw();
    }));
    root.querySelectorAll('.type-head').forEach((b) => b.addEventListener('click', () => {
      const id = b.closest('[data-type]').dataset.type;
      open = open === id ? null : id;
      draw.touched = true;
      draw();
    }));
    root.querySelectorAll('[data-drill]').forEach((b) => b.addEventListener('click', () => onDrill(b.dataset.drill)));
    if (scrollTo) {
      root.querySelector(`[data-type="${CSS.escape(scrollTo)}"]`)?.scrollIntoView({ block: 'start' });
      scrollTo = null;
    }
  };
  draw();
}

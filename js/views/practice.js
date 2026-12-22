// Üben tab when no session is running, and the end-of-session summary sheet.

import { t, tx, esc } from '../i18n.js';
import { icons } from '../icons.js';
import { openSheet } from './sheet.js';
import { EXTRA_ITEMS } from '../session.js';

/** Start button label for the session card: Start · Weiter · Noch 10 Wörter. */
export function startLabel(s) {
  if (s.pending) return tx('home.continue');
  if (s.done) return tx('home.drill', { n: EXTRA_ITEMS });
  return tx('home.start');
}

export function renderPracticeLanding(root, model, { onStart }) {
  const s = model.session;
  root.innerHTML = `
    <div class="stub">${tx('nav.practice', {}, 'h1')}</div>
    <div class="home-cards">
      <section class="card session-card">
        <div class="row">
          ${tx('home.session', {}, 'h2', 'class="eyebrow"')}
          <div class="minutes">~${s.minutes} ${esc(t('home.minutes'))}</div>
        </div>
        <div class="session-stats">
          <div><div class="num">${s.reviews}</div>${tx('home.reviews', {}, 'div', 'class="lbl"')}</div>
          <div><div class="num">${s.newWords}</div>${tx('home.new', {}, 'div', 'class="lbl"')}</div>
        </div>
        <button type="button" class="btn-primary" data-action="start">${icons.speaker}${startLabel(s)}</button>
      </section>
    </div>`;
  root.querySelector('[data-action="start"]').addEventListener('click', onStart);
}

/** Summary sheet over the finished drill (BRIEF §3). Any way of closing it goes home. */
export function openSummarySheet(sum, { onHome }) {
  const { root, close } = openSheet({
    title: 'summary.title',
    className: 'summary-sheet',
    onClose: onHome,
    body: `
      <section class="card summary-card">
        <div class="summary-big"><span class="big-num">${sum.pct}</span><span class="unit">%</span></div>
        ${tx('summary.accuracy', {}, 'div', 'class="eyebrow"')}
        <dl class="summary-list">
          <div><dt>${sum.firsttry} / ${sum.items}</dt><dd>${tx('summary.firsttry')}</dd></div>
          <div><dt class="${sum.mistakes ? 'wrong' : ''}">${sum.mistakes}</dt><dd>${tx('summary.mistakes')}</dd></div>
        </dl>
        ${tx('summary.streak', { n: sum.streak }, 'div', 'class="summary-streak"')}
        ${sum.levelup ? tx('summary.levelup', { level: sum.levelup }, 'div', 'class="summary-levelup"') : ''}
      </section>
      <button type="button" class="btn-primary" data-action="home">${tx('summary.home')}</button>`,
  });
  const btn = root.querySelector('[data-action="home"]');
  btn.addEventListener('click', () => close());
  btn.focus();
}

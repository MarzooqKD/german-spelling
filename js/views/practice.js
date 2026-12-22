// Üben tab when no session is running, and the end-of-session summary.
// (The full summary sheet with level-up arrives in step 4.)

import { t, tx, esc } from '../i18n.js';
import { icons } from '../icons.js';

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
        <button type="button" class="btn-primary" data-action="start">${icons.speaker}${tx('home.start')}</button>
      </section>
    </div>`;
  root.querySelector('[data-action="start"]').addEventListener('click', onStart);
}

export function renderSummary(root, sum, { onHome }) {
  const pct = sum.items ? Math.round((sum.correct / sum.items) * 100) : 0;
  root.innerHTML = `
    <div class="summary">
      ${tx('summary.title', {}, 'h1')}
      <section class="card summary-card">
        <div class="summary-big"><span class="big-num">${pct}</span><span class="unit">%</span></div>
        ${tx('summary.accuracy', {}, 'div', 'class="eyebrow"')}
        <dl class="summary-list">
          <div><dt>${sum.firsttry} / ${sum.items}</dt><dd>${tx('summary.firsttry')}</dd></div>
          <div><dt class="${sum.mistakes ? 'wrong' : ''}">${sum.mistakes}</dt><dd>${tx('summary.mistakes')}</dd></div>
        </dl>
        ${tx('summary.streak', { n: sum.streak }, 'div', 'class="summary-streak"')}
      </section>
      <button type="button" class="btn-primary" data-action="home">${tx('summary.home')}</button>
    </div>`;
  root.querySelector('[data-action="home"]').addEventListener('click', onHome);
}

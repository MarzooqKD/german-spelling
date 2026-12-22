// Heute — design/Main.html

import { t, tx, gloss, esc } from '../i18n.js';
import { formatLongDate, partOfDay } from '../dates.js';
import { icons } from '../icons.js';
import { startLabel } from './practice.js';

const segsHTML = (segs) =>
  segs.map((s) => (s.wrong ? `<u>${esc(s.text)}</u>` : esc(s.text))).join('');

function sessionCard(s) {
  const stat = (n, key) => `
    <div>
      <div class="num">${n}</div>
      ${tx(key, {}, 'div', 'class="lbl"')}
    </div>`;

  const body = s.done
    ? `<div class="session-done">
         ${tx('home.done', {}, 'strong')}
         <div class="muted">${s.donePct ?? 0} % ${tx('home.correct')}</div>
       </div>`
    : `<div class="session-stats">
         ${stat(s.reviews, 'home.reviews')}
         ${stat(s.newWords, 'home.new')}
         ${stat(s.sentences, 'home.sentences')}
       </div>`;

  const label = startLabel(s);

  return `
    <section class="card session-card">
      <div class="row">
        ${tx('home.session', {}, 'h2', 'class="eyebrow"')}
        ${s.done ? '' : `<div class="minutes" data-gloss="~${s.minutes} ${esc(gloss('home.minutes'))}">~${s.minutes} ${esc(t('home.minutes'))}</div>`}
      </div>
      ${body}
      <button type="button" class="btn-primary" data-action="start">${icons.speaker}${label}</button>
    </section>`;
}

function streakCard(st) {
  return `
    <section class="card small-card">
      ${tx('home.streak', {}, 'h2', 'class="eyebrow"')}
      <div class="num-line"><span class="big-num">${st.days}</span>${tx('home.days', {}, 'span', 'class="unit"')}</div>
      <div class="week" aria-hidden="true">${st.week.map((on) => `<span class="${on ? 'on' : ''}"></span>`).join('')}</div>
    </section>`;
}

function levelCard(l) {
  const width = Math.max(0, Math.min(100, l.pct));
  return `
    <section class="card small-card">
      <div class="row">
        ${tx('home.level', {}, 'h2', 'class="eyebrow"')}
        <span class="badge">${esc(l.level)}</span>
      </div>
      <div class="num-line"><span class="big-num">${l.pct}</span><span class="unit">%</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div>
      ${l.next ? tx('home.level.next', { next: l.next, pct: l.target }, 'div', 'class="level-next"') : ''}
    </section>`;
}

function weakCard(w) {
  if (!w) return '';
  return `
    <a class="card weak-card" href="#/fehler?type=${encodeURIComponent(w.id)}">
      <div class="weak-badge" aria-hidden="true">${esc(w.badge)}</div>
      <div class="weak-text">
        <div class="title">${tx('home.weakspot')}: ${esc(w.name)}</div>
        <div class="sub">${w.pct} % ${tx('home.correct')} · ${w.errors} ${tx('home.errors')} · ${tx('home.drill', { n: 10 })}</div>
      </div>
      ${icons.chevron}
    </a>`;
}

function yesterdayCard(y) {
  if (!y) return '';
  const counts = [];
  if (y.words) counts.push(`${y.words} ${tx('home.words')}`);
  if (y.sentences) counts.push(`${y.sentences} ${tx('home.sentences')}`);
  return `
    <section class="card yesterday-card">
      ${tx('home.yesterday', {}, 'h2', 'class="eyebrow"')}
      <div class="row">
        <span>${counts.join(' · ')}</span>
        <span class="acc ${y.pct >= 80 ? 'right' : 'wrong'}">${y.pct} % ${tx('home.correct')}</span>
      </div>
      ${y.chips.length ? `<div class="chips">${y.chips.map((c) => `<span class="chip-de">${segsHTML(c)}</span>`).join('')}</div>` : ''}
    </section>`;
}

export function renderHome(root, model, { onStart, onSettings }) {
  const greeting = `${t(`home.greeting.${partOfDay(model.now)}`)}${model.name ? `, ${model.name}` : ''}`;

  root.innerHTML = `
    <header class="home-head">
      <div>
        <div class="date">${esc(formatLongDate(model.now))}</div>
        <h1 data-gloss="${esc(gloss(`home.greeting.${partOfDay(model.now)}`))}">${esc(greeting)}</h1>
      </div>
      <button type="button" class="icon-btn" data-action="settings"
        aria-label="${esc(t('nav.settings'))}" data-gloss="${esc(gloss('nav.settings'))}">${icons.gear}</button>
    </header>
    <div class="home-cards">
      ${sessionCard(model.session)}
      <div class="home-pair">
        ${streakCard(model.streak)}
        ${levelCard(model.level)}
      </div>
      ${weakCard(model.weak)}
      ${yesterdayCard(model.yesterday)}
    </div>`;

  root.querySelector('[data-action="start"]').addEventListener('click', onStart);
  root.querySelector('[data-action="settings"]').addEventListener('click', onSettings);
}

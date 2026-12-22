// App shell: boot, hash router, tab bar, day boundary.

import { loadStrings, t, tx, esc } from './i18n.js';
import { loadData } from './data.js';
import { loadState, getState, useTransientState, defaultState, requestPersist } from './store.js';
import { dayKey } from './dates.js';
import { icons } from './icons.js';
import { buildHomeModel } from './stats.js';
import { demoHomeModel } from './demo.js';
import { initSpeech, stopSpeech } from './speech.js';
import { startSession, endSession } from './session.js';
import { renderHome } from './views/home.js';
import { renderStub } from './views/stub.js';
import { renderPracticeLanding, renderSummary } from './views/practice.js';
import { mountDrill, unmountDrill, drillMounted } from './views/drill.js';
import { openSettingsSheet, closeSheet } from './views/settings.js';

const DEMO = new URLSearchParams(location.search).has('demo');

const TABS = [
  { route: 'heute', key: 'nav.today', icon: icons.home },
  { route: 'ueben', key: 'nav.practice', icon: icons.pen },
  { route: 'fehler', key: 'nav.mistakes', icon: icons.mistakes },
  { route: 'woerter', key: 'nav.words', icon: icons.book },
];

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');

let pendingSummary = null;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const route = TABS.some((x) => x.route === path) ? path : 'heute';
  return { route, params: new URLSearchParams(query) };
}

export function navigate(route, params = '') {
  const target = `#/${route}${params ? `?${params}` : ''}`;
  if (location.hash === target) render();
  else location.hash = target;
}

function renderTabbar(active) {
  tabbar.innerHTML = `<div class="tabbar-inner">${TABS.map(
    (tab) => `<a class="tab" href="#/${tab.route}"${tab.route === active ? ' aria-current="page"' : ''}>${tab.icon}${tx(tab.key)}</a>`,
  ).join('')}</div>`;
  tabbar.setAttribute('aria-label', t('app.title'));
  tabbar.hidden = false;
}

const homeModel = () => (DEMO ? demoHomeModel() : buildHomeModel(getState()));

/**
 * Start tap handler. Runs synchronously inside the tap so that iOS allows the first
 * utterance and opens the keyboard (BRIEF §7).
 */
function startPractice() {
  const session = startSession();
  if (!session.entries.length) {
    endSession();
    return;
  }
  closeSheet();
  pendingSummary = null;
  tabbar.hidden = true;
  view.classList.add('is-drill');
  mountDrill(view, { onDone: onDrillDone });
  if (location.hash !== '#/ueben') location.hash = '#/ueben';
}

function onDrillDone(summary) {
  view.classList.remove('is-drill');
  pendingSummary = summary;
  if (summary) render();
  else navigate('heute');
}

function render() {
  closeSheet();
  const { route } = parseHash();

  // A running drill owns the screen; the hash change it caused must not re-render it.
  if (route === 'ueben' && drillMounted()) {
    tabbar.hidden = true;
    return;
  }
  // Navigated away mid-session (e.g. the back gesture): stop it. Answers are saved.
  if (drillMounted()) {
    stopSpeech();
    endSession();
    unmountDrill();
    view.classList.remove('is-drill');
  }

  if (route === 'ueben' && pendingSummary) {
    const sum = pendingSummary;
    tabbar.hidden = true;
    renderSummary(view, sum, {
      onHome: () => { pendingSummary = null; navigate('heute'); },
    });
    window.scrollTo(0, 0);
    return;
  }
  pendingSummary = null;

  renderTabbar(route);
  switch (route) {
    case 'heute':
      renderHome(view, homeModel(), {
        onStart: startPractice,
        onSettings: () => openSettingsSheet({ onChange: render }),
      });
      break;
    case 'ueben':
      renderPracticeLanding(view, homeModel(), { onStart: startPractice });
      break;
    case 'fehler': renderStub(view, 'nav.mistakes'); break;
    case 'woerter': renderStub(view, 'nav.words'); break;
  }
  document.title = t('app.title');
  window.scrollTo(0, 0);
}

// Re-render when the local day changes while the app stays open (midnight, or
// returning to a backgrounded PWA the next morning). Never during a drill.
let renderedDay = dayKey();
function checkDay() {
  const now = dayKey();
  if (now !== renderedDay && !drillMounted()) {
    renderedDay = now;
    render();
  }
}

async function boot() {
  try {
    await loadStrings();
    view.innerHTML = `<p class="muted">${esc(t('common.loading'))}</p>`;
    if (DEMO) useTransientState(defaultState());
    else {
      loadState();
      requestPersist();
    }
    await loadData();
  } catch (err) {
    console.error(err);
    view.textContent = String(err.message ?? err);
    return;
  }
  initSpeech();
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  setInterval(checkDay, 60_000);
  render();
}

boot();

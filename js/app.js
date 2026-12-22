// App shell: boot, hash router, tab bar, day boundary.

import { loadStrings, initGlossary, t, tx, esc } from './i18n.js';
import { scheduleReminder } from './reminder.js';
import { loadData } from './data.js';
import { loadState, getState, useTransientState, defaultState, requestPersist } from './store.js';
import { dayKey } from './dates.js';
import { icons } from './icons.js';
import { buildHomeModel } from './stats.js';
import { demoHomeModel } from './demo.js';
import { initSpeech, stopSpeech } from './speech.js';
import { startSession, startDrillSession, endSession } from './session.js';
import { renderHome } from './views/home.js';
import { renderMistakes } from './views/mistakes.js';
import { renderWords } from './views/words.js';
import { renderPracticeLanding, openSummarySheet } from './views/practice.js';
import { mountDrill, unmountDrill, drillMounted } from './views/drill.js';
import { openSettingsSheet } from './views/settings.js';
import { dropSheet } from './views/sheet.js';

const DEMO = new URLSearchParams(location.search).has('demo');

const TABS = [
  { route: 'heute', key: 'nav.today', icon: icons.home },
  { route: 'ueben', key: 'nav.practice', icon: icons.pen },
  { route: 'fehler', key: 'nav.mistakes', icon: icons.mistakes },
  { route: 'woerter', key: 'nav.words', icon: icons.book },
];

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');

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
function startPractice(drillType = null) {
  const session = typeof drillType === 'string' ? startDrillSession(drillType) : startSession();
  if (!session.entries.length) {
    endSession();
    return;
  }
  dropSheet();
  tabbar.hidden = true;
  view.classList.add('is-drill');
  mountDrill(view, { onDone: onDrillDone });
  if (location.hash !== '#/ueben') location.hash = '#/ueben';
}

function onDrillDone(summary) {
  if (summary) openSummarySheet(summary, { onHome: () => navigate('heute') });
  else navigate('heute');
}

function render() {
  dropSheet();
  view.classList.remove('is-drill');
  const { route, params } = parseHash();

  // A running drill owns the screen; the hash change it caused must not re-render it.
  if (route === 'ueben' && drillMounted()) {
    view.classList.add('is-drill');
    tabbar.hidden = true;
    return;
  }
  // Navigated away mid-session (e.g. the back gesture): stop it. Answers are saved.
  if (drillMounted()) {
    stopSpeech();
    endSession();
    unmountDrill();
  }

  renderTabbar(route);
  switch (route) {
    case 'heute':
      renderHome(view, homeModel(), {
        onStart: () => startPractice(),
        onSettings: () => openSettingsSheet({ onChange: () => { scheduleReminder(); render(); } }),
      });
      break;
    case 'ueben':
      renderPracticeLanding(view, homeModel(), { onStart: () => startPractice() });
      break;
    case 'fehler':
      renderMistakes(view, getState(), { params, onDrill: (id) => startPractice(id) });
      break;
    case 'woerter':
      renderWords(view, getState());
      break;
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
  initGlossary();
  if (!DEMO) scheduleReminder();
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  setInterval(checkDay, 60_000);
  render();
}

// Offline support (BRIEF §1). Not on localhost, so development always sees fresh files.
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('service worker:', err));
}

boot();

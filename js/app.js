// App shell: boot, hash router, tab bar, day boundary.

import { loadStrings, t, tx, esc } from './i18n.js';
import { loadData } from './data.js';
import { loadState, getState, useTransientState, defaultState } from './store.js';
import { dayKey } from './dates.js';
import { icons } from './icons.js';
import { buildHomeModel } from './stats.js';
import { demoHomeModel } from './demo.js';
import { renderHome } from './views/home.js';
import { renderStub, openSettingsSheet, closeSheet } from './views/stub.js';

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
  location.hash = `#/${route}${params ? `?${params}` : ''}`;
}

function renderTabbar(active) {
  tabbar.innerHTML = `<div class="tabbar-inner">${TABS.map(
    (tab) => `<a class="tab" href="#/${tab.route}"${tab.route === active ? ' aria-current="page"' : ''}>${tab.icon}${tx(tab.key)}</a>`,
  ).join('')}</div>`;
  tabbar.setAttribute('aria-label', t('app.title'));
  tabbar.hidden = false;
}

function render() {
  closeSheet();
  const { route } = parseHash();
  renderTabbar(route);
  switch (route) {
    case 'heute': {
      const model = DEMO ? demoHomeModel() : buildHomeModel(getState());
      renderHome(view, model, {
        onStart: () => navigate('ueben'),
        onSettings: openSettingsSheet,
      });
      break;
    }
    case 'ueben': renderStub(view, 'nav.practice'); break;
    case 'fehler': renderStub(view, 'nav.mistakes'); break;
    case 'woerter': renderStub(view, 'nav.words'); break;
  }
  document.title = t('app.title');
  window.scrollTo(0, 0);
}

// Re-render when the local day changes while the app stays open (midnight, or
// returning to a backgrounded PWA the next morning).
let renderedDay = dayKey();
function checkDay() {
  const now = dayKey();
  if (now !== renderedDay) {
    renderedDay = now;
    render();
  }
}

async function boot() {
  try {
    await loadStrings();
    view.innerHTML = `<p class="muted">${esc(t('common.loading'))}</p>`;
    if (DEMO) useTransientState(defaultState());
    else loadState();
    await loadData();
  } catch (err) {
    console.error(err);
    view.textContent = String(err.message ?? err);
    return;
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  setInterval(checkDay, 60_000);
  render();
}

boot();

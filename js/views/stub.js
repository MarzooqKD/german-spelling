// Placeholder views for tabs that arrive in later build steps (Üben: 2, Fehler/Wörter: 5,
// Einstellungen: 6). Title only — no invented strings.

import { t, tx, esc, gloss } from '../i18n.js';
import { icons } from '../icons.js';

export function renderStub(root, titleKey) {
  root.innerHTML = `<div class="stub">${tx(titleKey, {}, 'h1')}</div>`;
}

let sheetCleanup = null;

export function openSettingsSheet() {
  const host = document.getElementById('sheet-root');
  host.innerHTML = `
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet-head">
          <h2 id="sheet-title" data-gloss="${esc(gloss('settings.title'))}">${esc(t('settings.title'))}</h2>
          <button type="button" class="icon-btn" data-close aria-label="${esc(t('common.close'))}">${icons.close}</button>
        </div>
      </div>
    </div>`;
  const backdrop = host.querySelector('.sheet-backdrop');
  const closeBtn = host.querySelector('[data-close]');
  const close = () => {
    host.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    sheetCleanup = null;
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  sheetCleanup = close;
  closeBtn.focus();
}

export function closeSheet() {
  sheetCleanup?.();
}

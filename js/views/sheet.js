// Bottom sheet in #sheet-root, used by Einstellungen and the session summary.

import { t, esc, gloss } from '../i18n.js';
import { icons } from '../icons.js';

let closeCurrent = null;

/**
 * Open a sheet. `title` is a string key; `body` is HTML. The sheet closes on ✕,
 * Escape or a tap on the backdrop, and then calls `onClose`.
 * Returns { root, close }.
 */
export function openSheet({ title, body, className = '', onClose }) {
  closeSheet();
  const host = document.getElementById('sheet-root');
  host.innerHTML = `
    <div class="sheet-backdrop">
      <div class="sheet ${className}" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet-head">
          <h2 id="sheet-title" data-gloss="${esc(gloss(title))}">${esc(t(title))}</h2>
          <button type="button" class="icon-btn" data-close aria-label="${esc(t('common.close'))}">${icons.close}</button>
        </div>
        ${body}
      </div>
    </div>`;
  const root = host.querySelector('.sheet');
  const backdrop = host.querySelector('.sheet-backdrop');

  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close(silent = false) {
    if (closeCurrent !== close) return;
    closeCurrent = null;
    host.innerHTML = '';
    document.removeEventListener('keydown', onKey);
    if (silent !== true) onClose?.();
  }
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  host.querySelector('[data-close]').addEventListener('click', () => close());
  document.addEventListener('keydown', onKey);
  closeCurrent = close;
  return { root, close };
}

/** Close whatever sheet is open (its onClose still runs). */
export function closeSheet() {
  closeCurrent?.();
}

/** Close without running onClose — used when the router is already moving on. */
export function dropSheet() {
  closeCurrent?.(true);
}

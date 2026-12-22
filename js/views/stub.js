// Placeholder views for tabs that arrive in later build steps (Fehler/Wörter: step 5).
// Title only — no invented strings.

import { tx } from '../i18n.js';

export function renderStub(root, titleKey) {
  root.innerHTML = `<div class="stub">${tx(titleKey, {}, 'h1')}</div>`;
}

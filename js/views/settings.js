// Einstellungen sheet: progress export / import / reset and the tips.
// Voice, rates, counts, level and reminder arrive in step 6.

import { t, tx, gloss } from '../i18n.js';
import { openSheet } from './sheet.js';
import { exportFile, parseImport, replaceState, resetState } from '../store.js';

export function openSettingsSheet({ onChange }) {
  const { root, close } = openSheet({
    title: 'settings.title',
    body: `
        <section class="card settings-group">
          <button type="button" class="settings-row" data-action="export">${tx('settings.export')}</button>
          <button type="button" class="settings-row" data-action="import">${tx('settings.import')}</button>
          <button type="button" class="settings-row danger" data-action="reset">${tx('settings.reset')}</button>
          <input type="file" accept="application/json,.json" data-el="file" hidden>
        </section>
        <p class="settings-msg" data-el="msg" role="status" hidden></p>

        ${tx('settings.autocorrect', {}, 'p', 'class="settings-note"')}
        ${tx('settings.install', {}, 'p', 'class="settings-note"')}`,
  });

  const q = (sel) => root.querySelector(sel);
  const fileInput = q('[data-el="file"]');
  const msg = q('[data-el="msg"]');

  const showMsg = (key, cls = '') => {
    msg.textContent = t(key);
    msg.dataset.gloss = gloss(key);
    msg.className = `settings-msg ${cls}`;
    msg.hidden = false;
  };

  // Export: the share sheet on iOS (→ "In Dateien sichern"), a plain download elsewhere.
  // Built synchronously so the share call stays inside the tap.
  q('[data-action="export"]').addEventListener('click', () => {
    const file = exportFile();
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch((err) => {
        if (err.name !== 'AbortError') { console.error(err); download(file); }
      });
    } else {
      download(file);
    }
  });

  q('[data-action="import"]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    let next;
    try {
      next = parseImport(await f.text());
    } catch (err) {
      console.warn('import rejected:', err.message);
      showMsg('settings.import.invalid', 'wrong');
      return;
    }
    if (!confirm(t('settings.import.confirm'))) return;
    replaceState(next);
    close();
    onChange();
  });

  q('[data-action="reset"]').addEventListener('click', () => {
    if (!confirm(t('settings.reset.confirm'))) return;
    resetState();
    close();
    onChange();
  });

  q('[data-close]').focus();
}

function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

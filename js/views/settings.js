// Einstellungen sheet. Step 2: progress export / import / reset and the tips.
// Voice, rates, counts, level and reminder arrive in step 6.

import { t, tx, esc, gloss } from '../i18n.js';
import { icons } from '../icons.js';
import { exportFile, parseImport, replaceState, resetState } from '../store.js';

let sheetCleanup = null;

export function openSettingsSheet({ onChange }) {
  closeSheet();
  const host = document.getElementById('sheet-root');
  host.innerHTML = `
    <div class="sheet-backdrop">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class="sheet-head">
          <h2 id="sheet-title" data-gloss="${esc(gloss('settings.title'))}">${esc(t('settings.title'))}</h2>
          <button type="button" class="icon-btn" data-close aria-label="${esc(t('common.close'))}">${icons.close}</button>
        </div>

        <section class="card settings-group">
          <button type="button" class="settings-row" data-action="export">${tx('settings.export')}</button>
          <button type="button" class="settings-row" data-action="import">${tx('settings.import')}</button>
          <button type="button" class="settings-row danger" data-action="reset">${tx('settings.reset')}</button>
          <input type="file" accept="application/json,.json" data-el="file" hidden>
        </section>
        <p class="settings-msg" data-el="msg" role="status" hidden></p>

        ${tx('settings.autocorrect', {}, 'p', 'class="settings-note"')}
        ${tx('settings.install', {}, 'p', 'class="settings-note"')}
      </div>
    </div>`;

  const q = (sel) => host.querySelector(sel);
  const backdrop = q('.sheet-backdrop');
  const closeBtn = q('[data-close]');
  const fileInput = q('[data-el="file"]');
  const msg = q('[data-el="msg"]');

  const showMsg = (key, cls = '') => {
    msg.textContent = t(key);
    msg.dataset.gloss = gloss(key);
    msg.className = `settings-msg ${cls}`;
    msg.hidden = false;
  };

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

  closeBtn.focus();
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

export function closeSheet() {
  sheetCleanup?.();
}

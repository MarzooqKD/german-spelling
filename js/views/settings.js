// Einstellungen sheet (BRIEF §3): voice, speech rates, daily amounts, level, reminder,
// progress export / import / reset, and the tips.

import { t, tx, esc, gloss } from '../i18n.js';
import { openSheet } from './sheet.js';
import { data } from '../data.js';
import { getState, saveState, exportFile, parseImport, replaceState, resetState } from '../store.js';
import { LEVELS, newWordsPerDay } from '../srs.js';
import { germanVoices, noGermanVoice, onVoicesChanged, speakParts } from '../speech.js';
import { reminderSupported, enableReminder, disableReminder } from '../reminder.js';

const NEW_WORD_CHOICES = [0, 3, 4, 5, 6, 8, 10, 12, 15];
const SENTENCE_CHOICES = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_REMINDER = '18:00';

const label = (key, forId) => `<label class="set-label" for="${forId}" data-gloss="${esc(gloss(key))}">${esc(t(key))}</label>`;
const options = (values, current, fmt = String) =>
  values.map((v) => `<option value="${esc(v)}"${String(v) === String(current) ? ' selected' : ''}>${esc(fmt(v))}</option>`).join('');
const rateText = (r) => `${Number(r).toFixed(2).replace('.', ',')}×`;

function voiceOptions(current) {
  const vs = germanVoices();
  return vs.map((v) => `<option value="${esc(v.voiceURI)}"${v.voiceURI === current ? ' selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
}

export function openSettingsSheet({ onChange }) {
  const state = getState();
  const s = state.settings;
  const newWords = newWordsPerDay(state);
  const newWordChoices = [...new Set([...NEW_WORD_CHOICES, newWords])].sort((a, b) => a - b);
  const remindable = reminderSupported();

  const { root, close } = openSheet({
    title: 'settings.title',
    onClose: onChange,
    body: `
      <section class="card settings-group">
        <div class="set-row set-col">
          ${label('settings.voice', 'set-voice')}
          <p class="settings-note wrong" data-el="voice-none" hidden>${tx('settings.voice.none')}</p>
          <select id="set-voice" data-el="voice"></select>
          <button type="button" class="settings-row inline" data-action="test">${tx('settings.voice.test')}</button>
        </div>
        <div class="set-row set-col">
          <div class="set-line">${label('settings.speed', 'set-rate')}<output data-el="rate-out">${rateText(s.rate)}</output></div>
          <input id="set-rate" type="range" min="0.7" max="1.1" step="0.05" value="${s.rate}" data-el="rate">
        </div>
        <div class="set-row set-col">
          <div class="set-line">${label('settings.speed.slow', 'set-slow')}<output data-el="slow-out">${rateText(s.slowRate)}</output></div>
          <input id="set-slow" type="range" min="0.4" max="0.8" step="0.05" value="${s.slowRate}" data-el="slow">
        </div>
      </section>

      <section class="card settings-group">
        <div class="set-row">
          ${label('settings.newwords', 'set-new')}
          <select id="set-new" data-el="new">${options(newWordChoices, newWords)}</select>
        </div>
        <div class="set-row">
          ${label('settings.sentences', 'set-sent')}
          <select id="set-sent" data-el="sent">${options(SENTENCE_CHOICES, s.sentences)}</select>
        </div>
        <div class="set-row set-col">
          ${label('settings.level', 'set-mode')}
          <select id="set-mode" data-el="mode">
            <option value="auto"${s.levelMode !== 'manual' ? ' selected' : ''}>${esc(t('settings.level.auto'))}</option>
            <option value="manual"${s.levelMode === 'manual' ? ' selected' : ''}>${esc(t('settings.level.manual'))}</option>
          </select>
          <select data-el="level" aria-label="${esc(t('settings.level'))}"${s.levelMode === 'manual' ? '' : ' hidden'}>${options(LEVELS, state.level)}</select>
        </div>
      </section>

      <section class="card settings-group">
        <div class="set-row">
          <label class="set-label" for="set-remind" data-gloss="${esc(gloss('settings.reminder'))}">${esc(t('settings.reminder'))}</label>
          <input id="set-remind" type="checkbox" class="switch" data-el="remind"${s.reminder ? ' checked' : ''}${remindable ? '' : ' disabled'}>
        </div>
        <div class="set-row" data-el="time-row"${s.reminder ? '' : ' hidden'}>
          ${label('settings.reminder.time', 'set-time')}
          <input id="set-time" type="time" data-el="time" value="${esc(s.reminder ?? DEFAULT_REMINDER)}">
        </div>
        ${remindable ? '' : tx('settings.reminder.unsupported', {}, 'p', 'class="settings-note set-pad"')}
      </section>

      ${tx('settings.autocorrect', {}, 'p', 'class="settings-note"')}

      <section class="card settings-group">
        <button type="button" class="settings-row" data-action="export">${tx('settings.export')}</button>
        <button type="button" class="settings-row" data-action="import">${tx('settings.import')}</button>
        <button type="button" class="settings-row danger" data-action="reset">${tx('settings.reset')}</button>
        <input type="file" accept="application/json,.json" data-el="file" hidden>
      </section>
      <p class="settings-msg" data-el="msg" role="status" hidden></p>

      ${tx('settings.glossary', {}, 'p', 'class="settings-note"')}
      ${tx('settings.install', {}, 'p', 'class="settings-note"')}`,
  });

  const els = {};
  root.querySelectorAll('[data-el]').forEach((el) => { els[el.dataset.el] = el; });
  const save = () => saveState();

  const showMsg = (key, cls = '') => {
    els.msg.textContent = t(key);
    els.msg.dataset.gloss = gloss(key);
    els.msg.className = `settings-msg ${cls}`;
    els.msg.hidden = false;
  };

  // ----- voice
  const fillVoices = () => {
    els.voice.innerHTML = voiceOptions(s.voice);
    els.voice.hidden = germanVoices().length === 0;
    els['voice-none'].hidden = !noGermanVoice();
  };
  fillVoices();
  const offVoices = onVoicesChanged(fillVoices);
  els.voice.addEventListener('change', () => { s.voice = els.voice.value || null; save(); });
  root.querySelector('[data-action="test"]').addEventListener('click', () => {
    speakParts([data.sentences[0]?.de ?? 'Guten Morgen.']);
  });

  // ----- rates
  const bindRate = (el, out, keyName) => {
    el.addEventListener('input', () => { out.textContent = rateText(el.value); });
    el.addEventListener('change', () => { s[keyName] = Number(el.value); save(); });
  };
  bindRate(els.rate, els['rate-out'], 'rate');
  bindRate(els.slow, els['slow-out'], 'slowRate');

  // ----- daily amounts and level
  els.new.addEventListener('change', () => { s.newWords = Number(els.new.value); save(); });
  els.sent.addEventListener('change', () => { s.sentences = Number(els.sent.value); save(); });
  els.mode.addEventListener('change', () => {
    s.levelMode = els.mode.value;
    els.level.hidden = s.levelMode !== 'manual';
    save();
  });
  els.level.addEventListener('change', () => { state.level = els.level.value; save(); });

  // ----- reminder (permission prompt must come from the tap itself)
  els.remind.addEventListener('change', async () => {
    if (els.remind.checked) {
      const ok = await enableReminder(els.time.value || DEFAULT_REMINDER);
      els.remind.checked = ok;
      els['time-row'].hidden = !ok;
    } else {
      disableReminder();
      els['time-row'].hidden = true;
    }
  });
  els.time.addEventListener('change', () => { if (els.remind.checked && els.time.value) enableReminder(els.time.value); });

  // ----- progress
  // Export: the share sheet on iOS (→ "In Dateien sichern"), a plain download elsewhere.
  // Built synchronously so the share call stays inside the tap.
  root.querySelector('[data-action="export"]').addEventListener('click', () => {
    const file = exportFile();
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch((err) => {
        if (err.name !== 'AbortError') { console.error(err); download(file); }
      });
    } else {
      download(file);
    }
  });

  root.querySelector('[data-action="import"]').addEventListener('click', () => els.file.click());
  els.file.addEventListener('change', async () => {
    const f = els.file.files?.[0];
    els.file.value = '';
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
  });

  root.querySelector('[data-action="reset"]').addEventListener('click', () => {
    if (!confirm(t('settings.reset.confirm'))) return;
    resetState();
    close();
  });

  // Stop listening for voices once the sheet is gone.
  const obs = new MutationObserver(() => { if (!root.isConnected) { offVoices(); obs.disconnect(); } });
  obs.observe(document.getElementById('sheet-root'), { childList: true });

  root.querySelector('[data-close]').focus();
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

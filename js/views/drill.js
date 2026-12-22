// Üben — design/Drill.html, and the Korrektur panel from design/Feedback.html.
//
// iOS rules this file is built around:
// - The first utterance and the keyboard both need a user gesture, so mountDrill() runs
//   synchronously inside the Start tap and focuses the input there.
// - The same <input> is reused for every item and never removed or hidden with
//   display:none: that would close the keyboard. While the Korrektur panel shows, the
//   input stays focused but invisible, so the keyboard stays up as in the mockup, and
//   typing a letter goes straight into "Nochmal tippen".
// - Buttons call preventDefault on pointerdown so tapping them doesn't blur the input.
//
// Modes (data-mode on .drill):
//   type    — listening and typing
//   panel   — wrong answer: Korrektur panel with Nochmal hören / Nochmal tippen
//   retype  — typing again, the correct answer shown above the input
//   given   — third miss: Korrektur panel with Weiter; the item is marked wrong
//   right   — green flash before the next item

import { t, tx, esc, gloss } from '../i18n.js';
import { icons } from '../icons.js';
import { data, isSentenceId } from '../data.js';
import { TYPE_BADGE } from '../stats.js';
import { speakItem, stopSpeech, noGermanVoice, onVoicesChanged } from '../speech.js';
import {
  activeSession, currentEntry, currentItem, submitAnswer, closeEntry, advance, endSession,
} from '../session.js';

const LONG_PRESS_MS = 400;
const RIGHT_FLASH_MS = 500;
const MEANING_AFTER = 2;
const GIVE_UP_AFTER = 3;
const KIND_KEY = { review: 'drill.review', new: 'drill.new', sentence: 'drill.sentence', drill: 'drill.weakspot' };
const SHORT_SCREEN = 600; // px of visible height; below this the keyboard is up on a phone

let mounted = null; // { root, cleanup }

export function drillMounted() {
  return !!mounted && !!activeSession();
}

const keepFocus = (el) => el.addEventListener('pointerdown', (e) => e.preventDefault());

/** Characters with marks → HTML. `gaps` are indices before which letters are missing. */
function markedHTML(text, marks, cls, gaps = []) {
  const chars = [...text];
  const gapSet = new Set(gaps);
  let out = '';
  for (let i = 0; i <= chars.length; i++) {
    if (gapSet.has(i)) out += `<span class="${cls} gap" aria-hidden="true"></span>`;
    if (i === chars.length) break;
    const c = esc(chars[i]);
    out += marks?.[i] ? `<span class="${cls}">${c}</span>` : c;
  }
  return out;
}

function shellHTML() {
  const key = (ch) => `<button type="button" class="key de" data-insert="${ch}">${ch}</button>`;
  return `
  <div class="drill" data-mode="type">
    <div class="drill-top">
      <button type="button" class="icon-btn" data-el="quit"
        aria-label="${esc(t('drill.quit'))}" data-gloss="${esc(gloss('drill.quit'))}">${icons.close}</button>
      <div class="strip" data-el="strip" aria-hidden="true"></div>
      <span class="badge" data-el="level"></span>
    </div>
    <div class="drill-meta">
      <span data-el="meta-left"></span>
      <span data-el="meta-right"></span>
    </div>

    <div class="drill-stage">
      <button type="button" class="speaker" data-el="speaker">${icons.speaker}</button>
      <div class="hints">
        ${tx('drill.tap.repeat', {}, 'div', 'class="hint-main"')}
        ${tx('drill.hold.slow', {}, 'div', 'class="hint-sub"')}
      </div>
      <div class="pill" data-el="meaning"></div>
      <p class="voice-none" data-el="voice-none" hidden>${tx('settings.voice.none')}</p>
    </div>

    <form class="drill-answer" data-el="form" autocomplete="off">
      <div class="korrektur" data-el="panel" aria-live="polite">
        <div class="k-diff card">
          <div class="k-row k-typed">
            ${tx('feedback.typed', {}, 'div', 'class="eyebrow"')}
            <div class="de k-text" data-el="typed"></div>
          </div>
          <div class="k-row k-correct">
            ${tx('feedback.correct', {}, 'div', 'class="eyebrow"')}
            <div class="de k-text" data-el="expected"></div>
          </div>
        </div>
        <div class="k-type" data-el="type"></div>
        <div class="k-actions">
          <button type="button" class="btn-secondary" data-el="listen">${tx('feedback.listen')}</button>
          <button type="button" class="btn-primary" data-el="retype">${tx('feedback.retype')}</button>
          <button type="button" class="btn-primary" data-el="next">${tx('feedback.next')}</button>
        </div>
      </div>

      <div class="k-ref" data-el="ref">
        ${tx('feedback.correct', {}, 'span', 'class="eyebrow"')}
        <span class="de" data-el="ref-text"></span>
      </div>
      <div class="answer-head">
        ${tx('drill.answer', {}, 'label', 'for="answer" class="eyebrow"')}
        <span class="status" data-el="status" aria-live="polite"></span>
      </div>
      <div class="answer-box" data-el="box">
        <input id="answer" data-el="input" type="text" autocomplete="off" autocorrect="off"
          autocapitalize="off" spellcheck="false" lang="de" enterkeyhint="go">
      </div>
      <div class="keys" data-el="keys">
        ${key('ä')}${key('ö')}${key('ü')}${key('ß')}
        <button type="button" class="key key-case" data-case
          aria-label="${esc(t('drill.capitalise'))}" data-gloss="${esc(gloss('drill.capitalise'))}">Aa</button>
        <button type="submit" class="key key-check" data-gloss="${esc(gloss('drill.check'))}">${esc(t('drill.check'))}</button>
      </div>
    </form>
  </div>`;
}

/**
 * Render the drill for the active session. Call synchronously from the Start tap.
 * `onDone(summary|null)` runs when the session ends (summary) or is quit (null).
 * On finish the drill stays on screen, frozen, under the summary sheet.
 */
export function mountDrill(root, { onDone }) {
  unmountDrill();
  root.innerHTML = shellHTML();
  const els = {};
  root.querySelectorAll('[data-el]').forEach((el) => { els[el.dataset.el] = el; });
  const drill = root.querySelector('.drill');
  const { input, form, speaker } = els;

  let mode = 'type';
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  const setMode = (m) => { mode = m; drill.dataset.mode = m; };
  const typing = () => mode === 'type' || mode === 'retype';

  // ----- viewport: keep the layout inside the visible area when the keyboard is up
  const vv = window.visualViewport;
  const fit = () => {
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    root.style.setProperty('--vv-h', `${h}px`);
    root.style.setProperty('--vv-top', `${top}px`);
    drill.toggleAttribute('data-short', h < SHORT_SCREEN);
  };
  fit();
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);

  // ----- voice warning
  const updateVoice = () => { els['voice-none'].hidden = !noGermanVoice(); };
  updateVoice();
  const offVoices = onVoicesChanged(updateVoice);
  later(updateVoice, 1600);

  // ----- speaker: tap = repeat, long-press = slow
  let pressTimer = null;
  let longFired = false;
  const play = (slow) => { const item = currentItem(); if (item) speakItem(item, { slow }); };
  speaker.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    longFired = false;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { longFired = true; play(true); }, LONG_PRESS_MS);
  });
  const cancelPress = () => clearTimeout(pressTimer);
  speaker.addEventListener('pointerup', () => { cancelPress(); if (!longFired) play(false); });
  speaker.addEventListener('pointerleave', cancelPress);
  speaker.addEventListener('pointercancel', cancelPress);
  speaker.addEventListener('contextmenu', (e) => e.preventDefault());
  speaker.addEventListener('click', (e) => { if (e.detail === 0) play(false); }); // keyboard activation

  // ----- special keys
  root.querySelectorAll('.key, .k-actions button').forEach(keepFocus);
  root.querySelectorAll('[data-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!typing()) return;
      const s = input.selectionStart ?? input.value.length;
      const e = input.selectionEnd ?? s;
      input.setRangeText(btn.dataset.insert, s, e, 'end');
      input.focus();
      onInput();
    });
  });
  root.querySelector('[data-case]').addEventListener('click', () => {
    if (!typing()) return;
    const p = input.selectionStart ?? input.value.length;
    if (p > 0) {
      const c = input.value[p - 1];
      const flipped = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
      if (flipped.length === 1 && flipped !== c) input.setRangeText(flipped, p - 1, p, 'end');
    }
    input.focus();
    onInput();
  });

  // ----- typing state
  const setStatus = (key, cls) => {
    els.status.textContent = key ? t(key) : '';
    els.status.dataset.gloss = key ? gloss(key) : '';
    els.status.className = `status ${cls ?? ''}`;
  };
  function onInput() {
    // Typing while the panel shows = "Nochmal tippen", keeping what was typed.
    if (mode === 'panel' && input.value) startRetype({ keep: true });
  }
  input.addEventListener('input', onInput);

  // ----- per-item view
  function renderStrip() {
    const s = activeSession();
    els.strip.innerHTML = s.entries
      .map((e, i) => {
        const cls = i === s.index && e.result === null ? 'now' : e.result === null ? '' : e.firstOk ? 'ok' : 'bad';
        return `<span class="${cls}"></span>`;
      })
      .join('');
  }

  function showItem({ speak = true } = {}) {
    const s = activeSession();
    const e = currentEntry();
    const item = currentItem();
    renderStrip();
    els.level.textContent = item.level;
    const sentence = isSentenceId(item.id);
    const kindKey = KIND_KEY[e.kind] ?? 'drill.review';
    const of = { i: s.index + 1, n: s.entries.length };
    els['meta-left'].textContent = `${t('drill.of', of)} · ${t(kindKey)}`;
    els['meta-left'].dataset.gloss = `${gloss('drill.of', of)} · ${gloss(kindKey)}`;
    // "Satz" already sits on the left for the sentence block; don't say it twice.
    const posKey = item.pos === 'noun' ? 'drill.noun'
      : sentence ? (e.kind === 'sentence' ? null : 'drill.sentence') : 'drill.word';
    els['meta-right'].textContent = posKey ? t(posKey) : '';
    els['meta-right'].dataset.gloss = posKey ? gloss(posKey) : '';
    speaker.setAttribute('aria-label', t(sentence ? 'drill.play.sentence' : 'drill.play'));
    drill.toggleAttribute('data-sentence', sentence);

    renderMeaning();
    input.value = '';
    input.placeholder = item.pos === 'noun' && item.plural ? t('drill.noun.template') : '';
    els.box.classList.remove('is-wrong', 'is-right');
    setStatus(null);
    setMode('type');

    if (speak) play(false);
  }

  function renderMeaning() {
    const e = currentEntry();
    const item = currentItem();
    const m = els.meaning;
    // Sentences never show English (BRIEF §3); drill-only items may have none.
    if (isSentenceId(item.id) || !item.en) {
      m.hidden = true;
      drill.removeAttribute('data-meaning');
      return;
    }
    m.hidden = false;
    drill.toggleAttribute('data-meaning', e.tries >= MEANING_AFTER);
    if (e.tries >= MEANING_AFTER) {
      m.innerHTML = `<span>${tx('drill.meaning', {}, 'span', 'class="muted"')}: ${esc(item.en)}</span>`;
      m.classList.add('shown');
    } else {
      m.innerHTML = `${icons.info}${tx('drill.meaning.hint', {}, 'span', 'class="muted"')}`;
      m.classList.remove('shown');
    }
  }

  // ----- Korrektur panel
  function renderPanel(r) {
    els.typed.innerHTML = markedHTML(r.typed, r.marks.typed, 'bad', r.marks.gaps);
    els.expected.innerHTML = markedHTML(r.expected, r.marks.expected, 'fix');

    const drillType = r.type && data.drillById.get(r.type);
    const nth = r.nth <= 1 ? t('feedback.first') : t('feedback.nth', { n: r.nth });
    const nthGloss = r.nth <= 1 ? gloss('feedback.first') : gloss('feedback.nth', { n: r.nth });
    if (drillType) {
      els.type.innerHTML = `
        <div class="k-badge de" aria-hidden="true">${esc(TYPE_BADGE[r.type] ?? '')}</div>
        <div class="k-type-text">
          <div class="k-type-name">${esc(drillType.name)}</div>
          <div class="k-type-rule">${esc(drillType.rule_de)}</div>
          <div class="k-type-nth" data-gloss="${esc(nthGloss)}">${esc(nth)}</div>
        </div>`;
    } else {
      els.type.innerHTML = `
        <div class="k-type-text">
          ${tx('feedback.wrong', {}, 'div', 'class="k-type-name"')}
          <div class="k-type-nth" data-gloss="${esc(nthGloss)}">${esc(nth)}</div>
        </div>`;
    }
    els['ref-text'].innerHTML = markedHTML(r.expected, r.marks.expected, 'fix');
  }

  function startRetype({ keep = false } = {}) {
    if (mode !== 'panel') return;
    if (!keep) input.value = '';
    els.box.classList.remove('is-wrong');
    setStatus(null);
    setMode('retype');
    input.focus();
  }

  function next() {
    if (advance()) {
      showItem();
      input.focus();
    } else {
      finish();
    }
  }

  // ----- submit (Enter or Prüfen)
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (mode === 'panel') { startRetype(); return; }
    if (mode === 'given') { next(); return; }
    if (!typing()) return;
    const typed = input.value;
    if (!typed.trim()) return;
    const r = submitAnswer(typed);

    if (r.ok) {
      closeEntry('right');
      setMode('right');
      els.box.classList.add('is-right');
      setStatus('feedback.correct.short', 'right');
      renderStrip();
      later(next, RIGHT_FLASH_MS);
      return;
    }

    renderPanel(r);
    renderMeaning();
    input.value = ''; // a keystroke now starts the retype with a clean field
    if (currentEntry().tries >= GIVE_UP_AFTER) {
      closeEntry('wrong');
      setMode('given');
      renderStrip();
    } else {
      setMode('panel');
    }
  });

  els.listen.addEventListener('click', () => { play(false); input.focus(); });
  els.retype.addEventListener('click', () => startRetype());
  els.next.addEventListener('click', () => { if (mode === 'given') next(); });

  // ----- quit
  els.quit.addEventListener('click', () => {
    if (!confirm(t('drill.quit.confirm'))) return;
    stopSpeech();
    endSession();
    unmountDrill();
    onDone(null);
  });

  function finish() {
    stopSpeech();
    const summary = activeSession().summary;
    renderStrip();
    setMode('done');
    input.blur(); // drop the keyboard for the summary sheet
    endSession();
    unmountDrill();
    onDone(summary);
  }

  mounted = {
    root,
    cleanup() {
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      offVoices();
      clearTimeout(pressTimer);
      for (const id of timers) clearTimeout(id);
      timers.clear();
    },
  };

  showItem({ speak: true });
  input.focus();
}

export function unmountDrill() {
  if (!mounted) return;
  mounted.cleanup();
  mounted = null;
}

// Üben — design/Drill.html. Words only, exact-match checking (build step 2).
// The Korrektur panel (Feedback.html) replaces the interim wrong-answer handling in step 4.
//
// iOS rules this file is built around:
// - The first utterance and the keyboard both need a user gesture, so mountDrill() runs
//   synchronously inside the Start tap and focuses the input there.
// - The same <input> is reused for every item: replacing it would close the keyboard.
// - Buttons call preventDefault on pointerdown so tapping them doesn't blur the input.

import { t, tx, esc, gloss } from '../i18n.js';
import { icons } from '../icons.js';
import { isCorrect } from '../checker.js';
import { speakItem, stopSpeech, noGermanVoice, onVoicesChanged } from '../speech.js';
import {
  activeSession, currentEntry, currentItem, recordAttempt, closeEntry, advance, endSession, expectedAnswer,
} from '../session.js';

const LONG_PRESS_MS = 400;
const RIGHT_FLASH_MS = 500;
const MEANING_AFTER = 2;
const GIVE_UP_AFTER = 3;

let mounted = null; // { root, els, cleanup }

export function drillMounted() {
  return !!mounted && !!activeSession();
}

const keepFocus = (el) => el.addEventListener('pointerdown', (e) => e.preventDefault());

function shellHTML() {
  const key = (ch) => `<button type="button" class="key de" data-insert="${ch}">${ch}</button>`;
  return `
  <div class="drill">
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
      <div class="answer-head">
        ${tx('drill.answer', {}, 'label', 'for="answer" class="eyebrow"')}
        <span class="status" data-el="status" aria-live="polite"></span>
      </div>
      <div class="answer-box" data-el="box">
        <input id="answer" data-el="input" type="text" autocomplete="off" autocorrect="off"
          autocapitalize="off" spellcheck="false" lang="de" enterkeyhint="go">
      </div>
      <div class="reveal" data-el="reveal" hidden>
        <div class="reveal-text">
          ${tx('feedback.correct', {}, 'div', 'class="eyebrow"')}
          <div class="de reveal-answer" data-el="reveal-answer"></div>
        </div>
        <button type="button" class="btn-primary btn-next" data-el="next">${tx('feedback.next')}</button>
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
 * `onDone(summary|null)` runs when the session ends or is quit.
 */
export function mountDrill(root, { onDone }) {
  unmountDrill();
  root.innerHTML = shellHTML();
  const els = {};
  root.querySelectorAll('[data-el]').forEach((el) => { els[el.dataset.el] = el; });
  const { input, form, speaker } = els;

  let busy = false;          // during the green flash
  let given = false;         // item given up (reveal shown)

  // ----- viewport: keep the layout inside the visible area when the keyboard is up
  const vv = window.visualViewport;
  const fit = () => {
    const h = vv ? vv.height : window.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    root.style.setProperty('--vv-h', `${h}px`);
    root.style.setProperty('--vv-top', `${top}px`);
  };
  fit();
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);

  // ----- voice warning
  const updateVoice = () => { els['voice-none'].hidden = !noGermanVoice(); };
  updateVoice();
  const offVoices = onVoicesChanged(updateVoice);
  const voiceTimer = setTimeout(updateVoice, 1600);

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
  root.querySelectorAll('.key, [data-el="next"]').forEach(keepFocus);
  root.querySelectorAll('[data-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (busy || given) return;
      const s = input.selectionStart ?? input.value.length;
      const e = input.selectionEnd ?? s;
      input.setRangeText(btn.dataset.insert, s, e, 'end');
      input.focus();
      onInput();
    });
  });
  root.querySelector('[data-case]').addEventListener('click', () => {
    if (busy || given) return;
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
    if (els.box.classList.contains('is-wrong')) {
      els.box.classList.remove('is-wrong');
      setStatus(null);
    }
  }
  input.addEventListener('input', onInput);

  // ----- per-item view
  function renderStrip() {
    const s = activeSession();
    els.strip.innerHTML = s.entries
      .map((e, i) => {
        const cls = i === s.index ? 'now' : e.result === null ? '' : e.firstOk ? 'ok' : 'bad';
        return `<span class="${cls}"></span>`;
      })
      .join('');
  }

  function showItem({ speak = true } = {}) {
    const s = activeSession();
    const e = currentEntry();
    const item = currentItem();
    given = false;
    busy = false;

    renderStrip();
    els.level.textContent = item.level;
    const kindKey = e.kind === 'review' ? 'drill.review' : 'drill.new';
    els['meta-left'].textContent = `${t('drill.of', { i: s.index + 1, n: s.entries.length })} · ${t(kindKey)}`;
    els['meta-left'].dataset.gloss = `${gloss('drill.of', { i: s.index + 1, n: s.entries.length })} · ${gloss(kindKey)}`;
    const posKey = item.pos === 'noun' ? 'drill.noun' : 'drill.word';
    els['meta-right'].textContent = t(posKey);
    els['meta-right'].dataset.gloss = gloss(posKey);
    speaker.setAttribute('aria-label', t('drill.play'));

    renderMeaning();
    input.value = '';
    input.disabled = false;
    input.placeholder = item.pos === 'noun' && item.plural ? t('drill.noun.template') : '';
    els.box.classList.remove('is-wrong', 'is-right');
    setStatus(null);
    els.reveal.hidden = true;
    els.keys.hidden = false;

    if (speak) play(false);
  }

  function renderMeaning() {
    const e = currentEntry();
    const item = currentItem();
    const m = els.meaning;
    if (e.tries >= MEANING_AFTER) {
      m.innerHTML = `<span>${tx('drill.meaning', {}, 'span', 'class="muted"')}: ${esc(item.en)}</span>`;
      m.classList.add('shown');
    } else {
      m.innerHTML = `${icons.info}${tx('drill.meaning.hint', {}, 'span', 'class="muted"')}`;
      m.classList.remove('shown');
    }
  }

  function next() {
    if (advance()) {
      showItem();
      input.focus();
    } else {
      finish();
    }
  }

  // ----- submit
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (busy || given) return;
    const typed = input.value;
    if (!typed.trim()) return;
    const item = currentItem();
    const ok = isCorrect(typed, expectedAnswer(item));
    recordAttempt(typed, ok);

    if (ok) {
      busy = true;
      closeEntry('right');
      els.box.classList.add('is-right');
      setStatus('feedback.correct.short', 'right');
      renderStrip();
      setTimeout(() => { if (mounted) next(); }, RIGHT_FLASH_MS);
      return;
    }

    const e = currentEntry();
    els.box.classList.remove('is-wrong');
    void els.box.offsetWidth; // restart the shake
    els.box.classList.add('is-wrong');
    setStatus('feedback.wrong', 'wrong');
    renderMeaning();

    if (e.tries >= GIVE_UP_AFTER) {
      given = true;
      closeEntry('wrong');
      els['reveal-answer'].textContent = expectedAnswer(item);
      els.reveal.hidden = false;
      els.keys.hidden = true;
      input.disabled = true;
      renderStrip();
      els.next.focus();
    } else {
      input.select();
    }
  });

  els.next.addEventListener('click', () => {
    if (!given) return;
    next();
  });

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
      clearTimeout(voiceTimer);
      clearTimeout(pressTimer);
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

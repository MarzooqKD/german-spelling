// speechSynthesis with a German voice (BRIEF §7). No audio files.

import { getState } from './store.js';

const PREFERRED = ['Anna', 'Helena', 'Martin', 'Petra'];
const PAUSE_MS = 300;

let voices = [];
let voicesKnown = false;   // iOS loads voices lazily; don't warn before we know
const listeners = new Set();

export const speechSupported = () => 'speechSynthesis' in window;

const isGerman = (v) => /^de([-_]|$)/i.test(v.lang);

function refresh() {
  if (!speechSupported()) return;
  const all = speechSynthesis.getVoices();
  if (all.length) voicesKnown = true;
  voices = all.filter(isGerman);
  listeners.forEach((fn) => fn());
}

export function initSpeech() {
  if (!speechSupported()) return;
  refresh();
  speechSynthesis.addEventListener?.('voiceschanged', refresh);
  // Some iOS versions never fire voiceschanged; after a moment, trust what we have.
  setTimeout(() => { voicesKnown = true; refresh(); }, 1500);
}

export function onVoicesChanged(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function germanVoices() {
  return voices;
}

/** True when we are sure there is no German voice (show settings.voice.none). */
export function noGermanVoice() {
  return !speechSupported() || (voicesKnown && voices.length === 0);
}

function chooseVoice() {
  const wanted = getState().settings.voice;
  if (wanted) {
    const v = voices.find((x) => x.voiceURI === wanted);
    if (v) return v;
  }
  return (
    voices.find((v) => PREFERRED.some((n) => v.name.includes(n))) ??
    voices.find((v) => v.lang.replace('_', '-') === 'de-DE') ??
    voices[0] ??
    null
  );
}

function utterance(text, slow) {
  const s = getState().settings;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  const v = chooseVoice();
  if (v) u.voice = v;
  u.rate = slow ? s.slowRate : s.rate;
  return u;
}

let token = 0;
let pauseTimer = null;

export function stopSpeech() {
  token++;
  clearTimeout(pauseTimer);
  if (speechSupported() && (speechSynthesis.speaking || speechSynthesis.pending)) {
    speechSynthesis.cancel();
  }
}

/**
 * Speak `parts` one after another with a short pause between them.
 * The first call must happen inside a user gesture on iOS (the Start tap).
 */
export function speakParts(parts, { slow = false } = {}) {
  if (!speechSupported()) return;
  stopSpeech();
  const mine = token;
  let i = 0;
  const next = () => {
    if (mine !== token || i >= parts.length) return;
    const u = utterance(parts[i++], slow);
    u.onend = () => {
      if (mine === token && i < parts.length) pauseTimer = setTimeout(next, PAUSE_MS);
    };
    speechSynthesis.speak(u);
  };
  next();
}

/** What to say for a word or sentence: nouns as "der Schlüssel" … "die Schlüssel". */
export function speechParts(item) {
  if (item.pos === 'noun' && item.plural) return [item.de, item.plural];
  return [item.de];
}

export function speakItem(item, opts) {
  speakParts(speechParts(item), opts);
}

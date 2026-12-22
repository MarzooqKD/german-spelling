// Progress in localStorage under one key (BRIEF §8).
// migrate() is the hook for future versions.

export const STORAGE_KEY = 'german-spelling/v1';
export const VERSION = 1;
export const MAX_ATTEMPTS = 3000;

export function defaultSettings() {
  return {
    name: 'Marzooq',
    voice: null,          // voiceURI of the chosen de-* voice
    rate: 0.9,
    slowRate: 0.6,
    newWords: null,       // null = level default (A1/A2 8, B1 6, B2 5)
    sentences: 3,
    levelMode: 'auto',    // 'auto' | 'manual'
    reminder: null,       // 'HH:MM' or null
  };
}

export function defaultState() {
  return {
    version: VERSION,
    settings: defaultSettings(),
    items: {},
    attempts: [],
    sessions: [],
    level: 'A1',
    streak: { current: 0, best: 0, last: null },
    active: null,         // the session in progress, so "Weiter" can resume it
  };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Bring any stored object up to the current shape. */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== VERSION) {
    // Only version 1 exists so far. Unknown or missing version → start clean.
    return defaultState();
  }
  const base = defaultState();
  // The learner's name changed from the brief's "Kofi"; progress saved before then
  // still carries it.
  if (raw.settings?.name === 'Kofi') raw.settings.name = base.settings.name;
  return {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    streak: { ...base.streak, ...(raw.streak ?? {}) },
    items: raw.items ?? {},
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    active: isObj(raw.active) && Array.isArray(raw.active.entries) ? raw.active : null,
  };
}

let state = null;
let persist = true;

export function loadState() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    state = migrate(text ? JSON.parse(text) : null);
  } catch (err) {
    console.error('store: could not read progress, starting fresh', err);
    state = defaultState();
  }
  return state;
}

/** Use an in-memory state that is never written (demo mode). */
export function useTransientState(s) {
  state = s;
  persist = false;
}

export function getState() {
  return state ?? loadState();
}

/**
 * Ask the browser to keep our storage instead of clearing it under pressure or after
 * a period of non-use. Safari grants this to Home Screen apps; elsewhere it may be
 * declined, which is harmless. Returns the resulting persisted flag (or null).
 */
export async function requestPersist() {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch (err) {
    console.warn('store: persist() failed', err);
    return null;
  }
}

/** The whole state as a .json File, named by local date. */
export function exportFile() {
  const s = getState();
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const name = `rechtschreibung-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  return new File([JSON.stringify(s, null, 1)], name, { type: 'application/json' });
}

/** Validate an exported file's text. Throws with a reason if it isn't ours. */
export function parseImport(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('not JSON');
  }
  if (!isObj(raw)) throw new Error('not an object');
  if (raw.version !== VERSION) throw new Error(`version ${raw.version}`);
  if (!isObj(raw.settings)) throw new Error('settings');
  if (!isObj(raw.items)) throw new Error('items');
  if (!Array.isArray(raw.attempts)) throw new Error('attempts');
  if (!Array.isArray(raw.sessions)) throw new Error('sessions');
  if (!isObj(raw.streak)) throw new Error('streak');
  if (!['A1', 'A2', 'B1', 'B2'].includes(raw.level)) throw new Error('level');
  return migrate(raw);
}

export function replaceState(next) {
  state = next;
  saveState();
}

export function resetState() {
  state = defaultState();
  if (persist) {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }
  saveState();
}

export function saveState() {
  if (!persist || !state) return;
  if (state.attempts.length > MAX_ATTEMPTS) {
    state.attempts = state.attempts.slice(-MAX_ATTEMPTS);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('store: could not save progress', err);
  }
}

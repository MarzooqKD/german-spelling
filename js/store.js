// Progress in localStorage under one key (BRIEF §8).
// Export/import arrive in build step 6; migrate() is the hook for future versions.

export const STORAGE_KEY = 'german-spelling/v1';
export const VERSION = 1;
export const MAX_ATTEMPTS = 3000;

export function defaultSettings() {
  return {
    name: 'Kofi',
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
  };
}

/** Bring any stored object up to the current shape. */
export function migrate(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== VERSION) {
    // Only version 1 exists so far. Unknown or missing version → start clean.
    return defaultState();
  }
  const base = defaultState();
  return {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    streak: { ...base.streak, ...(raw.streak ?? {}) },
    items: raw.items ?? {},
    attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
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

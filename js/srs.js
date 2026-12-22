// Leitner boxes, due items and level logic (BRIEF §5, §6).
// Step 1 holds only what Heute needs to count; box updates arrive in step 4.

import { data, itemById } from './data.js';

export const LEVELS = ['A1', 'A2', 'B1', 'B2'];
export const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];
export const MASTERED_BOX = 6;
export const REVIEW_CAP = 40;
export const LEVEL_UP_ACCURACY = 0.9;
const DEFAULT_NEW_WORDS = { A1: 8, A2: 8, B1: 6, B2: 5 };

export function nextLevel(level) {
  const i = LEVELS.indexOf(level);
  return i >= 0 && i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

/** Ids due on `today`, oldest due first. Uncapped. */
export function dueIds(state, today) {
  return Object.entries(state.items)
    .filter(([, p]) => p.box !== undefined && p.next_due && p.next_due <= today)
    .sort((a, b) => (a[1].next_due < b[1].next_due ? -1 : a[1].next_due > b[1].next_due ? 1 : 0))
    .map(([id]) => id);
}

export function reviewsDueToday(state, today) {
  return Math.min(REVIEW_CAP, dueIds(state, today).length);
}

/** New words per day from settings, or the level default. */
export function newWordsPerDay(state) {
  return state.settings.newWords ?? DEFAULT_NEW_WORDS[state.level] ?? 8;
}

/** Words never seen (no box) at `level`, in file order. */
export function unseenWords(state, level) {
  return data.words.filter((w) => w.level === level && state.items[w.id]?.box === undefined);
}

/** How many new words today's session would actually offer. */
export function newWordsToday(state) {
  const want = newWordsPerDay(state);
  const lvl = state.level;
  const prev = LEVELS[LEVELS.indexOf(lvl) - 1];
  const available = unseenWords(state, lvl).length + (prev ? unseenWords(state, prev).length : 0);
  return Math.min(want, available);
}

/**
 * Rolling accuracy: first-try correct over the last 100 first attempts on items of
 * the current level. Returns { pct (0–100), n }.
 */
export function rollingAccuracy(state, level = state.level, window = 100) {
  const recent = [];
  for (let i = state.attempts.length - 1; i >= 0 && recent.length < window; i--) {
    const a = state.attempts[i];
    if (!a.first) continue;
    if (itemById(a.item)?.level !== level) continue;
    recent.push(a);
  }
  if (!recent.length) return { pct: 0, n: 0 };
  const ok = recent.filter((a) => a.ok).length;
  return { pct: Math.round((ok / recent.length) * 100), n: recent.length };
}

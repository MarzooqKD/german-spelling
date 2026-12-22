// Leitner boxes, due items and level logic (BRIEF §5, §6).

import { data, itemById } from './data.js';
import { addDays } from './dates.js';

export const LEVELS = ['A1', 'A2', 'B1', 'B2'];
export const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];
export const MASTERED_BOX = 6;
export const MAX_BOX = INTERVALS.length - 1;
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

/** Items first shown on `today` that match `pred` (they count against the daily quotas). */
export function introducedOn(state, today, pred = (id) => data.wordById.has(id)) {
  let n = 0;
  for (const [id, p] of Object.entries(state.items)) if (p.added === today && pred(id)) n++;
  return n;
}

const isSentence = (id) => data.sentenceById.has(id);

/** Sentences never seen at `level`, in file order. */
export function unseenSentences(state, level) {
  return data.sentences.filter((x) => x.level === level && state.items[x.id]?.box === undefined);
}

/**
 * New sentences for today (BRIEF §6): they follow the current level; one of the daily
 * ones may come from one level below while that level still has unseen sentences.
 */
export function newSentenceIdsToday(state, today) {
  const want = Math.max(0, (state.settings.sentences ?? 3) - introducedOn(state, today, isSentence));
  if (!want) return [];
  const prev = LEVELS[LEVELS.indexOf(state.level) - 1];
  const cur = unseenSentences(state, state.level);
  const below = prev ? unseenSentences(state, prev) : [];
  const fromBelow = want >= 2 && below.length ? 1 : 0;
  const picked = [...below.slice(0, fromBelow), ...cur.slice(0, want - fromBelow)];
  if (picked.length < want) picked.push(...below.slice(fromBelow, fromBelow + want - picked.length));
  return picked.map((x) => x.id);
}

/** A mastered word whose example sentence hasn't been dictated yet (BRIEF §2), or null. */
export function bonusExampleId(state) {
  for (const w of data.words) {
    if (!w.example) continue;
    if ((state.items[w.id]?.box ?? -1) < MASTERED_BOX) continue;
    const xid = `x${w.id}`;
    if (state.items[xid]?.box === undefined) return xid;
  }
  return null;
}

/**
 * Unseen words for today's session, in order: current level first, then the
 * previous level's leftovers. Already reduced by words introduced earlier today.
 */
export function newWordIdsToday(state, today) {
  const want = Math.max(0, newWordsPerDay(state) - introducedOn(state, today));
  const lvl = state.level;
  const prev = LEVELS[LEVELS.indexOf(lvl) - 1];
  const pool = [...unseenWords(state, lvl), ...(prev ? unseenWords(state, prev) : [])];
  return pool.slice(0, want).map((w) => w.id);
}

/** How many new words today's session would actually offer. */
export function newWordsToday(state, today) {
  return newWordIdsToday(state, today).length;
}

/**
 * Leitner update after an item is closed (BRIEF §5).
 *   'first'   correct on the first attempt  → box + 1
 *   'retyped' correct after retyping        → box stays
 *   'wrong'   marked wrong after 3 failures → box 0
 * Box 0 means "again in this session" (the session re-queues it); between sessions
 * the shortest gap is one day, so box 0 is due tomorrow.
 */
export function applyOutcome(state, id, outcome, today) {
  const p = (state.items[id] ??= { seen: 0, wrong: 0 });
  const box = p.box ?? 0;
  p.box = outcome === 'first' ? Math.min(box + 1, MAX_BOX) : outcome === 'wrong' ? 0 : box;
  p.next_due = addDays(today, Math.max(1, INTERVALS[p.box]));
  p.added ??= today;
  p.last = today;
  p.seen = (p.seen ?? 0) + 1;
  return p;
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

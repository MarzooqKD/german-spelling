// Builds and runs a practice session (BRIEF §3 Üben, §5).
// Step 2: words only — reviews due + new words. Sentences and the weak-spot drill
// join in steps 4–5; Leitner box updates arrive in step 4.

import { data, itemById, expectedAnswer } from './data.js';
import { getState, saveState } from './store.js';
import { check, itemContext } from './checker.js';
import { dayKey, addDays } from './dates.js';
import { dueIds, REVIEW_CAP, newWordsPerDay, unseenWords, LEVELS } from './srs.js';

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function newWordIds(state) {
  const want = newWordsPerDay(state);
  const lvl = state.level;
  const prev = LEVELS[LEVELS.indexOf(lvl) - 1];
  // Current level first; earlier-level leftovers only if the current level runs out.
  const pool = [...unseenWords(state, lvl), ...(prev ? unseenWords(state, prev) : [])];
  return pool.slice(0, want).map((w) => w.id);
}

let current = null;

export function activeSession() {
  return current;
}

export function startSession() {
  const state = getState();
  const today = dayKey();
  const reviews = dueIds(state, today)
    .filter((id) => data.wordById.has(id))
    .slice(0, REVIEW_CAP);
  const fresh = newWordIds(state).filter((id) => !reviews.includes(id));

  const entries = [
    ...shuffle(reviews).map((id) => ({ id, kind: 'review' })),
    ...shuffle(fresh).map((id) => ({ id, kind: 'new' })),
  ].map((e) => ({ ...e, tries: 0, result: null, firstOk: null }));

  current = {
    date: today,
    startedAt: Date.now(),
    entries,
    index: 0,
    finished: false,
  };
  return current;
}

export function endSession() {
  current = null;
}

export function currentEntry() {
  return current?.entries[current.index] ?? null;
}

export function currentItem() {
  const e = currentEntry();
  return e ? itemById(e.id) : null;
}

/** Check the typed answer for the current item, record the attempt, return the result. */
export function submitAnswer(typed) {
  const item = currentItem();
  const result = check(typed, expectedAnswer(item), itemContext(item));
  const state = getState();
  const e = currentEntry();
  const first = e.tries === 0;
  state.attempts.push({
    t: new Date().toISOString(),
    item: e.id,
    typed,
    ok: result.ok,
    type: result.type,
    first,
  });
  if (first) e.firstOk = result.ok;
  if (!result.ok) e.tries++;
  saveState();
  return result;
}

/** Close the current item: 'right' (solved) or 'wrong' (given up after 3 misses). */
export function closeEntry(result) {
  currentEntry().result = result;
}

/** Move on. Returns false when the session is over. */
export function advance() {
  current.index++;
  if (current.index >= current.entries.length) {
    finishSession();
    return false;
  }
  return true;
}

function finishSession() {
  const state = getState();
  const s = current;
  s.finished = true;
  const items = s.entries.length;
  const correct = s.entries.filter((e) => e.result === 'right').length;
  const firsttry = s.entries.filter((e) => e.firstOk).length;
  state.sessions.push({
    date: s.date,
    items,
    correct,
    firsttry,
    level: state.level,
    minutes: Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)),
  });

  // Streak: consecutive days with a finished session.
  const st = state.streak;
  if (st.last !== s.date) {
    st.current = st.last === addDays(s.date, -1) ? (Number(st.current) || 0) + 1 : 1;
    st.last = s.date;
    st.best = Math.max(Number(st.best) || 0, st.current);
  }
  saveState();
  s.summary = { items, correct, firsttry, mistakes: items - firsttry, streak: st.current };
}

export { expectedAnswer };

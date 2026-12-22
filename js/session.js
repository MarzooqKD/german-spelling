// Builds and runs a practice session (BRIEF §3 Üben, §5).
//
// Daily session (BRIEF §3) = reviews due (max 40, oldest first) + new words + sentences
// (+ one bonus example dictation of a mastered word) + one weak-spot drill of 10 items,
// in that order, each block shuffled.
// After the daily session is finished, Start offers "Noch 10 Wörter": another weak-spot
// drill (or, before any weak spot is known, a round of the shakiest words).
// Fehler → "10 Wörter üben" starts a drill-only session for one mistake type.
// Drill items change Leitner boxes only if they are already in the learner's set.
//
// The running session lives in state.active and is saved after every answer, so
// quitting (✕, closing the app) keeps everything answered so far and "Weiter" resumes.

import { data, itemById, expectedAnswer } from './data.js';
import { weakestType } from './stats.js';
import { getState, saveState } from './store.js';
import { check, itemContext } from './checker.js';
import { dayKey, addDays } from './dates.js';
import {
  dueIds, REVIEW_CAP, newWordIdsToday, newSentenceIdsToday, bonusExampleId, applyOutcome, checkLevelUp,
} from './srs.js';

export const EXTRA_ITEMS = 10;
export const DRILL_ITEMS = 10;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const entry = (id, kind) => ({ id, kind, requeue: false, tries: 0, result: null, firstOk: null });

/** Today's session in progress (started today, not finished), or null. */
export function pendingSession(state = getState(), today = dayKey()) {
  const a = state.active;
  return a && a.date === today && a.index < a.entries.length ? a : null;
}

/** Has today's daily session been finished? (Drill-only sessions don't count.) */
export function dailyDone(state = getState(), today = dayKey()) {
  return state.sessions.some((s) => s.date === today && (s.kind ?? 'daily') === 'daily');
}

/**
 * Drill items for a mistake type: the learner's own recent wrong items of that type
 * first (BRIEF §3 Fehler), then words from drills.json. Skips ids in `exclude`.
 */
export function drillIds(state, typeId, exclude = new Set(), n = DRILL_ITEMS) {
  const picked = [];
  const take = (id) => {
    if (picked.length >= n || exclude.has(id) || picked.includes(id) || !itemById(id)) return;
    picked.push(id);
  };
  for (let i = state.attempts.length - 1; i >= 0 && picked.length < n; i--) {
    const a = state.attempts[i];
    if (!a.ok && a.type === typeId) take(a.item);
  }
  for (const id of shuffle(data.drillItemIds.get(typeId) ?? [])) take(id);
  return picked;
}

function buildDaily(state, today) {
  const reviews = dueIds(state, today)
    .filter((id) => itemById(id))
    .slice(0, REVIEW_CAP);
  const used = new Set(reviews);
  const fresh = newWordIdsToday(state, today).filter((id) => !used.has(id));
  fresh.forEach((id) => used.add(id));
  const sentences = newSentenceIdsToday(state, today).filter((id) => !used.has(id));
  const bonus = bonusExampleId(state);
  if (bonus && !used.has(bonus)) sentences.push(bonus);
  sentences.forEach((id) => used.add(id));
  const weak = weakestType(state.attempts);
  const drill = weak ? drillIds(state, weak.id, used) : [];
  return [
    ...shuffle(reviews).map((id) => entry(id, 'review')),
    ...shuffle(fresh).map((id) => entry(id, 'new')),
    ...shuffle(sentences).map((id) => entry(id, 'sentence')),
    ...drill.map((id) => entry(id, 'drill')),
  ];
}

/** Extra round: seen words, most mistakes first, then lowest box. */
function buildExtra(state) {
  const seen = Object.entries(state.items)
    .filter(([id, p]) => p.box !== undefined && data.wordById.has(id))
    .map(([id, p]) => ({ id, wrong: p.wrong ?? 0, box: p.box, r: Math.random() }));
  seen.sort((a, b) => b.wrong - a.wrong || a.box - b.box || a.r - b.r);
  return shuffle(seen.slice(0, EXTRA_ITEMS)).map((x) => entry(x.id, 'review'));
}

let current = null;

export function activeSession() {
  return current;
}

/**
 * Resume today's unfinished session, or build a new one (daily, or the extra round
 * once the daily one is done). An empty session has no entries; the caller ignores it.
 */
export function startSession() {
  const state = getState();
  const today = dayKey();
  const pending = pendingSession(state, today);
  if (pending) {
    current = pending;
    // Quit after an item was closed but before moving on: don't answer it twice.
    while (current.index < current.entries.length && current.entries[current.index].result !== null) {
      current.index++;
    }
    if (current.index < current.entries.length) {
      saveState();
      return current;
    }
    finishSession();
  }
  const extra = dailyDone(state, today);
  let entries;
  if (!extra) entries = buildDaily(state, today);
  else {
    const weak = weakestType(state.attempts);
    entries = weak ? drillIds(state, weak.id).map((id) => entry(id, 'drill')) : buildExtra(state);
  }
  current = {
    date: today,
    mode: extra ? 'extra' : 'daily',
    startedAt: Date.now(),
    entries,
    index: 0,
  };
  if (current.entries.length) {
    state.active = current;
    saveState();
  }
  return current;
}

/**
 * Drill-only session for one mistake type (Fehler → "10 Wörter üben"). Not saved
 * for "Weiter": a daily session in progress stays untouched.
 */
export function startDrillSession(typeId) {
  const state = getState();
  current = {
    date: dayKey(),
    mode: 'drill',
    type: typeId,
    startedAt: Date.now(),
    entries: drillIds(state, typeId).map((id) => entry(id, 'drill')),
    index: 0,
  };
  return current;
}

/** Leave the session (✕ or navigation). It stays in state.active for "Weiter". */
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

/**
 * Check the typed answer for the current item and record the attempt.
 * Returns the checker result plus `nth`: how many mistakes this word has had in total.
 */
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
  let nth = 0;
  if (!result.ok) {
    e.tries++;
    const p = (state.items[e.id] ??= { seen: 0, wrong: 0 });
    p.wrong = (p.wrong ?? 0) + 1;
    nth = p.wrong;
  }
  saveState();
  return { ...result, nth };
}

/**
 * Close the current item: 'right' (solved, maybe after retyping) or 'wrong' (given up
 * after 3 misses). Updates the Leitner box; a wrong item comes back once at the end.
 */
export function closeEntry(result) {
  const state = getState();
  const e = currentEntry();
  e.result = result;
  const today = current.date;
  const inSet = state.items[e.id]?.box !== undefined;
  if (e.kind === 'drill' && inSet) {
    applyOutcome(state, e.id, result === 'wrong' ? 'wrong' : e.firstOk ? 'first' : 'retyped', today);
  } else if (e.kind === 'drill' || current.mode === 'extra') {
    // Not in the learner's set (drill), or the shakiest-words round: boxes stay.
    const p = state.items[e.id];
    if (p) { p.seen = (p.seen ?? 0) + 1; p.last = today; }
  } else {
    const outcome = result === 'wrong' ? 'wrong' : e.firstOk ? 'first' : 'retyped';
    applyOutcome(state, e.id, outcome, today);
    if (result === 'wrong' && !e.requeue) {
      current.entries.push({ ...entry(e.id, e.kind), requeue: true });
    }
  }
  saveState();
}

/** Move on. Returns false when the session is over. */
export function advance() {
  current.index++;
  if (current.index >= current.entries.length) {
    finishSession();
    return false;
  }
  saveState();
  return true;
}

function finishSession() {
  const state = getState();
  const s = current;
  // Counts are per item: a re-queued second pass doesn't count twice.
  const firstPass = s.entries.filter((e) => !e.requeue);
  const items = firstPass.length;
  const correct = firstPass.filter((e) => e.result === 'right').length;
  const firsttry = firstPass.filter((e) => e.firstOk).length;
  state.sessions.push({
    date: s.date,
    kind: s.mode,
    items,
    correct,
    firsttry,
    level: state.level,
    minutes: Math.max(1, Math.round((Date.now() - s.startedAt) / 60000)),
  });
  if (s.mode !== 'drill') state.active = null;

  // Streak: consecutive days with a finished daily session.
  const st = state.streak;
  if (s.mode === 'daily' && st.last !== s.date) {
    st.current = st.last === addDays(s.date, -1) ? (Number(st.current) || 0) + 1 : 1;
    st.last = s.date;
    st.best = Math.max(Number(st.best) || 0, st.current);
  }
  // Checked after the session is recorded, so today counts towards the 14 days.
  const levelup = s.mode === 'daily' ? checkLevelUp(state) : null;
  saveState();
  s.summary = {
    items,
    correct,
    firsttry,
    mistakes: items - firsttry,
    pct: items ? Math.round((correct / items) * 100) : 0,
    streak: st.current,
    levelup,
  };
}

export { expectedAnswer };

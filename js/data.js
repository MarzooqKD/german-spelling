// Loads data/words.json, sentences.json, drills.json once and keeps them in memory.
// The files are read-only: the app never writes to them.

export const data = {
  words: [],
  sentences: [],
  drills: [],
  wordById: new Map(),
  sentenceById: new Map(),
  drillById: new Map(),
};

async function getJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

export async function loadData() {
  const [w, s, d] = await Promise.all([
    getJSON('data/words.json'),
    getJSON('data/sentences.json'),
    getJSON('data/drills.json'),
  ]);
  data.words = w.words;
  data.sentences = s.sentences;
  data.drills = d.types;
  for (const x of data.words) data.wordById.set(x.id, x);
  for (const x of data.sentences) data.sentenceById.set(x.id, x);
  for (const x of data.drills) data.drillById.set(x.id, x);
  return data;
}

/** A word or sentence by id. */
export function itemById(id) {
  return data.wordById.get(id) ?? data.sentenceById.get(id) ?? null;
}

export const isSentenceId = (id) => id.startsWith('s');

/**
 * The full answer the learner must type (BRIEF §3):
 * nouns with a plural → "der Schlüssel, die Schlüssel"; otherwise `de` as given.
 */
export function expectedAnswer(item) {
  if (item.pos === 'noun' && item.plural) return `${item.de}, ${item.plural}`;
  return item.de;
}

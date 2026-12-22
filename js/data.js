// Loads data/words.json, sentences.json, drills.json once and keeps them in memory.
// The files are read-only: the app never writes to them.

export const data = {
  words: [],
  sentences: [],
  drills: [],
  wordById: new Map(),
  sentenceById: new Map(),
  drillById: new Map(),
  extraById: new Map(),   // drill words that are in neither words.json nor sentences.json
  drillItemIds: new Map(), // type id → item ids of its drill words
};

// Homophones: "das"/"dass" and "seit"/"seid" sound the same, so as bare words they
// can't be dictated. These types use only their phrases and sentences.
const CONTEXT_ONLY = new Set(['das-dass', 'seit-seid']);

const SENTENCE_END = /[.!?…]$/;

/** Resolve each type's drill words to real items where possible (BRIEF §2 drills.json). */
function buildDrillItems() {
  const wordByDe = new Map(data.words.map((w) => [w.de, w]));
  const sentenceByDe = new Map(data.sentences.map((x) => [x.de, x]));
  for (const type of data.drills) {
    const ids = [];
    type.words.forEach((de, i) => {
      if (CONTEXT_ONLY.has(type.id) && !de.includes(' ')) return;
      const found = wordByDe.get(de) ?? sentenceByDe.get(de);
      if (found) { ids.push(found.id); return; }
      const id = `t-${type.id}-${String(i + 1).padStart(2, '0')}`;
      data.extraById.set(id, {
        id, de, en: null, level: type.level, pos: null, tags: [],
        drill: type.id, sentence: SENTENCE_END.test(de),
      });
      ids.push(id);
    });
    data.drillItemIds.set(type.id, ids);
  }
}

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
  buildDrillItems();
  return data;
}

/** Id of the bonus dictation made from a word's example sentence (BRIEF §2). */
export const exampleId = (wordId) => `x${wordId}`;

const exampleCache = new Map();
function exampleItem(id) {
  if (exampleCache.has(id)) return exampleCache.get(id);
  const w = data.wordById.get(id.slice(1));
  const item = w?.example
    ? { id, de: w.example.de, en: w.example.en, level: w.level, pos: null, tags: [], sentence: true, word: w.id }
    : null;
  exampleCache.set(id, item);
  return item;
}

/** A word, sentence, example dictation or drill-only item by id. */
export function itemById(id) {
  return data.wordById.get(id) ?? data.sentenceById.get(id) ?? data.extraById.get(id)
    ?? (id.startsWith('x') ? exampleItem(id) : null);
}

/** Sentence-like items: sentences.json, example dictations, drill sentences. */
export const isSentenceId = (id) => id.startsWith('s') || id.startsWith('x') || !!data.extraById.get(id)?.sentence;

/**
 * The full answer the learner must type (BRIEF §3):
 * nouns with a plural → "der Schlüssel, die Schlüssel"; otherwise `de` as given.
 */
export function expectedAnswer(item) {
  if (item.pos === 'noun' && item.plural) return `${item.de}, ${item.plural}`;
  return item.de;
}

// Answer checker. Step 2: exact match after light normalisation.
// Step 3 adds the full normalise() of BRIEF §4, the diff and the 20-type classifier.

/** Trim, collapse whitespace, NFC. Case and ä ö ü ß are kept: they are what we test. */
export function normalise(s) {
  return String(s).normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function isCorrect(typed, expected) {
  return normalise(typed) === normalise(expected);
}

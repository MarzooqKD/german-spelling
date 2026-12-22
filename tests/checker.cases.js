// Test cases for js/checker.js. Shared by tests/checker.test.html (browser) and
// `node tests/run-checker.mjs` (terminal). Format: [typed, expected, type, ctx?].

// BRIEF §4 — the required pairs, written typed / expected.
// Note: the brief lists "aufgestanden/auf gestanden"; by §4 rule 14 ("typed has a space")
// the typed side is "auf gestanden" and the expected word is "aufgestanden".
export const BRIEF_PAIRS = [
  ['Schlussel', 'Schlüssel', 'umlaut'],
  ['Strasse', 'Straße', 'eszett'],
  ['fleisig', 'fleißig', 'eszett'],
  ['veil', 'viel', 'ie-ei'],
  ['die Schlüssel, die Schlüssel', 'der Schlüssel, die Schlüssel', 'artikel'],
  ['das Schlüssel, die Schlüsseln', 'der Schlüssel, die Schlüssel', 'artikel'],
  ['Ich glaube das er kommt.', 'Ich glaube, dass er kommt.', 'das-dass'],
  ['ich glaube, dass er kommt.', 'Ich glaube, dass er kommt.', 'grossschreibung'],
  ['auf gestanden', 'aufgestanden', 'trennbar'],
  ['Kranken Versicherung', 'Krankenversicherung', 'kompositum'],
  ['Ritmus', 'Rhythmus', 'fremdwort'],
  ['hatte', 'hätte', 'konjunktiv'],
  ['wichtich', 'wichtig', 'ig-ich-isch'],
  ['Bet', 'Bett', 'doppelkonsonant'],
  ['Zuker', 'Zucker', 'ck-tz'],
  ['faren', 'fahren', 'dehnungs-h'],
  ['etwas neues', 'etwas Neues', 'nominalisierung'],
];

// Extra cases: every type at least once, plus the traps between neighbouring rules.
export const EXTRA_PAIRS = [
  // artikel / plural
  ['die Tisch, die Tische', 'der Tisch, die Tische', 'artikel'],
  ['der Tisch, die Tischen', 'der Tisch, die Tische', 'plural'],
  ['der Apfel, die Apfel', 'der Apfel, die Äpfel', 'plural'],
  ['der Schlüssel', 'der Schlüssel, die Schlüssel', 'plural'],
  ['der Schlussel, die Schlüssel', 'der Schlüssel, die Schlüssel', 'umlaut'],
  ['das Fleich', 'das Fleisch', 'sonstiges'],
  // das-dass / seit-seid
  ['Ich hoffe, das du kommst.', 'Ich hoffe, dass du kommst.', 'das-dass'],
  ['Das Buch, dass ich lese, ist spannend.', 'Das Buch, das ich lese, ist spannend.', 'das-dass'],
  ['Ich wohne seid zwei Jahren hier.', 'Ich wohne seit zwei Jahren hier.', 'seit-seid'],
  ['Wo seit ihr?', 'Wo seid ihr?', 'seit-seid'],
  // eszett vs doppelkonsonant
  ['Fluß', 'Fluss', 'eszett'],
  ['Flus', 'Fluss', 'doppelkonsonant'],
  ['draussen', 'draußen', 'eszett'],
  ['die Strasse', 'die Straße', 'eszett'],
  // umlaut / konjunktiv
  ['Schluessel', 'Schlüssel', 'umlaut'],
  ['fünf', 'funf', 'umlaut'],
  ['ware', 'wäre', 'konjunktiv'],
  ['Ich wurde gern kommen.', 'Ich würde gern kommen.', 'konjunktiv'],
  ['konnten', 'könnten', 'konjunktiv'],
  // ie-ei
  ['Leibe', 'Liebe', 'ie-ei'],
  ['frei', 'frie', 'ie-ei'],
  ['geschreiben', 'geschrieben', 'ie-ei'],
  // ck-tz
  ['Zukker', 'Zucker', 'ck-tz'],
  ['Kaze', 'Katze', 'ck-tz'],
  ['jezt', 'jetzt', 'ck-tz'],
  // doppelkonsonant
  ['komen', 'kommen', 'doppelkonsonant'],
  ['Somer', 'Sommer', 'doppelkonsonant'],
  ['Namme', 'Name', 'doppelkonsonant'],
  // dehnungs-h
  ['Wonung', 'Wohnung', 'dehnungs-h'],
  ['Uhr', 'Ur', 'dehnungs-h'],
  ['das Jar', 'das Jahr', 'dehnungs-h'],
  // ig-ich-isch
  ['ruhich', 'ruhig', 'ig-ich-isch'],
  ['freundlig', 'freundlich', 'ig-ich-isch'],
  ['ein wichtiches Buch', 'ein wichtiges Buch', 'ig-ich-isch'],
  // partizip
  ['gesprechen', 'gesprochen', 'partizip'],
  ['gemachen', 'gemacht', 'partizip'],
  ['macht', 'gemacht', 'partizip'],
  // trennbar
  ['geaufstanden', 'aufgestanden', 'trennbar'],
  ['an rufen', 'anrufen', 'trennbar'],
  ['ein gekauft', 'eingekauft', 'trennbar'],
  // nominalisierung vs grossschreibung
  ['nichts besonderes', 'nichts Besonderes', 'nominalisierung'],
  ['beim essen', 'beim Essen', 'nominalisierung'],
  ['die zeit', 'die Zeit', 'grossschreibung'],
  ['Wo ist der schlüssel?', 'Wo ist der Schlüssel?', 'grossschreibung'],
  // komma
  ['Ich bleibe zu Hause weil es regnet.', 'Ich bleibe zu Hause, weil es regnet.', 'komma'],
  ['Wenn du Zeit hast ruf mich an.', 'Wenn du Zeit hast, ruf mich an.', 'komma'],
  // kompositum
  ['Straßen-Bahn', 'Straßenbahn', 'kompositum'],
  ['Straßen-bahn', 'Straßenbahn', 'kompositum'],
  ['Geburtstags Kuchen', 'Geburtstagskuchen', 'kompositum'],
  ['Arbeitplatz', 'Arbeitsplatz', 'kompositum'],
  ['Vorstellungs-Gespräch', 'Vorstellungsgespräch', 'kompositum'],
  // adjektivendung
  ['ein gute Mann', 'ein guter Mann', 'adjektivendung'],
  ['Ich habe einen neue Job.', 'Ich habe einen neuen Job.', 'adjektivendung'],
  // fremdwort
  ['Fisik', 'Physik', 'fremdwort'],
  ['Teater', 'Theater', 'fremdwort'],
  ['Kwalität', 'Qualität', 'fremdwort'],
  ['Informazion', 'Information', 'fremdwort'],
  ['Konferens', 'Konferenz', 'fremdwort'],
  // sonstiges
  ['Haus', 'Tisch', 'sonstiges'],
  ['Guten Morgen', 'Guten Morgen.', 'sonstiges'],
];

// Answers that must count as correct (normalise), with optional ctx.
export const CORRECT = [
  ['  der  Schlüssel ,die Schlüssel ', 'der Schlüssel, die Schlüssel'],
  ['Straße.', 'Straße'],
  ['tschüss!', 'tschüss'],
  ['Ich glaube, dass er kommt .', 'Ich glaube, dass er kommt.'],
  ['Man sagt „Moin“.', 'Man sagt „Moin".'],
  ['Man sagt "Moin".', 'Man sagt „Moin".'],
  ['Im Norden sagt man - morgens.', 'Im Norden sagt man – morgens.'],
  ['Und dann...', 'Und dann…'],
  ['Schlu\u0308ssel', 'Schlüssel'], // decomposed ü (NFD) must match
];

// Answers that must NOT count as correct.
export const NOT_CORRECT = [
  ['Schluessel', 'Schlüssel'],
  ['Strasse', 'Straße'],
  ['schlüssel', 'Schlüssel'],
  ['Guten Morgen', 'Guten Morgen.'],
  ['Ich glaube dass er kommt.', 'Ich glaube, dass er kommt.'],
];

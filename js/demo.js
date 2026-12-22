// ?demo — the figures from design/Main.html, for checking the layout against the
// mockup. Nothing in demo mode is written to localStorage.

const seg = (text, wrong = false) => ({ text, wrong });

export function demoHomeModel(now = new Date()) {
  return {
    now,
    name: 'Marzooq',
    session: { reviews: 18, newWords: 8, sentences: 3, minutes: 12, done: false, donePct: null },
    streak: { days: 14, week: [true, true, true, true, true, true, false] },
    level: { level: 'A1', pct: 84, next: 'A2', target: 90 },
    weak: { id: 'ie-ei', badge: 'ie', name: 'ie oder ei', pct: 71, errors: 34 },
    yesterday: {
      words: 26,
      sentences: 3,
      pct: 92,
      chips: [
        [seg('Schl'), seg('ü', true), seg('ssel')],
        [seg('fl'), seg('ei', true), seg('ßig')],
        [seg('Stra'), seg('ß', true), seg('e')],
      ],
    },
  };
}

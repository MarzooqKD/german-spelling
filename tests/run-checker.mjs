// Terminal runner for the checker tests: `node tests/run-checker.mjs`
// (the browser version is tests/checker.test.html).
import { classify, isCorrect, check } from '../js/checker.js';
import { BRIEF_PAIRS, EXTRA_PAIRS, CORRECT, NOT_CORRECT } from './checker.cases.js';

let pass = 0, fail = 0;
const report = (ok, label) => {
  if (ok) pass++;
  else { fail++; console.log('FAIL', label); }
};

for (const [group, cases] of [['brief', BRIEF_PAIRS], ['extra', EXTRA_PAIRS]]) {
  for (const [typed, expected, want, ctx] of cases) {
    const got = classify(typed, expected, ctx);
    report(got === want, `[${group}] ${typed} / ${expected} → ${got} (want ${want})`);
  }
}
for (const [typed, expected, ctx] of CORRECT) report(isCorrect(typed, expected, ctx), `[correct] ${JSON.stringify(typed)} / ${expected}`);
for (const [typed, expected, ctx] of NOT_CORRECT) report(!isCorrect(typed, expected, ctx), `[not correct] ${typed} / ${expected}`);

// diff marks sanity: Schlussel vs Schlüssel marks typed "u" and expected "ü"
const m = check('Schlussel', 'Schlüssel').marks;
report(m.typed.join() === [0, 0, 0, 0, 1, 0, 0, 0, 0].map(Boolean).join() && m.expected[4] && m.expected.filter(Boolean).length === 1, '[marks] Schlussel');
const g = check('Bet', 'Bett').marks;
// Either t of "Bett" may be the missing one; exactly one gap, one fixed letter, nothing wrong typed.
report(g.gaps.length === 1 && g.expected.filter(Boolean).length === 1 && (g.expected[2] || g.expected[3]) && !g.typed.some(Boolean), `[marks] Bet gaps ${JSON.stringify(g)}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

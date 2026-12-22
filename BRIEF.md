# German Spelling — Build Brief for Claude Code

A personal German spelling trainer for one learner (Kofi), iPhone 13, A1 now, growing to B2.
**Hear a word or sentence → type it from memory → see a letter-by-letter correction → retype.**
Spaced repetition decides what comes back. Mistakes are sorted into 20 types so the app can drill the weak ones.

Sibling apps: *German Daily* (3 sentences a day) and *German Reader* (10 minutes of reading). Same stack, same hosting, same learner. This app shares word and sentence ids with German Daily (see `data/`).

Read this whole file, then `data/*.json`, then look at `design/*.html` in a browser at 390 px wide. Show me a plan before writing code.

---

## 1. Hard constraints

| | |
|---|---|
| Cost | **Zero.** No backend, no API keys, no paid services, no analytics. Static files only. |
| Hosting | GitHub Pages from the `main` branch root (or `/docs`). HTTPS is required for the service worker and speech synthesis. |
| Device | iPhone 13, Safari and Chrome. Chrome on iOS is Safari's engine, so test in Safari. Phone only, no desktop layout needed, but nothing may break at 1280 px. |
| Install | PWA: `manifest.json` + service worker, works offline after first load, Add to Home Screen. |
| Stack | Plain HTML, CSS, JavaScript (ES modules). No framework, no build step, no npm dependencies at runtime. |
| Storage | `localStorage` (progress is small). JSON export/import in Einstellungen. |
| Audio | `speechSynthesis` with a `de-DE` voice. No audio files. |
| Interface language | **German only.** Every string comes from `data/ui_strings.json`. Long-press any label → tooltip with the English gloss. No language switch. |
| Day boundary | Midnight local time (`Africa/Accra` now, Germany later — use device local time). |

## 2. Data (already written — do not regenerate, do not edit by hand in the app)

```
data/words.json       1,463 words, A1–B2, nouns with article + plural, spelling tags, German Daily links
data/sentences.json   1,155 dictation sentences (A1–B1 = German Daily, same ids; B2 original)
data/drills.json      20 mistake types: German rule, English gloss, detection hint, drill words
data/ui_strings.json  every interface string, [German, English]
```

### words.json
```json
{"id":"w0183","de":"der Schlüssel","form":"Schlüssel","article":"der","plural":"die Schlüssel",
 "en":"key","level":"A1","topic":"Wohnen","pos":"noun",
 "tags":["doppelkonsonant","großschreibung","plural-gleich","ss","umlaut"],
 "example":{"de":"Wo ist der Schlüssel?","en":"Where is the key?","daily_id":"d037s1","daily_day":37}}
```
- `pos` is `"noun"` or `null`. Non-nouns have `article` and `plural` `null`.
- Some entries are phrases (`sich beeilen`, `mit freundlichen Grüßen`, `etwas Neues`). Treat them as one item; the expected answer is the whole phrase.
- `example` is `null` for ~60 % of words. When present, show it on the word card and use its `de` as a bonus dictation after the word is mastered.
- `tags` are rule-based and slightly over-inclusive. Use them to pick drill candidates, not to accuse the learner.

### sentences.json
```json
{"id":"s001s1","level":"A1","de":"Guten Morgen.","en":"Good morning.","words":2,
 "tags":["großschreibung"],"source":"german-daily","daily_id":"d001s1","daily_day":1,"theme":"Greetings"}
```
B2 sentences have `source:"original"`, `id` like `sB2_001`, and `daily_*: null`.

### drills.json
```json
{"id":"ie-ei","name":"ie oder ei","level":"A1",
 "rule_de":"ie klingt wie ein langes i …","rule_en":"…","detect":"expected ie where typed ei, or the reverse",
 "words":["vier","die Liebe", …]}
```
Drill words for `das-dass`, `seit-seid`, `komma`, `adjektivendung` are **sentences or phrases**, not single words. The drill screen handles both the same way (play → type → check).

## 3. Screens (match `design/`)

Tab bar, four tabs: **Heute · Üben · Fehler · Wörter**. Gear icon top-right on Heute → Einstellungen (a sheet, not a tab).

### Heute
- Greeting by time of day + date in German (`Dienstag, 22. Dezember`).
- Card "Heutige Sitzung": reviews due · new words today · sentences today · estimated minutes (≈ 20 s per word, 40 s per sentence). Big **Start** button. If the session is partly done: **Weiter**. If finished: "Geschafft!" with today's accuracy and the Start button becomes "Noch 10 Wörter" (extra drill).
- Card "Serie": consecutive days with a finished session; seven small bars for the current week.
- Card "Stufe": current level badge, rolling accuracy over the last 100 answers, "A2 ab 90 %" and a progress bar.
- Card "Schwachstelle": worst mistake type (lowest accuracy, ≥ 10 attempts, not mastered) → accuracy, error count, tap → Fehler tab with that type open.
- Card "Gestern": count and accuracy, chips of yesterday's wrong words with the wrong letters marked.

### Üben (the session)
Session = `reviews due` + `new words` + `sentences` + one weak-spot drill (10 items), in that order, shuffled within each block. Default new words: A1/A2 = 8, B1 = 6, B2 = 5. Default sentences = 3.

Layout (fixed, no scrolling): progress strip (one segment per item: grey → green/red; current = orange) · level badge · ✕ · meta line (`8 von 29 · Wiederholung`, `Nomen · Artikel + Plural`) · big speaker button · hint lines · input · ä ö ü ß Aa row · keyboard.

- Speaker button: autoplay on item start, tap = repeat, long-press (400 ms) = slow (rate 0.6). No text of the answer is ever shown before checking.
- After **2 wrong attempts** on a word, show `Englisch: the key` under the speaker. Sentences never show English.
- Input: `<input type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" lang="de">`, serif, 26 px. For nouns show a faint template `der/die/das ___, die ___` as placeholder; the expected answer is `"der Schlüssel, die Schlüssel"` (article + singular + comma + plural). If `plural` is null, expected is `"die Eltern"` or `"das Fleisch"` as given in `de`.
- Buttons ä ö ü ß insert at the caret; **Aa** toggles the case of the character before the caret. All ≥ 44 px tall.
- Enter / "Prüfen" submits. Empty input does nothing.
- Correct → green flash on the input, 500 ms, auto-advance. No tap needed.
- Wrong → the input area is replaced by the **Korrektur** panel (same screen, no navigation):
  - "Du hast getippt": the attempt, each wrong character crimson + underlined.
  - "Richtig": the expected answer, the fixed characters green bold.
  - Mistake card: type name, one-line `rule_de`, and `{n}. Mal bei diesem Wort`.
  - Buttons **Nochmal hören** · **Nochmal tippen** (clears input, must retype until correct; after the 3rd failure a **Weiter** button appears and the item is marked wrong).
- ✕ asks `drill.quit.confirm`; quitting keeps everything answered so far.
- End of session → summary sheet: accuracy, first-try count, mistakes, streak, level-up if any → "Zur Startseite".

### Fehler
Level filter chips (Alle, A1, A2, B1, B2 — future levels greyed). List of the 20 types sorted by accuracy ascending, each: letter badge (`ie`, `ß`, `ü`, `der`, `Aa` …), name, `{n} Fehler · zuletzt heute`, accuracy %, bar. Accuracy < 80 % → number in crimson; ≥ 95 % with ≥ 30 attempts → "gemeistert", green. The worst card is expanded: rule, up to 6 recent wrong words with the wrong letters marked, **10 Wörter üben** → starts a drill-only session from `drills.json` words for that type (plus the learner's own wrong words of that type, preferred).

### Wörter
Search (matches `form`, `en`, `plural`), filter chips (Alle, Schwach, Neu, Gemeistert), grouped by `level · topic`. Row: mastery dot (grey new / orange learning / green mastered), `der Schlüssel, die Schlüssel` in serif, `the key · 3-mal falsch · nächste Wiederholung morgen`. Tap → expands: example sentence (if any), tags as chips, `German Daily · Tag 37` chip, speaker button.

### Einstellungen (sheet)
Voice picker (list `speechSynthesis.getVoices()` filtered to `de-*`; show `settings.voice.none` if empty) + "Stimme testen"; speech rate 0.7–1.1; slow-mode rate; new words per day; sentences per day; level auto/manual; the iOS autocorrect tip; daily reminder (Notifications API — degrade gracefully, show `settings.reminder.unsupported` when not installed); export / import / reset; glossary note; install instructions.

## 4. Answer checker

```
normalise(s):
  trim, collapse spaces, NFC normalise
  keep case (case matters here!)
  keep ä ö ü ß (do NOT fold to ae/oe/ue/ss — that is a mistake we want to catch)
  strip terminal punctuation for single words; keep commas and full stops for sentences
  unify quotes „“ " and dashes
```
Correct = `normalise(typed) === normalise(expected)`.

Otherwise compute a character-level diff (Levenshtein with backtrace, or Myers) between typed and expected and mark insertions/deletions/substitutions. Then classify the **first** detected mistake type using the rules below, in order; record the item under that type (one type per attempt, the most specific wins):

| order | type id | condition |
|---|---|---|
| 1 | `artikel` | nouns only: first token differs and both are in {der, die, das} |
| 2 | `plural` | nouns only: text after the comma differs, everything before is correct |
| 3 | `das-dass` | a token `das`↔`dass` substitution |
| 4 | `seit-seid` | `seit`↔`seid` |
| 5 | `eszett` | `ß`↔`ss` or `ß`↔`s` |
| 6 | `umlaut` | `ä/ö/ü`↔`a/o/u` or `ae/oe/ue` |
| 7 | `konjunktiv` | umlaut mismatch inside {hätte, wäre, könnte, müsste, dürfte, wüsste, käme, gäbe, würde, bräuchte, ließe} |
| 8 | `ie-ei` | `ie`↔`ei` |
| 9 | `ck-tz` | `ck`↔`k/kk`, `tz`↔`z/zz` |
| 10 | `doppelkonsonant` | a doubled consonant single in typed, or the reverse |
| 11 | `dehnungs-h` | an `h` after a vowel missing or added |
| 12 | `ig-ich-isch` | word ending `ig/ich/isch/lich` differs |
| 13 | `partizip` | expected starts with `ge` and typed differs in the ending `-t/-en` or stem vowel |
| 14 | `trennbar` | typed has a space or `ge` in another position than expected for a tagged separable verb |
| 15 | `nominalisierung` | expected word after `das/zum/beim/am/etwas/nichts/alles/viel` is capitalised, typed is not |
| 16 | `grossschreibung` | only case differs (anywhere) |
| 17 | `komma` | sentences: only commas differ |
| 18 | `kompositum` | typed contains a space/hyphen inside an expected single word ≥ 10 chars, or a linking `s/n/en` differs |
| 19 | `adjektivendung` | sentences/phrases: a token ending in `-e/-en/-er/-es/-em` differs only in that ending |
| 20 | `fremdwort` | `ph/th/rh/y/qu/-tion/-enz` spelt phonetically (`f/t/r/i/kw/-zion/-ens`) |
| — | `sonstiges` | anything else (no card in Fehler, counted in totals) |

Unit-test the checker with at least these pairs: `Schlussel/Schlüssel → umlaut`, `Strasse/Straße → eszett`, `fleisig/fleißig → eszett`, `veil/viel → ie-ei`, `die Schlüssel, die Schlüssel/der Schlüssel, die Schlüssel → artikel`, `das Schlüssel, die Schlüsseln/der Schlüssel, die Schlüssel → artikel` (first wins), `Ich glaube das er kommt./Ich glaube, dass er kommt. → das-dass` (before komma), `ich glaube, dass er kommt./Ich glaube, dass er kommt. → grossschreibung`, `aufgestanden/auf gestanden → trennbar`, `Kranken Versicherung/Krankenversicherung → kompositum`, `Ritmus/Rhythmus → fremdwort`, `hatte/hätte → konjunktiv` (not plain umlaut), `wichtich/wichtig → ig-ich-isch`, `Bet/Bett → doppelkonsonant`, `Zuker/Zucker → ck-tz`, `faren/fahren → dehnungs-h`, `etwas neues/etwas Neues → nominalisierung`.

## 5. Spaced repetition

Leitner boxes per item (word or sentence), intervals in days: **0 (same session), 1, 3, 7, 14, 30, 60, 120**.
- Correct on first attempt → box + 1. Correct after retyping → stays. Marked wrong (3 failures) → box 0, re-queued at the end of the current session.
- Mastered = box ≥ 6 (interval 60+) → green dot. Learning = box 1–5. New = never seen.
- Due = `next_due <= today` (midnight boundary). Cap reviews per session at 40; overflow waits until tomorrow, oldest due first.
- Drill-only sessions (from Fehler) don't change boxes unless the item is also in the learner's set.

New-word selection: items of the current level with `box === undefined`, ordered by `id` within level (the files are ordered from easiest to hardest topics). Words whose German Daily `daily_day` is ahead of the learner's German Daily progress are **not** deprioritised — the apps are independent; just show the chip.

## 6. Levels

- Start A1. Rolling accuracy = first-try correct over the last 100 answered items of the current level.
- Unlock next level when rolling accuracy ≥ 90 % **and** ≥ 200 items of the level have been seen **and** ≥ 14 session days at the level. Show `summary.levelup` once.
- After unlock, new words come 70 % from the new level and 30 % from the old until the old level's words are all seen.
- Manual override in Einstellungen (any level up or down). Reviews from all levels always come back.
- Sentences follow the current level; one of the daily three may come from one level below.

## 7. Audio

```js
const u = new SpeechSynthesisUtterance(text);
u.lang = 'de-DE'; u.voice = chosenVoice; u.rate = slow ? 0.6 : settings.rate; speechSynthesis.cancel(); speechSynthesis.speak(u);
```
- Load voices on `voiceschanged` too (iOS is lazy). Prefer a voice whose name contains "Anna", "Helena", "Martin" or "Petra" if present; otherwise the first `de-DE`.
- iOS requires a user gesture before the first utterance: start the session with the Start tap and speak the first item from that handler.
- For nouns speak `"der Schlüssel, die Schlüssel"` with a 300 ms pause at the comma (split into two utterances).
- Show the `settings.voice.none` message if no `de-*` voice exists.

## 8. Storage

`localStorage` key `german-spelling/v1`:
```json
{"version":1,"settings":{...},"items":{"w0183":{"box":3,"next_due":"2026-12-25","seen":5,"wrong":2,"last":"2026-12-22"}},
 "attempts":[{"t":"2026-12-22T08:14:03Z","item":"w0183","typed":"der Schlussel, die Schlussel","ok":false,"type":"umlaut","first":true}],
 "sessions":[{"date":"2026-12-22","items":29,"correct":26,"firsttry":22,"level":"A1","minutes":11}],
 "level":"A1","streak":{"current":14,"best":21,"last":"2026-12-22"}}
```
Keep `attempts` to the last 3,000 (older ones are aggregated into `items`). Export writes this object as a `.json` download; import validates `version` and replaces after `settings.import.confirm`.

## 9. Design

Follow `design/*.html` (static exports of the agreed mockups) and `design/README.md`. Light and dark via `prefers-color-scheme`.

| token | light | dark |
|---|---|---|
| ground | `#FBF7F2` | `#1A1614` |
| card | `#FFFFFF` | `#262120` |
| border | `#EADFD3` | `#3A322E` |
| text | `#1C1917` | `#F5EFE8` |
| muted | `#6B6560` | `#B5ABA2` |
| accent (actions, progress, active tab, badges) | `#D2691E` | `#E07A2F` |
| accent tint | `#FBEBDD` | `#4A2A14` |
| wrong letter (always underlined too) | `#A61B1B` | `#E05252` |
| correct / mastered | `#2E7D32` | `#4CAF50` |

Fonts: Inter (UI) and Source Serif 4 (all German the learner types or reads) — self-host the woff2 files in `/fonts` so the app works offline; fall back to system fonts. Orange is never a status colour; red means wrong, green means right. Touch targets ≥ 44 px. No emoji, no mascots, no confetti. Respect `prefers-reduced-motion`.

## 10. Repo layout

```
index.html            app shell, tab bar
manifest.json  sw.js  icons/ (192, 512, apple-touch-icon 180)
css/app.css
js/app.js             router, state, day boundary
js/data.js            loads data/*.json, caches in memory
js/session.js         builds the daily session
js/checker.js         normalise, diff, classify   ← unit-tested
js/srs.js             Leitner boxes, due items, level logic
js/speech.js          voices, speak, slow mode
js/store.js           localStorage, export/import, migrations
js/i18n.js            ui_strings lookup + long-press glossary
js/views/home.js  drill.js  mistakes.js  words.js  settings.js
data/                 the four JSON files (copy as-is)
design/               mockups (reference only, not served)
tests/checker.test.html   runs in the browser, no framework
```

## 11. Definition of done

1. `python3 -m http.server` → open on iPhone over the LAN → Start → hear a word → type → get corrected → session completes → Heute shows the result.
2. Add to Home Screen; airplane mode; app loads and runs a full session offline.
3. `tests/checker.test.html` passes all pairs in §4.
4. Mistake made yesterday appears under Fehler with the right type; its drill starts.
5. Export → reset → import restores streak, boxes and level.
6. No network request after first load except the fonts and data you serve yourself. No console errors.
7. Dark mode follows iOS. Long-press on "Üben" shows "Practise".

## 12. Build order

1. Data loading + store + Heute (static numbers) + tab bar → push to GitHub Pages, install on phone.
2. Speech + drill screen with words only, exact-match checking.
3. Checker with diff and classification + tests.
4. Korrektur panel, SRS, session builder, summary.
5. Sentences and drills; Fehler and Wörter tabs.
6. Levels, Einstellungen, export/import, reminder, dark mode, long-press glossary, service worker.

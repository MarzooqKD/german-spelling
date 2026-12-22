# German Spelling — handoff for Claude Code

Personal German spelling trainer (hear → type → letter-by-letter correction), iPhone PWA, A1 → B2, zero cost.

```
BRIEF.md              read first: constraints, screens, checker, SRS, levels, design tokens, build order
data/words.json       1,463 words with article, plural, level, spelling tags, German Daily links
data/sentences.json   1,155 dictation sentences (A1–B1 shared with German Daily, B2 original)
data/drills.json      20 mistake types with German rules, English glosses and drill words
data/ui_strings.json  all interface strings, German with English gloss for long-press
design/               six screen mockups as plain HTML + README
src/                  the word/sentence source lists and the Python scripts that built data/ (reference only)
```

How to start: open this folder in VS Code, start Claude Code, and say:
"Read README.md and BRIEF.md, then the four files in data/, then open design/Main.html. Show me your plan for build step 1 before writing code."

Sibling projects: German Daily (sentences.json ids `dNNNsN` match `daily_id` here) and German Reader.

"""Build data/words.json from src/words_*.txt and German Daily sentences.json.

Run:  python3 -I src/build_words.py [path/to/german-daily/sentences.json]
"""
import json, re, sys, collections, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DAILY = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

ARTICLES = ("der ", "die ", "das ")

def tags_for(form: str, is_noun: bool, plural: str) -> list:
    """Rule-based spelling-difficulty tags. form = the word without its article."""
    t = []
    low = form.lower()
    if re.search(r"[äöü]", low): t.append("umlaut")
    if "ß" in low: t.append("eszett")
    if re.search(r"(ss)", low): t.append("ss")
    if re.search(r"ie", low): t.append("ie")
    if re.search(r"ei", low): t.append("ei")
    if re.search(r"([bcdfgklmnprstz])\1", low): t.append("doppelkonsonant")
    if re.search(r"(ck|tz)", low): t.append("ck-tz")
    if re.search(r"[aeiouäöü]h(?=[^aeiouäöü]|$)", low) or "ieh" in low: t.append("dehnungs-h")
    if re.search(r"(aa|ee|oo)", low): t.append("doppelvokal")
    if re.search(r"(ig|ich|isch|lich)$", low): t.append("ig-ich-isch")
    if "v" in low: t.append("v-f")
    if (is_noun and re.search(r"(ph|th|rh|y|qu|eau|age$|ment$|eur$|ant$|ent$|enz$|anz$|tion$|ie$|ee$|ieren$)", low)) or re.search(r"(ph|rh|yl|ys|ym|yp|qu|ieren$|iv$|ell$)", low): t.append("fremdwort")
    if "-" in form: t.append("bindestrich")
    if is_noun: t.append("großschreibung")
    if is_noun and len(form) >= 12: t.append("kompositum")
    if is_noun and re.search(r"(s|es|n|en|er)[A-ZÄÖÜ]", form): t.append("fugenelement")
    if plural and re.search(r"[äöü]", plural) and not re.search(r"[äöü]", form): t.append("plural-umlaut")
    if is_noun and plural and plural.split(" ", 1)[-1] == form: t.append("plural-gleich")
    if re.fullmatch(r"(ge|be|ver|er|ent|emp|zer|miss)?[a-zäöüß]+", low) and not is_noun and re.search(r"(ab|an|auf|aus|ein|mit|nach|vor|zu|zurück|weg|fern|um|durch|fest|statt|weiter|teil)[a-zäöüß]{4,}$", low): t.append("trennbar")
    if low.startswith("sich "): t.append("reflexiv")
    if not is_noun and form[:1].isupper(): t.append("großschreibung")
    return sorted(set(t))

def load(level: str):
    rows = []
    for line in (ROOT / "src" / f"words_{level}.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"): continue
        parts = line.split("|")
        if len(parts) != 4:
            raise SystemExit(f"bad line in {level}: {line}")
        de, plural, en, topic = [p.strip() for p in parts]
        is_noun = de.startswith(ARTICLES)
        article = de[:3] if is_noun else None
        form = de[4:] if is_noun else de
        rows.append(dict(de=de, form=form, article=article, plural=plural or None, en=en, level=level, topic=topic, pos="noun" if is_noun else None))
    return rows

def main():
    daily = []
    if DAILY and DAILY.exists():
        daily = json.load(open(DAILY, encoding="utf-8"))["sentences"]
    seen = {}
    out = []
    dupes = []
    for level in ("A1", "A2", "B1", "B2"):
        for r in load(level):
            key = r["de"]
            if key in seen:
                dupes.append((r["de"], seen[key], level)); continue
            seen[key] = level
            r["tags"] = tags_for(r["form"], r["pos"] == "noun", r["plural"] or "")
            # link a German Daily example containing the form as a whole word
            ex = None
            pat = re.compile(r"(?<![\wäöüÄÖÜß])" + re.escape(r["form"]) + r"(?![\wäöüÄÖÜß])")
            for s in daily:
                if pat.search(s["de"]):
                    ex = dict(de=s["de"], en=s["en"], daily_id=s["id"], daily_day=s["day"]); break
            r["example"] = ex
            r["id"] = f"w{len(out)+1:04d}"
            out.append(r)
    counts = collections.Counter(w["level"] for w in out)
    nouns = sum(1 for w in out if w["pos"] == "noun")
    linked = sum(1 for w in out if w["example"])
    tagc = collections.Counter(t for w in out for t in w["tags"])
    meta = dict(
        title="German Spelling",
        description="Words for hear-and-type spelling drills, A1 to B2, chosen for spelling difficulty. Nouns carry article and plural.",
        levels=dict(counts), words=len(out), nouns=nouns, linked_to_german_daily=linked,
        tags=dict(sorted(tagc.items())),
        fields="id, de (with article for nouns), form, article, plural, en, level, topic, pos, tags, example{de,en,daily_id,daily_day}|null",
    )
    (ROOT / "data").mkdir(exist_ok=True)
    json.dump(dict(meta=meta, words=out), open(ROOT / "data" / "words.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False, indent=1))
    if dupes:
        print("skipped duplicates (word, first level, repeat level):")
        for d in dupes: print("  ", d)

if __name__ == "__main__":
    main()

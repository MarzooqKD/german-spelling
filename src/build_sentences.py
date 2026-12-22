"""Build data/sentences.json: German Daily's 1,095 sentences (A1–B1) + src/sentences_B2.txt.

Run:  python3 -I src/build_sentences.py path/to/german-daily/sentences.json
"""
import json, re, sys, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parent.parent
DAILY = pathlib.Path(sys.argv[1])

def sentence_tags(de: str) -> list:
    t = set()
    low = de.lower()
    if re.search(r"[äöü]", low): t.add("umlaut")
    if "ß" in low: t.add("eszett")
    if re.search(r"\bdass\b", low): t.add("das-dass")
    if re.search(r"\bdas\b", low) and re.search(r"\b(dass|,)", low): t.add("das-dass")
    if re.search(r"\bseit\b|\bseid\b", low): t.add("seit-seid")
    if "," in de: t.add("komma")
    if re.search(r"\b(weil|dass|wenn|obwohl|nachdem|bevor|damit|sodass|während|ob|als)\b", low): t.add("nebensatz")
    if re.search(r"\b(hätte|wäre|könnte|müsste|würde|sollte|dürfte|wüsste|käme|gäbe)\w*", low): t.add("konjunktiv")
    if re.search(r"\b(wird|wurde|wurden|worden|werden)\b", low) and re.search(r"\bge\w+(t|en)\b", low): t.add("passiv")
    if re.search(r"\b(hat|habe|haben|hast|ist|bin|sind|bist|seid)\b .*\b(ge\w+(t|en)|\w+iert)\b", low): t.add("perfekt")
    if re.search(r"\bSie\b|\bIhnen\b|\bIhr\w*\b", de): t.add("sie-form")
    if re.search(r"\b\w{14,}\b", de): t.add("kompositum")
    if re.search(r"\b(etwas|nichts|viel|wenig|alles) [A-ZÄÖÜ]\w+", de): t.add("nominalisierung")
    if re.search(r"\b(das|zum|beim|am|im) [A-ZÄÖÜ]\w+(en|e)\b", de): t.add("nominalisierung")
    if re.search(r"[0-9]", de): t.add("zahlen")
    if re.search(r"[„“\"]", de): t.add("anführungszeichen")
    words = len(re.findall(r"[\wäöüÄÖÜß]+", de))
    if words >= 12: t.add("lang")
    return sorted(t)

def main():
    daily = json.load(open(DAILY, encoding="utf-8"))["sentences"]
    out = []
    for s in daily:
        words = len(re.findall(r"[\wäöüÄÖÜß]+", s["de"]))
        out.append(dict(id="s" + s["id"][1:], level=s["level"], de=s["de"], en=s["en"], words=words,
                        tags=sentence_tags(s["de"]), source="german-daily", daily_id=s["id"], daily_day=s["day"], theme=s.get("theme")))
    n = 0
    for line in (ROOT / "src" / "sentences_B2.txt").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"): continue
        de, en = [p.strip() for p in line.split("|", 1)]
        n += 1
        words = len(re.findall(r"[\wäöüÄÖÜß]+", de))
        out.append(dict(id=f"sB2_{n:03d}", level="B2", de=de, en=en, words=words, tags=sentence_tags(de), source="original", daily_id=None, daily_day=None, theme="B2"))
    counts = collections.Counter(s["level"] for s in out)
    avg = {lvl: round(sum(s["words"] for s in out if s["level"] == lvl) / counts[lvl], 1) for lvl in counts}
    tagc = collections.Counter(t for s in out for t in s["tags"])
    meta = dict(title="German Spelling – Diktatsätze", description="Sentences for hear-and-type dictation. A1–B1 come from German Daily (same ids, so both apps stay in step); B2 sentences are original.",
                levels=dict(counts), avg_words=avg, sentences=len(out), tags=dict(sorted(tagc.items())))
    json.dump(dict(meta=meta, sentences=out), open(ROOT / "data" / "sentences.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(meta, ensure_ascii=False, indent=1))

if __name__ == "__main__":
    main()

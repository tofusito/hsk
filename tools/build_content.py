"""Compile <pack>/NN/topic.json into <pack>/NN/data.json plus audio. Fails loudly on any inconsistency.

build_content.py 101 102                     the public topics in content/
build_content.py --pack private/pack 101    a private overlay on top of the public topic
build_content.py --redo nihao,mao 101      record those items again
build_content.py --check 101                only look for mistakes, with no audio (public topic and overlay)"""
import argparse, os, sys, json, re, hashlib, subprocess, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pinyin import chunks, curled, plain, split, spoken
from voz import ROOT          # also makes the voice libraries importable
import numpy as np
BASE, HUMAN = ROOT + "/content", ROOT + "/cache/human/"
PUNCT = "！？。，、："
SR = 24000
F, M = [45, 3, 20], [58, 99]          # Kokoro voices, preferred first
err = []


def tokens(t):
    """'你们/nǐmen 好/hǎo ！' -> [word | punctuation]"""
    out = []
    for x in t.split():
        if x in PUNCT: out.append(x); continue
        h, p = x.split("/")
        s = split(p)
        if not chunks(h, s): err.append(f"{x}: {len(h)} characters, {len(s)} syllables")
        out.append({"h": h, "p": p, "s": s})
    return out


def tones(toks):
    """Adds spoken tones: 1-4, 5 neutral, 6 = half third (before another tone)."""
    chars, base, br = "", [], []
    for x in toks:
        if isinstance(x, str): br.append(len(chars)); continue
        chars += "".join(c[0] for c in chunks(x["h"], x["s"])); base += [plain(s)[1] for s in x["s"]]
    sp = spoken(chars, base, br)
    n = len(sp)
    shown = [6 if t == 3 and i + 1 < n and i + 1 not in br else t for i, t in enumerate(sp)]
    i = 0
    for x in toks:
        if isinstance(x, str): continue
        k = len(x["s"]); x["t"] = shown[i:i + k]; x["_v"] = sp[i:i + k]; i += k


def load(path):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).copy()


def clean(a):
    """Trim silence, level loudness, short fades."""
    w = SR // 100
    e = np.sqrt(np.convolve(a ** 2, np.ones(w) / w, "same"))
    on = np.where(e > .04 * e.max())[0]
    a = a[max(0, on[0] - int(.06 * SR)):on[-1] + int(.12 * SR)].copy()
    r = np.sqrt((a[np.abs(a) > .02 * np.abs(a).max()] ** 2).mean())
    a *= min(.11 / r, .93 / np.abs(a).max())
    f = int(.012 * SR); a[:f] *= np.linspace(0, 1, f); a[-f * 3:] *= np.linspace(1, 0, f * 3)
    return a


def end(a):
    """Moment the voice fades, so the last stroke fills with the vowel and not with the tail."""
    w = SR // 50
    e = np.sqrt(np.convolve(a ** 2, np.ones(w) / w, "same"))
    return round(float(np.where(e > .16 * e.max())[0][-1] / SR), 2)


def store(a, pack, rel):
    from voz import mp3
    tmp = f"{ROOT}/cache/.{os.getpid()}.mp3"; mp3(a, SR, tmp, 56)
    b = open(tmp, "rb").read(); os.remove(tmp)
    name = f"{rel}.{hashlib.sha1(b).hexdigest()[:8]}.mp3"
    os.makedirs(os.path.dirname(f"{pack}/{name}"), exist_ok=True)
    for old in glob.glob(f"{glob.escape(pack)}/{rel}.????????.mp3"):
        if not old.endswith(name): os.remove(old)
    open(f"{pack}/{name}", "wb").write(b)
    return name


SAME = {}
def sound(txt):
    """Toneless reading of recognised characters, so homophones count as correct."""
    if not SAME:
        rev = {}
        from voz import K, SYL
        from pinyin import phonemes
        for s in SYL: rev.setdefault(" ".join(phonemes(s)), s)
        for l in open(K + "lexicon-zh.txt"):
            a = l.split()
            if len(a) > 2 and len(a[0]) == 1 and a[0] not in SAME:
                SAME[a[0]] = rev.get(" ".join(a[1:-1]), "?"), a[-1]
    return [SAME.get(c, ("?", "0")) for c in txt]


def heard_ok(heard, hz, want):
    if any(map(curled, want)): return heard == hz or [s for s, _ in sound(heard) if s != "er"] == [s[:-1] if curled(s) else s for s in want]
    return heard == hz or [s for s, _ in sound(heard)] == want


def starts(heard, want):
    """The recogniser writes the -r ending as one more character, which starts no syllable."""
    txt, at = heard
    return [x for c, x in zip(txt, at) if c != "儿" or not any(map(curled, want))]


def marks(at, n, dur):
    """Start of each syllable in seconds; even split when the recogniser does not line up."""
    if len(at) == n and all(b > a for a, b in zip(at, at[1:])): return [round(max(0, x - .04), 2) for x in at]
    return [round(.03 + i * (dur - .1) / n, 2) for i in range(n)]


KEYS = {"id", "t", "py", "es", "hint", "g", "pg", "ex", "img", "hz", "syl", "note", "v", "ok", "syn"}


def picture(name):
    """Numbers are drawn as text, the rest are the one-color drawings in content/art."""
    if name.isdigit(): return name
    f = f"{BASE}/art/{name}.svg"
    if not os.path.exists(f): err.append(f"picture {name}: no {f}"); return ""
    return open(f).read().strip()


def read(f):
    return json.load(open(f)) if os.path.exists(f) else {}


def build(pack, n, redo=(), check=False):
    """An overlay pack may lean on everything the public topic already teaches."""
    if not check: from voz import Voice
    D, over = f"{pack}/{n}/", pack != BASE
    src, base = json.load(open(D + "topic.json")), {} if not over else build(BASE, n, check=True) if check else read(f"{BASE}/{n}/data.json")
    if over and not base: sys.exit(f"build the public topic {n} first")
    done = f"{ROOT}/cache/{'over' if over else 'open'}-{n}.jsonl"  # what an interrupted run had recorded
    keep = {i["id"]: i for i in read(D + "data.json").get("items", []) + ([json.loads(l) for l in open(done)] if os.path.exists(done) else [])}
    known = {i["id"]: i for i in base.get("items", [])}
    seen = set(base.get("words", []))
    for p in {BASE, pack}:
        for f in glob.glob(p + "/[0-9][0-9][0-9]/topic.json"):
            if f.split("/")[-2] < n: seen |= {x.split("/")[0] for i in read(f)["items"] for x in i["t"].split() if "/" in x}
    voice, notes, items, ids = None, [], [], set(known)
    texts, words = {i["zh"]: i["id"] for i in known.values() if "same" not in i}, set()
    groups = {**base.get("groups", {}), **src["groups"]}
    for it in src["items"]:
        for k in set(it) - KEYS: err.append(f"{it['id']}: unknown field {k}")
        try: w = tokens(it["t"]); tones(w)
        except Exception as x: err.append(f"{it['id']}: {x}"); continue
        ws = [x for x in w if not isinstance(x, str)]
        if it["id"] in ids: err.append(f"{it['id']}: repeated id")
        ids.add(it["id"])
        if it["g"] in ("extra", "texto"):
            for x in ws:
                if x["h"] not in words | seen: err.append(f"{it['id']}: {x['h']} has not been taught")
        words |= {x["h"] for x in ws}
        hz = "".join(x["h"] for x in ws)
        seq = []
        for x in w: seq += [x] if isinstance(x, str) else [(plain(s)[0], v) for s, v in zip(x["s"], x["_v"])]
        syl = [s for x in ws for s in x["s"]]
        want = [plain(s)[0] for s in syl]
        rec = {k: it[k] for k in ("id", "es", "hint", "g", "pg", "ex", "hz", "note", "v") if k in it}
        if "img" in it: rec["pic"] = picture(it["img"])
        if "py" in it and re.sub(r"[\s！!?.,]", "", it["py"]).lower() != "".join(x["p"] for x in ws).lower(): err.append(f"{it['id']}: py differs")
        rec["w"] = [x if isinstance(x, str) else {k: x[k] for k in "hpst"} for x in w]
        rec["py"], rec["zh"] = it.get("py") or " ".join(x["p"] for x in ws), hz
        if hz in texts and not it.get("syn"): rec["same"] = texts[hz]
        else: texts[hz] = it["id"]
        for o in it.get("ok", []):
            if not o or o == hz: err.append(f"{it['id']}: useless alternative {o!r}")
        rec["ok"] = it.get("ok", [])
        rec["k"] = key = hashlib.sha1(json.dumps([it["t"], it.get("v"), it.get("syl")] + ([1] if it.get("syn") else [])).encode()).hexdigest()[:10]
        if check: items.append(rec); continue
        # a person when there is a recording: of the word, or of its only syllable. "syn": the word recording has another reading (上 shàng for shang)
        single, loose = HUMAN + f"word/{hz}.mp3", HUMAN + f"syl/{want[0].replace('ü', 'v')}{plain(syl[0])[1]}.mp3"
        if it.get("syl") or len(syl) == 1 and (it.get("syn") or not os.path.exists(single)): single = loose
        human = len(ws) == 1 and w == ws and os.path.exists(single) and not (it.get("syn") and single != loose)
        o = keep.get(it["id"])
        if o and o.get("k") == key and it["id"] not in redo and (o["src"] == "human") == human and os.path.exists(f"{pack}/{o['a']}"):
            rec.update({k: o[k] for k in ("a", "m", "src")}); items.append(rec); continue
        voice = voice or Voice()
        if human:
            a = clean(load(single)); rec["src"] = "human"
            ha = voice.hear(a, SR)
        else:
            best = None
            for sid, pace in ((v, p) for p in (.92, 1, .85) for v in (M if it.get("v") == "m" else F)):
                tail = [] if isinstance(seq[-1], str) else ["。"]
                x, sr = voice.say(seq + tail, sid, pace); assert sr == SR
                x = clean(x); h = voice.hear(x, SR); good = heard_ok(h[0], hz, want)
                if best is None or good: best = (sid, x, h)
                if good: break
            sid, a, ha = best; rec["src"] = f"k{sid}"
        if not heard_ok(ha[0], hz, want): notes.append(f"{it['id']} [{rec['src']}] {hz} heard as {ha[0]!r}")
        rec["a"] = store(a, pack, f"{n}/audio/{it['id']}")
        rec["m"] = marks(starts(ha, want), len(syl), end(a)) + [end(a)]
        items.append(rec)
        with open(done, "a") as f: f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    by = {**known, **{i["id"]: i for i in items}}

    # loose syllables: the tone drills, the sound table and the "which one" exercises
    need = {f"{s}{t}" for s in src.get("tones_syl", []) for t in (1, 2, 3, 4)}
    for no in src["notes"]:
        for b in no["body"]: need |= {f for _, f in b.get("sounds", [])}
    need |= {e["syl"] for e in src["exercises"] if e["k"] == "hear"}
    syls = {}
    for s in sorted(need):
        f = glob.glob(f"{pack}/syl/{s}.????????.mp3")
        if f: syls[s] = os.path.relpath(f[0], pack); continue
        if not os.path.exists(HUMAN + f"syl/{s}.mp3"): err.append(f"syllable {s}: no recording"); continue
        if check: continue
        syls[s] = store(clean(load(HUMAN + f"syl/{s}.mp3")), pack, f"syl/{s}")

    # references
    def ref(i, where):
        if i not in by: err.append(f"{where}: unknown item {i}")
    for i in items:
        if "ex" in i: ref(i["ex"], i["id"])
        if i["g"] not in groups and i["g"] != "texto": err.append(f"{i['id']}: group {i['g']}")
    dl = {d["id"] for d in base.get("dialogues", []) + src["dialogues"]}
    for d in src["dialogues"]: [ref(l[1], d["id"]) for l in d["lines"]]
    nid = {x["id"] for x in base.get("notes", []) + src["notes"]}
    for x in src["notes"]:
        for b in x["body"]: [ref(i, x["id"]) for i in b.get("ex", []) + b.get("tones", [])]
    ex = []
    for k, e in enumerate(src["exercises"]):
        w = f"exercise {k} {e['k']}"
        if len(set(e.get("opts", []))) != len(e.get("opts", [])): err.append(w + ": repeated option")
        if e["k"] == "gap":
            ref(e["ask"], w)
            if e["ask"] not in by: continue
            hole = [x for x in by[e["ask"]]["w"] if not isinstance(x, str)][e["hole"]]
            if any(len(tokens(o)) != 1 for o in e["opts"]): err.append(w + ": an option is one word")
            os_ = [tokens(o)[0] for o in e["opts"]]
            for o in os_: tones([o]); o.pop("_v")
            right = [i for i, o in enumerate(os_) if o["h"] == hole["h"]]
            if len(right) != 1: err.append(w + ": answer not among the options")
            for o in os_:
                if o["h"] not in words | seen: err.append(f"{w}: {o['h']} has not been taught")
            e = {**e, "opts": os_, "right": right[0] if right else 0}
        if e["k"] == "turn":
            ref(e["c"], w)
            if e["c"] not in by: continue
            goal = [x["h"] for x in by[e["c"]]["w"] if not isinstance(x, str)]
            start, more = tokens(e["from"]), [tokens(o)[0] for o in e.get("with", [])]
            tones(start); [tones([x]) for x in more]; [x.pop("_v") for x in start + more if not isinstance(x, str)]
            have = [x["h"] for x in start if not isinstance(x, str)]
            if have == goal or len(goal) < 2: err.append(w + ": nothing to change")
            for h in have + [o["h"] for o in more]:
                if h not in words | seen: err.append(f"{w}: {h} has not been taught")
            if set(goal) & {o["h"] for o in more}: err.append(w + ": `with` repeats a word of the answer")
            e = {"k": "turn", "c": e["c"], "from": start, "do": e["do"], "with": more}
        if e["k"] == "which":
            ref(e["ask"], w)
            if e["ask"] not in by: continue
            if e["c"] not in nid: err.append(w + ": unknown note")
            bad = [tokens(b) for b in e["bad"]]
            for b in bad:
                tones(b); [x.pop("_v") for x in b if not isinstance(x, str)]
                for x in b:
                    if not isinstance(x, str) and x["h"] not in words | seen: err.append(f"{w}: {x['h']} has not been taught")
            told = ["".join(x["h"] for x in b if not isinstance(x, str)) for b in bad]
            if len(set(told)) != 3 or {by[e["ask"]]["zh"], *by[e["ask"]]["ok"]} & set(told): err.append(w + ": three different wrong sentences")
            e = {**e, "bad": bad}
        if e["k"] in ("dialog", "reply") and len(e["opts"]) != 4: err.append(w + ": four options, the right one first")
        if e["k"] == "reply" and e["c"] not in dl: err.append(w + ": unknown dialogue")
        if e["k"] == "reply": [ref(o, w) for o in e["opts"] + [e["heard"]]]
        if e["k"] == "dialog" and e["d"] not in dl: err.append(w + ": unknown dialogue")
        if e["k"] == "quiz" and e["c"] not in nid: err.append(w + ": unknown note")
        if e["k"] not in ("gap", "quiz", "hear", "dialog", "reply", "turn", "which"): err.append(w + ": unknown kind")
        if "say" in e: ref(e["say"], w)
        ex.append(e)
    # every word can be tapped, so every word needs a meaning: its own item or a gloss
    told = {k.split("/")[0] for k in src.get("glosses", {})} | {i["zh"] for i in items if len([x for x in i["w"] if not isinstance(x, str)]) == 1}
    for p in {BASE, pack}:
        for f in glob.glob(p + "/[0-9][0-9][0-9]/topic.json"):
            if p != pack or f.split("/")[-2] != n:
                t = read(f); told |= {k.split("/")[0] for k in t.get("glosses", {})}
                told |= {i["t"].split()[0].split("/")[0] for i in t["items"] if sum("/" in x for x in i["t"].split()) == 1}
    for x in sorted(words - told): err.append(f"{x}: no meaning, add it to glosses")
    if err: print("ERRORS\n" + "\n".join(err)); sys.exit(1)
    out = {k: src[k] for k in ("id", "tag", "dialogues", "notes", "groups", "glosses") if k in src}
    if "title" in src:
        t = tokens(src["title"]["t"]); tones(t); [x.pop("_v") for x in t if not isinstance(x, str)]
        out["title"] = {"w": t, "es": src["title"]["es"]}
    out.update(items=items, exercises=ex, syls=syls, tones_syl=src.get("tones_syl", []), words=sorted(words))
    if check: return out
    json.dump(out, open(D + "data.json", "w"), ensure_ascii=False, separators=(",", ":"))
    if os.path.exists(done): os.remove(done)
    used = {i["a"] for i in items}
    for f in glob.glob(D + "audio/*.mp3"):
        if os.path.relpath(f, pack) not in used: os.remove(f)
    size = sum(os.path.getsize(f) for f in glob.glob(pack + "/**/*.mp3", recursive=True))
    print(f"topic {n}: {len(items)} items, {len(ex)} exercises, {len(syls)} syllables, pack audio {size/1e6:.1f} MB")
    print("sources:", {s: sum(i["src"] == s for i in items) for s in sorted({i["src"] for i in items})})
    print("recogniser disagrees:", *(notes or ["nothing"]), sep="\n  ")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("topics", nargs="+"); a.add_argument("--pack", default=BASE); a.add_argument("--redo", default=""); a.add_argument("--check", action="store_true")
    a = a.parse_args()
    for n in a.topics:
        if a.check:
            mine = ROOT + "/private/pack"
            build(mine if os.path.exists(f"{mine}/{n}") else BASE, n, check=True); print(n, "ok")
        else: build(os.path.abspath(a.pack), n, a.redo.split(","))

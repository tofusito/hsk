"""Compile <pack>/NN/topic.json into <pack>/NN/data.json plus audio. Fails loudly on any inconsistency.

build_content.py 101 102                     the public topics in content/
build_content.py --pack private/pack 101    a private overlay on top of the public topic
build_content.py --redo nihao,mao 101      record those items again"""
import argparse, os, sys, json, re, hashlib, subprocess, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pinyin import plain, split, spoken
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
        if len(s) != len(h): err.append(f"{x}: {len(h)} characters, {len(s)} syllables")
        out.append({"h": h, "p": p, "s": s})
    return out


def tones(toks):
    """Adds spoken tones: 1-4, 5 neutral, 6 = half third (before another tone)."""
    chars, base, br = "", [], []
    for x in toks:
        if isinstance(x, str): br.append(len(chars)); continue
        chars += x["h"]; base += [plain(s)[1] for s in x["s"]]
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


def slower(a, k=.72):
    b = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", f"atempo={k}", "-f", "f32le", "-"],
                       input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).copy()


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
    return heard == hz or [s for s, _ in sound(heard)] == want


def marks(at, n, dur):
    """Start of each syllable in seconds; even split when the recogniser does not line up."""
    if len(at) == n and all(b > a for a, b in zip(at, at[1:])): return [round(max(0, x - .04), 2) for x in at]
    return [round(.03 + i * (dur - .1) / n, 2) for i in range(n)]


KEYS = {"id", "t", "py", "es", "hint", "g", "pg", "ex", "img", "hz", "syl", "note", "v", "ok"}


def picture(name):
    """Numbers are drawn as text, the rest are the one-color drawings in content/art."""
    if name.isdigit(): return name
    f = f"{BASE}/art/{name}.svg"
    if not os.path.exists(f): err.append(f"picture {name}: no {f}"); return ""
    return open(f).read().strip()


def read(f):
    return json.load(open(f)) if os.path.exists(f) else {}


def build(pack, n, redo=()):
    """An overlay pack may lean on everything the public topic already teaches."""
    from voz import Voice
    D, over = f"{pack}/{n}/", pack != BASE
    src, base = json.load(open(D + "topic.json")), read(f"{BASE}/{n}/data.json") if over else {}
    if over and not base: sys.exit(f"build the public topic {n} first")
    keep = {i["id"]: i for i in read(D + "data.json").get("items", [])}
    known = {i["id"]: i for i in base.get("items", [])}
    seen = set(base.get("words", []))
    for p in {BASE, pack}:
        for f in glob.glob(p + "/[0-9][0-9][0-9]/data.json"):
            if f.split("/")[-2] < n: seen |= set(read(f)["words"])
    voice, notes, items, ids = None, [], [], set(known)
    texts, words = {i["zh"]: i["id"] for i in known.values() if "same" not in i}, set()
    groups = {**base.get("groups", {}), **src["groups"]}
    for it in src["items"]:
        for k in set(it) - KEYS: err.append(f"{it['id']}: unknown field {k}")
        w = tokens(it["t"]); tones(w)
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
        if hz in texts: rec["same"] = texts[hz]
        else: texts[hz] = it["id"]
        for o in it.get("ok", []):
            if not o or o == hz: err.append(f"{it['id']}: useless alternative {o!r}")
        rec["ok"] = it.get("ok", [])
        rec["k"] = key = hashlib.sha1(json.dumps([it["t"], it.get("v"), it.get("syl")]).encode()).hexdigest()[:10]
        o = keep.get(it["id"])
        if o and o.get("k") == key and it["id"] not in redo and all(os.path.exists(f"{pack}/{o[x]}") for x in ("a", "b")):
            rec.update({k: o[k] for k in ("a", "b", "m", "n", "src")}); items.append(rec); continue
        voice = voice or Voice()
        single = HUMAN + f"word/{hz}.mp3"
        if it.get("syl"): single = HUMAN + f"syl/{want[0].replace('ü', 'v')}{plain(syl[0])[1]}.mp3"
        if len(ws) == 1 and w == ws and os.path.exists(single):
            a = clean(load(single)); b = clean(slower(a)); rec["src"] = "human"
            ha, hb = voice.hear(a, SR), voice.hear(b, SR)
        else:
            best = None
            for sid in (M if it.get("v") == "m" else F):
                tail = [] if isinstance(seq[-1], str) else ["。"]
                # the voice adds stray sounds when asked to speak slowly, so the slow file is a stretched copy
                x, sr = voice.say(seq + tail, sid, .92); assert sr == SR
                x = clean(x); y = clean(slower(x))
                r = [(x, voice.hear(x, SR)), (y, voice.hear(y, SR))]
                bad = sum(not heard_ok(h[0], hz, want) for _, h in r)
                if best is None or bad < best[0]: best = (bad, sid, r)
                if not bad: break
            (a, ha), (b, hb) = best[2]; rec["src"] = f"k{best[1]}"
        for tag, h in (("", ha), (" slow", hb)):
            if not heard_ok(h[0], hz, want): notes.append(f"{it['id']}{tag} [{rec['src']}] {hz} heard as {h[0]!r}")
        rec["a"] = store(a, pack, f"{n}/audio/{it['id']}"); rec["b"] = store(b, pack, f"{n}/audio/{it['id']}.s")
        rec["m"] = marks(ha[1], len(syl), end(a)) + [end(a)]
        rec["n"] = marks(hb[1], len(syl), end(b)) + [end(b)]
        items.append(rec)
    by = {**known, **{i["id"]: i for i in items}}

    # loose syllables: the tone drills, the sound table and the "which one" exercises
    need = {f"{s}{t}" for s in src.get("tones_syl", []) for t in (1, 2, 3, 4)}
    for no in src["notes"]:
        for b in no["body"]: need |= {f for _, f in b.get("sounds", [])}
    need |= {e["syl"] for e in src["exercises"] if e["k"] == "hear"}
    syls = {}
    for s in sorted(need):
        f, g = (glob.glob(f"{pack}/syl/{s}{x}.????????.mp3") for x in ("", ".s"))
        if f and g: syls[s] = [os.path.relpath(f[0], pack), os.path.relpath(g[0], pack)]; continue
        if not os.path.exists(HUMAN + f"syl/{s}.mp3"): err.append(f"syllable {s}: no recording"); continue
        a = clean(load(HUMAN + f"syl/{s}.mp3"))
        syls[s] = [store(a, pack, f"syl/{s}"), store(clean(slower(a)), pack, f"syl/{s}.s")]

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
        if len(set(e["opts"])) != len(e["opts"]): err.append(w + ": repeated option")
        if e["k"] == "gap":
            ref(e["ask"], w)
            if e["ask"] not in by: continue
            hole = [x for x in by[e["ask"]]["w"] if not isinstance(x, str)][e["hole"]]
            os_ = [tokens(o)[0] for o in e["opts"]]
            for o in os_: tones([o]); o.pop("_v")
            right = [i for i, o in enumerate(os_) if o["h"] == hole["h"]]
            if len(right) != 1: err.append(w + ": answer not among the options")
            for o in os_:
                if o["h"] not in words | seen: err.append(f"{w}: {o['h']} has not been taught")
            e = {**e, "opts": os_, "right": right[0] if right else 0}
        if e["k"] == "reply": [ref(o, w) for o in e["opts"] + [e["heard"]]]
        if e["k"] == "dialog" and e["d"] not in dl: err.append(w + ": unknown dialogue")
        if e["k"] == "quiz" and e["c"] not in nid: err.append(w + ": unknown note")
        if e["k"] not in ("gap", "quiz", "hear", "dialog", "reply"): err.append(w + ": unknown kind")
        if "say" in e: ref(e["say"], w)
        ex.append(e)
    if err: print("ERRORS\n" + "\n".join(err)); sys.exit(1)
    out = {k: src[k] for k in ("id", "tag", "dialogues", "notes", "groups") if k in src}
    if "title" in src:
        t = tokens(src["title"]["t"]); tones(t); [x.pop("_v") for x in t]
        out["title"] = {"w": t, "es": src["title"]["es"]}
    out.update(items=items, exercises=ex, syls=syls, tones_syl=src.get("tones_syl", []), words=sorted(words))
    json.dump(out, open(D + "data.json", "w"), ensure_ascii=False, separators=(",", ":"))
    used = {i[x] for i in items for x in ("a", "b")}
    for f in glob.glob(D + "audio/*.mp3"):
        if os.path.relpath(f, pack) not in used: os.remove(f)
    size = sum(os.path.getsize(f) for f in glob.glob(pack + "/**/*.mp3", recursive=True))
    print(f"topic {n}: {len(items)} items, {len(ex)} exercises, {len(syls)} syllables, pack audio {size/1e6:.1f} MB")
    print("sources:", {s: sum(i["src"] == s for i in items) for s in sorted({i["src"] for i in items})})
    print("recogniser disagrees:", *(notes or ["nothing"]), sep="\n  ")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("topics", nargs="+"); a.add_argument("--pack", default=BASE); a.add_argument("--redo", default="")
    a = a.parse_args()
    for n in a.topics: build(os.path.abspath(a.pack), n, a.redo.split(","))

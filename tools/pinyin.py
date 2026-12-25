"""Pinyin helpers: split words into syllables, read tones, apply tone sandhi, map to voice phonemes."""
import re, unicodedata

INI = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s"]
FIN = "a o e ai ei ao ou an en ang eng ong er i ia ie iao iu ian in iang ing iong u ua uo uai ui uan un uang ue ü üe".split()
MARK = {"\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4}
WHOLE = {"yi": "i", "ya": "ia", "ye": "ie", "yao": "iao", "you": "iu", "yan": "ian", "yin": "in", "yang": "iang",
         "ying": "ing", "yong": "iong", "wu": "u", "wa": "ua", "wo": "uo", "wai": "uai", "wei": "ui", "wan": "uan",
         "wen": "un", "wang": "uang", "weng": "ueng", "yu": "ü", "yue": "üe", "yuan": "üan", "yun": "ün"}
# finals -> phoneme symbols used by the Kokoro v1.1 Chinese lexicon
PH = {"a": "ㄚ", "o": "ㄛ", "e": "ㄜ", "ai": "ㄞ", "ei": "ㄟ", "ao": "ㄠ", "ou": "ㄡ", "an": "ㄢ", "en": "ㄣ", "ang": "ㄤ",
      "eng": "ㄥ", "ong": "中", "er": "ㄦ", "i": "ㄧ", "ia": "压", "ie": "ㄝ", "iao": "要", "iu": "又", "ian": "言", "in": "阴",
      "iang": "阳", "ing": "应", "iong": "用", "u": "ㄨ", "ua": "穵", "uo": "我", "uai": "外", "ui": "为", "uan": "万",
      "un": "文", "uang": "王", "ueng": "瓮", "ü": "ㄩ", "üe": "月", "üan": "元", "ün": "云"}
BP = dict(zip("b p m f d t n l g k h j q x zh ch sh r z c s".split(), "ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ"))


def plain(s):
    """'nǐ' -> ('ni', 3). ü is kept."""
    tone, out = 5, ""
    for ch in unicodedata.normalize("NFD", s.lower()):
        if ch in MARK:
            tone = MARK[ch]
        elif ch == "\u0308":
            out = out[:-1] + "ü"
        else:
            out += ch
    return out, tone


def parts(syl):
    """'nü' -> ('n', 'ü'); standard spelling rules undone."""
    if syl in WHOLE:
        return "", WHOLE[syl]
    ini = next((i for i in INI if syl.startswith(i)), "")
    fin = syl[len(ini):]
    if ini in ("j", "q", "x") and fin.startswith("u"):
        fin = "ü" + fin[1:]
    return ini, fin


def curled(syl):
    """nar, dianr: a syllable with the -r ending (儿 adds no syllable of its own)."""
    p = plain(syl)[0]
    return len(p) > 2 and p.endswith("r") and valid(p[:-1])


def chunks(chars, syls):
    """Characters of a word, one entry per syllable: 一点儿 -> 一, 点儿."""
    out, i = [], 0
    for s in syls:
        k = 2 if curled(s) and chars[i + 1:i + 2] == "儿" else 1
        out.append(chars[i:i + k]); i += k
    return out if i == len(chars) and all(out) else []


def valid(syl):
    if syl != "er" and syl.endswith("r"):
        return valid(syl[:-1])
    ini, fin = parts(syl)
    return fin in PH and (ini != "" or syl in WHOLE or fin[0] in "aoe")


def split(word):
    """'míngtiān' -> ['míng','tiān']. An apostrophe always cuts. Longest match, backtracking."""
    out = []
    for chunk in re.split(r"[\s'’]+", word.strip()):
        if not chunk:
            continue
        c = unicodedata.normalize("NFC", chunk)

        def go(i):
            if i == len(c):
                return []
            for j in range(min(len(c), i + 6), i, -1):
                p, _ = plain(c[i:j])
                marks = sum(m in MARK for m in unicodedata.normalize("NFD", c[i:j]))
                if marks > 1 or not valid(p):
                    continue
                # a syllable that starts with a vowel inside a word needs an apostrophe
                if i and p[0] in "aoe":
                    continue
                rest = go(j)
                if rest is not None:
                    return [c[i:j]] + rest
            return None
        r = go(0)
        if r is None:
            raise ValueError(f"pinyin not readable: {word!r}")
        out += r
    return out


def spoken(chars, tones, breaks=()):
    """Tones as pronounced. breaks = indexes that start a new phrase group (sandhi does not cross)."""
    t = list(tones)
    n = len(t)
    for i, ch in enumerate(chars):
        # 不 and 一 are written as they sound (bú kèqi, yí ge, yìqǐ), the way textbooks print them
        nxt = tones[i + 1] if i + 1 < n and i + 1 not in breaks else None
        if n > 1 and ch == "不" and tones[i] in (2, 4) and (tones[i] == 2) != (nxt == 4):
            raise ValueError(f"不 in {''.join(chars)}: bú before a fourth tone, bù elsewhere")
        if n > 1 and ch == "一" and (tones[i] == 2 and nxt not in (4, 5) or tones[i] == 4 and nxt not in (1, 2, 3)):
            raise ValueError(f"一 in {''.join(chars)}: yí before a fourth tone or ge, yì before the others")
    # third tones: pairs from the left inside each group
    i = 0
    while i < n - 1:
        if t[i] == 3 and tones[i + 1] == 3 and i + 1 not in breaks:
            t[i] = 2
        i += 1
    return t


def phonemes(syl):
    if curled(syl):
        return phonemes(syl[:-1]) + ["R"]
    ini, fin = parts(syl)
    if ini in ("zh", "ch", "sh", "r") and fin == "i":
        f = "十"
    elif ini in ("z", "c", "s") and fin == "i":
        f = "ㄭ"
    else:
        f = PH[fin]
    return ([BP[ini]] if ini else []) + [f]

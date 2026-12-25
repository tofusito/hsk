"""Local voice: exact syllable + tone synthesis, pitch check, recogniser check, MP3."""
import os, re, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
V = os.environ.get("VOICE_DIR", ROOT + "/cache/voice")
sys.path.insert(0, V + "/py")
import numpy as np, sherpa_onnx as s, lameenc
from pinyin import phonemes, plain, FIN, INI, WHOLE, valid
K = V + "/dl/kokoro-multi-lang-v1_1/"
A = V + "/dl/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/"
SYL = sorted({i + f for i in INI + [""] for f in FIN + ["ue"] if valid(i + f)} | set(WHOLE))
SYL += [s + "r" for s in SYL if s != "er" and len(s) > 1]
CODE = {}
_l = []
for k, syl in enumerate(SYL):
    for t in range(1, 6):
        c = chr(0x4E00 + 5 * k + t)
        CODE[syl, t] = c
        _l.append(f"{c} {' '.join(phonemes(syl))} {t}")
LEX = ROOT + "/cache/lexicon.txt"
open(f"{LEX}.{os.getpid()}", "w").write("\n".join(_l) + "\n"); os.replace(f"{LEX}.{os.getpid()}", LEX)


class Voice:
    def __init__(self, threads=int(os.environ.get("VOICE_THREADS", 6))):
        m = s.OfflineTtsModelConfig(num_threads=threads, kokoro=s.OfflineTtsKokoroModelConfig(
            model=K + "model.onnx", voices=K + "voices.bin", tokens=K + "tokens.txt", data_dir=K + "espeak-ng-data",
            lexicon=K + "lexicon-us-en.txt," + LEX))
        self.t = s.OfflineTts(s.OfflineTtsConfig(model=m, max_num_sentences=1))
        self.r = s.OfflineRecognizer.from_sense_voice(model=A + "model.int8.onnx", tokens=A + "tokens.txt",
                                                      num_threads=min(2, threads), language="zh", use_itn=False)

    def say(self, seq, sid, speed=1.0):
        """seq: [(syllable, tone) | punctuation]"""
        x = "".join(e if isinstance(e, str) else CODE[e] for e in seq)
        a = self.t.generate(x, sid=sid, speed=speed)
        return np.array(a.samples, dtype=np.float32), a.sample_rate

    def hear(self, a, sr):
        st = self.r.create_stream()
        pad = np.zeros(sr // 3, dtype=np.float32)
        st.accept_waveform(sr, np.concatenate([pad, a, pad]))
        self.r.decode_stream(st)
        res = st.result
        k = [(t, max(0, x - 1 / 3)) for t, x in zip(res.tokens, res.timestamps) if re.match(r"[\u4e00-\u9fff]", t)]
        return "".join(t for t, _ in k), [x for _, x in k]


def f0(a, sr, hop=.01):
    """Pitch track (autocorrelation). Returns times, Hz (nan when unvoiced)."""
    w, h = int(.04 * sr), int(hop * sr)
    lo, hi = int(sr / 420), int(sr / 65)
    out, ts, pk = [], [], np.abs(a).max() + 1e-9
    for i in range(0, len(a) - w - hi, h):
        x = a[i:i + w + hi]
        ts.append((i + w / 2) / sr)
        if np.abs(x[:w]).max() < .06 * pk:
            out.append(np.nan); continue
        y = x[:w]
        e = np.sqrt((y ** 2).sum())
        c = np.array([(y * x[L:L + w]).sum() / (e * np.sqrt((x[L:L + w] ** 2).sum()) + 1e-9) for L in range(lo, hi)])
        m = c.max()
        if m < .6:
            out.append(np.nan); continue
        cand = [j for j in range(1, len(c) - 1) if c[j] >= c[j - 1] and c[j] >= c[j + 1] and c[j] > .88 * m]
        out.append(sr / (lo + (cand[0] if cand else int(c.argmax()))))
    return np.array(ts), np.array(out)


def contour(a, sr):
    """5 pitch points in semitones around the clip median."""
    _, p = f0(a, sr)
    p = p[~np.isnan(p)]
    if len(p) < 6:
        return None
    st = 12 * np.log2(p / np.median(p))
    q = np.array_split(st[1:-1], 5)
    return [round(float(np.median(x)), 1) for x in q]


def mp3(a, sr, path, kbps=48):
    e = lameenc.Encoder(); e.set_bit_rate(kbps); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2)
    e.silence() if hasattr(e, "silence") else None
    b = e.encode((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()) + e.flush()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(b)

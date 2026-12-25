"""Download the human clips a topic needs (audio-cmn, CC BY-SA 4.0). Usage: fetch_human.py syl:ma1 word:你 ..."""
import sys, os, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
R = "https://raw.githubusercontent.com/hugolpz/audio-cmn/master/64k/"
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../cache/human/")
def get(x):
    k, n = x.split(":")
    os.makedirs(D + k, exist_ok=True)
    p = D + f"{k}/{n}.mp3"
    if os.path.exists(p): return None
    try:
        b = urllib.request.urlopen(R + ("syllabs/" if k == "syl" else "hsk/") + urllib.parse.quote(f"cmn-{n}.mp3"), timeout=30).read()
        open(p, "wb").write(b)
    except Exception as e: return f"{x}: {e}"
if __name__ == "__main__":
    with ThreadPoolExecutor(8) as ex: print([r for r in ex.map(get, sys.argv[1:]) if r] or "all present")

#!/bin/sh
# Everything for one topic: recordings, public pack, private overlay if there is one. topic.sh 102 [item,item to record again]
cd "$(dirname "$0")/.." || exit 1
python3 - "$1" <<'P' | xargs python3 tools/fetch_human.py | cut -c1-1500
import json, os, re, sys
sys.path.insert(0, "tools")
from pinyin import plain, split
out = set()
for p in ("content", "private/pack"):
    f = f"{p}/{sys.argv[1]}/topic.json"
    if not os.path.exists(f): continue
    d = json.load(open(f))
    for i in d["items"]:
        if len(i["t"].split()) > 1: continue
        h, y = i["t"].split("/"); s, t = plain(split(y)[0])
        if not i.get("syl"): out.add(f"word:{h}")
        if len(split(y)) == 1 and t in (1, 2, 3, 4): out.add(f"syl:{s.replace('ü', 'v')}{t}")
    out |= {f"syl:{s}{t}" for s in d.get("tones_syl", []) for t in (1, 2, 3, 4)}
    out |= {f"syl:{s}" for n in d["notes"] for b in n["body"] for _, s in b.get("sounds", [])}
    out |= {f"syl:{e['syl']}" for e in d["exercises"] if e["k"] == "hear"}
print("\n".join(sorted(out)))
P
python3 tools/build_content.py --check "$1" || exit 1
[ -n "$CHECK" ] && exit
Q='resampler\|sample_rate\|^$'
python3 tools/build_content.py ${2:+--redo $2} "$1" 2>&1 | grep -v "$Q"
[ -d private/pack/"$1" ] && python3 tools/build_content.py --pack private/pack ${2:+--redo $2} "$1" 2>&1 | grep -v "$Q"

"""The longest exercises of every topic, and every topic page, fit on a phone. fit.py 390x844|320x568|820x1180 [first-last topic]"""
import json, os, sys, urllib.request
from playwright.sync_api import sync_playwright
U = sys.argv[-1]; W, H = map(int, sys.argv[1].split("x")); lo, hi = (sys.argv[2].split("-") if len(sys.argv) > 3 else ("000", "999"))
get = lambda f: json.load(urllib.request.urlopen(f"{U}/content/{f}"))
bad, n = [], 0
os.makedirs("/tmp/shots", exist_ok=True)
def links(t):
    parts = [get(f) for f in t["files"]]; items = [i for p in parts for i in p["items"] if "same" not in i]
    ex = [(k, e) for k, e in enumerate(e for p in parts for e in p["exercises"])]
    text = {i["id"]: len(i["py"]) for i in items}
    long = sorted(items, key=lambda i: -len(i["py"]))[:3]
    out = [f"{i['id']}/{k}" for i in long for k in ("build", "hear")] + [f"{long[0]['id']}/speak"]
    size = lambda e: len(e.get("q", "")) + sum(text.get(o, len(o)) if isinstance(o, str) else 8 for o in e["opts"]) + text.get(e.get("ask"), 0)
    for kind in ("gap", "quiz", "dialog", "reply"):
        out += [f"{e['c']}/x{k}" for k, e in sorted((x for x in ex if x[1]["k"] == kind), key=lambda x: -size(x[1]))[:2]]
    return out
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={"width": W, "height": H}, has_touch=True, reduced_motion="reduce", service_workers="block"); c.route("**/audio/**", lambda r: r.abort()); g = c.new_page()
    g.on("pageerror", lambda e: bad.append(("page error", str(e))))
    for k, t in enumerate(get("index.json")):
        if not lo <= t["id"] <= hi: continue
        for e in links(t):
            g.goto("about:blank"); g.goto(f"{U}/#{t['id']}:{e}")
            try: g.locator(".panel h1").wait_for(timeout=5000)
            except Exception: bad.append((t["id"], e, "does not open")); continue
            g.wait_for_timeout(120); n += 1
            o = g.evaluate("()=>{const p=document.querySelector('.panel-in');return [document.documentElement.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth,p.scrollHeight-p.clientHeight]}")
            # a small phone may scroll down, never sideways
            o.append(g.evaluate("()=>{const a=[...document.querySelectorAll('.panel .opt')].at(-1);return a?Math.round(a.getBoundingClientRect().bottom-innerHeight):0}"))
            if max(o[:2]) > 0 or (max(o[2:]) > 0 and H > 600): bad.append((t["id"], e, o)); g.screenshot(path=f"/tmp/shots/fit-{W}-{t['id']}-{e.replace('/', '-')}.png")
        g.goto("about:blank"); g.goto(U); g.get_by_role("button", name="Temario").click(); g.locator("main ul button").nth(k).click()
        for tab in ("Palabras", "Gramática", "Textos", "Sonidos"):
            g.get_by_role("tab", name=tab).click(); g.wait_for_timeout(80); n += 1
            o = g.evaluate("()=>Math.max(document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('.h-dvh')].map(x=>x.scrollWidth-x.clientWidth))")
            if o > 0: bad.append((t["id"], tab, o))
    b.close()
print(f"{n} screens at {W}x{H}:", *(bad or ["all fit"]), sep="\n  "); sys.exit(bool(bad))

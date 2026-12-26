"""Run before every push: nothing private, no secret and no personal address in the files git would publish."""
import hashlib, json, os, re, subprocess, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..")); os.chdir(ROOT)
bad = []
files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard"], capture_output=True, text=True, check=True).stdout.split("\n")[:-1]
history = subprocess.run(["git", "log", "--all", "--name-only", "--format="], capture_output=True, text=True).stdout.split("\n")
bad += [f"{f}: private path" for f in {*files, *history} if re.match(r"(private|cache|entrega)/", f) or re.search(r"\.(pdf|db|env|pem|key)$", f)]
SECRET = re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_\w{30}|github_pat_\w{20}|sk-[\w-]{20}|AKIA[0-9A-Z]{16}|(?i:password|secret|token)\s*[=:]\s*['\"][^'\"]{8}")
MAIL = re.compile(r"[\w.+-]+@[\w-]+\.(?:com|es|net|org|dev)\b")
REVIEWED_VIDEOS = {
    "docs/demo.mp4": "b2ac01b72785fb48676e247264b69fc1bdf538888d7919949afa67861a9f34f6",
    "docs/trailer.mp4": "2f7d68c1035ac8df1227fea5d03cabbe52b17a6280ce49676571de348a15d9ac",
}
text = {}
for f in files:
    if f in REVIEWED_VIDEOS:
        with open(f, "rb") as video:
            if hashlib.sha256(video.read()).hexdigest() != REVIEWED_VIDEOS[f]:
                bad.append(f"{f}: review the new recording before publishing")
        continue
    if f.endswith((".mp3", ".png")): continue
    text[f] = open(f, encoding="utf-8").read()
    bad += [f"{f}: looks like a secret" for _ in SECRET.findall(text[f])]
    bad += [f"{f}: address {m}" for m in MAIL.findall(text[f]) if "package-lock" not in f]

# Sentences and dialogues of the private packs. Single words and stock phrases of up to three characters belong to everybody.
HAN = r"[\u4e00-\u9fff]"
read = lambda f: json.load(open(f))
packs = [f"private/pack/{n}/topic.json" for n in sorted(os.listdir("private/pack"))] if os.path.isdir("private/pack") else []
han = lambda i: "".join(re.findall(HAN, i["t"]))
def talks(d, items): return {tuple(han(items[l[1]]) for l in x["lines"]): x["id"] for x in d["dialogues"]}
# characters only, joined, value by value in JSON and line by line elsewhere: {"你好": {files}}
said, lines = {}, []
for f, t in text.items():
    js = f.endswith(".json")
    for v in re.findall(r'"((?:[^"\\]|\\.)*)"', t) if js else t.split("\n"):
        if h := "".join(re.findall(HAN, v)):
            said.setdefault(h, set()).add(f)
            if not js: lines.append((f, v))
for p in packs:
    n = p.split("/")[2]; own, book = read(f"content/{n}/topic.json"), read(p)
    items = {i["id"]: i for i in own["items"]}; every = {**items, **{i["id"]: i for i in book["items"]}}
    for i in book["items"]:
        if len(re.findall("/", i["t"])) < 2 or len(han(i)) < 4: continue
        h = han(i)
        found = said.get(h, set()) | {f for f, v in lines if h in v and re.search(f"(?<!{HAN}){h}(?!{HAN})", v)}
        bad += [f"{f}: private sentence {h}" for f in found]
    mine = talks(own, items)
    bad += [f"content/{n}: dialogue {mine[k]} repeats a private one" for k in talks(book, every) if k in mine]
print("\n".join(sorted(set(bad))) or f"clean: {len(files)} files, {len(packs)} private topics compared")
sys.exit(bool(bad))

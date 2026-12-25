# Adding a topic

Folders are numbered by level and topic: `102` is HSK 1, topic 2. `NNN` below stands for that number.

1. Write `content/NNN/topic.json`. Copy `content/101/topic.json` as a starting point.
2. Get the human recordings for its words and syllables:
   `python3 tools/fetch_human.py word:水果 syl:ma1`
3. Check it, in seconds and without recording anything: `python3 tools/build_content.py --check NNN`. Then build it: `python3 tools/build_content.py NNN`
4. Play every exercise: `cd web && npm test`
5. Before pushing: `python3 tools/check_public.py`

The builder writes `data.json` and `audio/` next to the source. Commit all three. It stops with a list of errors if a sentence uses a word that has not been taught, a reference is broken, a syllable count does not match or a right answer is missing. It then listens to its own recordings with a speech recogniser and prints what it could not understand: check those by ear.

Topics build on earlier ones, so build them in order. `sh tools/topic.sh NNN` does steps 2 and 3, overlay included, and `sh tools/topic.sh NNN item,item` records those items again. `sh tools/art.sh name` adds a drawing from [Phosphor Icons](https://phosphoricons.com).

## What goes in

Write your own sentences, dialogues and explanations. Word lists and grammar are common knowledge. The texts, dialogues and drawings of a textbook are not: keep them in a private overlay.

## The file

Chinese is written as `characters/pinyin`, one block per word, punctuation apart: `你们/nǐmen 好/hǎo ！`. Tone changes are worked out by the builder: always write the dictionary tone. The exceptions are 不 and 一, written as they sound (`不/bú 看/kàn`, `一起/yìqǐ`), as textbooks do. A final -r belongs to its syllable (`哪儿/nǎr`, `一点儿/yìdiǎnr`); 儿 as a full syllable is written out (`女儿/nǚ'ér`).

| Field | Meaning |
| --- | --- |
| `title` | `t` in Chinese, `es` in Spanish |
| `groups` | `"id": ["Name on screen", tier]`. Tier 1 is taught first, 3 last |
| `items` | Words and sentences, see below |
| `dialogues` | `lines`: `[speaker, item id]` |
| `notes` | Grammar and sounds. `tab` is `tonos`, `sonidos` or absent for grammar. In `body`: `p` (text, `*bold pinyin*`), `ex` (items), `table`, `tones` with `say`, `sounds` |
| `exercises` | Written by hand, see below. The rest are generated from the items |
| `tones_syl` | Syllables for the "which tone" drill |

**Items**: `id`, `t`, `es` and `g` (group) are required. Group `texto` is for lines used only in dialogues and `extra` for loose sentences. Optional: `hint`, `note`, `ex` (id of an example), `img` (a drawing in `content/art` or a number), `ok` (other accepted word orders), `py` (pinyin as shown, when it differs in spacing), `v: "m"` (male voice), `syl: 1` (use the recording of the loose syllable), `syn: 1` (for words with two readings, such as 东西: ignore the recording of the word and follow the pinyin).

**Exercises**: the first option is always the right one, except in `gap`, where the right one is worked out and every option is a single word. `c` is what gets remembered: an item, a note or any new id.

| `k` | Asks | Fields |
| --- | --- | --- |
| `gap` | Fill the gap | `ask`, `hole` (word position), `opts`, `es` |
| `turn` | Transform a sentence: "ask where", "make it negative" | `c` (the sentence that results, an item), `from` (the sentence to change), `do` (what to do, in Spanish), `with` (extra tiles that tempt) |
| `quiz` | A question about a note | `q`, `opts`, `say` |
| `hear` | Which syllable is it | `syl`, `opts` |
| `dialog` | A question about a dialogue | `d`, `q`, `opts` |
| `reply` | What do you answer | `heard`, `opts` (items) |

`why` is the explanation shown afterwards.

Rounds deal `gap`, `turn` and `hear`, plus everything generated from words and sentences. `quiz`, `dialog` and `reply` are checked and kept, but no round asks them.

A sentence can often be ordered in more than one way. List every correct one in `ok`: rounds accept them when the question is in Spanish, and only the one that was heard when it is by ear. Give each `turn` a `do` that leaves one possible answer.

## Voices

The builder needs `ffmpeg`, Python 3.12 with `numpy`, `sherpa-onnx` and `lameenc`, and two models in `cache/voice/dl` (or `$VOICE_DIR/dl`): `kokoro-multi-lang-v1_1` and `sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17`, both from the [sherpa-onnx releases](https://github.com/k2-fsa/sherpa-onnx/releases). Running the app needs none of this.

## Private overlay

Same shape, in `private/pack/NNN/topic.json`, which git ignores. A `title` replaces the public one. Add `"tag"`, the label shown next to its content. It can use everything the public topic teaches.

```sh
python3 tools/build_content.py --pack private/pack NNN
```

On the server it goes to `/data/private/NNN`, inside the data volume:

```sh
tar -C private/pack -c . | docker run --rm -i -v <volume>:/data alpine sh -c 'mkdir -p /data/private && tar -x -C /data/private'
```

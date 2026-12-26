# HSK 1 · Mandarin practice for Spanish speakers

[![Play the HSK 1 trailer with sound (27 seconds)](docs/trailer-cover.svg)](https://github.com/tofusito/hsk/raw/refs/heads/main/docs/trailer.mp4)

I’m Manu. I built this app for the few minutes I have each day to practise Chinese on my phone. I wanted to hear a question, see if I could answer it, then check what I missed in Spanish.

**I’m still working through HSK 1 myself, so please be patient with me.** If a tone sounds off, a translation feels strange or two answers look right, [open an issue](https://github.com/tofusito/hsk/issues/new). The topic number and the phrase are enough. Spanish or English is fine.

[See a practice session](https://github.com/tofusito/hsk/raw/refs/heads/main/docs/demo.mp4) · [Run it with Docker](#run-it-with-docker) · [Browse all 15 topics](#topics)

| Listen | Build a sentence | Check a mistake | Review progress |
| :---: | :---: | :---: | :---: |
| ![Listen and choose the Spanish meaning](docs/listen.png) | ![Arrange word tiles in Mandarin](docs/build.png) | ![Compare two answers and read the rule](docs/grammar.png) | ![Daily activity and progress by topic](docs/progress.png) |

## Your first session

The menus and explanations are in Spanish. Coloured strokes above the pinyin show how the tones rise and fall.

Start with **Mixto** for a little of everything. About half the questions focus on listening. You can stop whenever you like. A missed question comes back a few turns later.

- **Oído** · Listen to a sentence or conversation and choose what it means or how to reply. Tap **Lento** to slow it down. If you mute the sound, you can practise reading instead.
- **Gramática** · Fill a gap or choose the sentence that sounds right. After answering, tap a Chinese word for its Spanish meaning.
- **Frases** · Put the words in order. Tap a word again to take it back.

Tap **Hoy** to see how each topic is going. Choose **Repasar** to stay on one topic. The app uses your past answers to decide what to bring back next.

## Run it with Docker

You need Git and Docker with Compose. The recordings come with the app, so you can start without a speech service or an API key.

```sh
git clone https://github.com/tofusito/hsk.git
cd hsk
docker compose up -d --build
```

Open <http://127.0.0.1:8080> on the same computer. To stop the app, run `docker compose down`. Compose keeps your answers in the `data` volume.

> [!IMPORTANT]
> This is a single-user app with no built-in login. Anyone who can reach it can read and add answers. Compose limits access to your computer by default. For phone access, use HTTPS and put a sign-in page in front of the app before making it reachable.

## Topics

### HSK 1

| | Topic | |
| --- | --- | --- |
| 1 | 你好 | greetings, the four tones, two third tones in a row, how a syllable is built |
| 2 | 谢谢你 | thanks and goodbyes, tone changes of 不 and 一, the neutral tone |
| 3 | 你叫什么？ | names, questions with 什么 and 吗, nationality, ü |
| 4 | 谁是安娜？ | who, which and whose, asking back with 呢 |
| 5 | 几岁了？ | family, age, numbers to 99, the final -r |
| 6 | 你会做饭吗？ | skills with 会, describing with 很, how with 怎么 |
| 7 | 你的生日是几号？ | dates, days of the week, polite requests |
| 8 | 你想买茶吗？ | wanting, prices, measure word 个, this and that |
| 9 | 猫在哪儿？ | where things are, places and jobs |
| 10 | 桌子上有书 | there is and there are, 能, linking with 和 |
| 11 | 几点了？ | telling the time, word order of time, 两 |
| 12 | 天气太热了 | weather, health, too much with 太…了, what will happen |
| 13 | 你在做什么呢？ | what is going on now, phone calls, suggestions with 吧 |
| 14 | 你买了什么？ | what already happened with 了, after with 后, all with 都 |
| 15 | 你是怎么来的？ | details of the past with 是…的, full dates, meeting people |

The 15 topics cover the 150 words of the classic HSK 1 list (2.0). Other levels fit in without code changes.

## Add a topic

A topic is a folder: `content/102/topic.json` is level 1, topic 2. The builder checks it, records the audio and writes the rest. No code changes, and the app shows it as soon as the folder is there. See [docs/adding-a-topic.md](docs/adding-a-topic.md).

You can also keep **private material** outside the repository, such as notes from your own textbook. It lives in a second folder with the same shape and is laid over the public topics on your server only.

## How it is made

| Folder | What |
| --- | --- |
| `content/` | Topics: source, compiled data, recordings and drawings |
| `web/` | React, TypeScript, Vite, Tailwind CSS, Motion. All the learning logic lives here |
| `server/` | Rust, Axum, SQLite. Serves files and keeps an append-only list of answers |
| `tools/` | Topic builder, voices and checks |

```sh
cd web && npm ci && npm test && npm run build
cd server && cargo test && HSK_PACKS=../content HSK_WEB=../web/dist cargo run
```

Browser tests, with [Playwright for Python](https://playwright.dev/python/): `sh tools/test_env.sh tests/flows.py rounds` (also `book`, `mute` and `rest`) and `sh tools/test_env.sh tests/shots.py`.

## License

Code: [MIT](LICENSE). Content and recordings: [CC BY-SA 4.0](content/LICENSE.md), with credits.

An independent project. Not affiliated with or endorsed by the organisers of the HSK exam or any textbook publisher. It contains no textbook texts, dialogues or recordings: please keep it that way when you contribute.

# HSK

A calm review app for Chinese, made to follow the HSK levels. It opens straight into a round of ten questions, about two minutes. No streaks, no points, no account.

- **Every round mixes every topic.** With 7 topics you get all 7. With 30, ten different ones, and the rest take their turn next.
- **Mostly sentences.** Out of ten questions, four are about making a sentence, three about recognising words by ear, two about vocabulary and one about tones or saying it yourself. Theory stays in the topic pages.
- **It gets harder as you get better.** Making a sentence goes from filling one gap, to ordering tiles, to transforming it ("ask where", "make it negative"). Listening goes from tapping the words you heard, to the missing word, to building all of it by ear. Sentences too long to hold in your head keep to the gaps. A miss goes one step down.
- **Spaced repetition.** A miss comes back at the end of the round, a word inside another sentence, and again in ten minutes. What you know waits days, then weeks.
- **Pinyin first**, characters small underneath.
- **Tones as strokes you can see**, following the voice, including the changes between neighbouring syllables.
- **Listening everywhere**: normal and slow speed, a hands-free mode, and "now you say it" with your own recording, which never leaves the device.
- **Silent mode** for when you cannot listen: one tap, nothing plays, and reading takes the place of listening.
- **Light**: the server only hands out files, and slow speed is the same recording stretched on the device.
- **Works offline** and installs on a phone or tablet. Progress is shared between devices through your own server.

The interface and the explanations are in Spanish.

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

## Run it

```sh
docker compose up -d --build
```

Open <http://127.0.0.1:8080>. To install it on a phone or use the microphone you need HTTPS.

> [!IMPORTANT]
> The app has no login. Whoever reaches the address can read and add progress. If it leaves your machine, put a sign-in in front of it (Cloudflare Access, an authenticating proxy). When that session expires the app says so and offers the way back in.

Everything you have to back up is the `data` volume: one SQLite file with your answers.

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

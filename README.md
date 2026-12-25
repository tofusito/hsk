# HSK

A calm review app for Chinese, made to follow the HSK levels. It opens straight into a round of ten questions, about two minutes. No streaks, no points, no account.

- **Every round mixes every topic.** With 7 topics you get all 7. With 30, ten different ones, and the rest take their turn next.
- **Spaced repetition.** A miss comes back in ten minutes. What you know waits days, then weeks.
- **Pinyin first**, characters small underneath.
- **Tones as strokes you can see**, following the voice, including the changes between neighbouring syllables.
- **Listening everywhere**: normal and slow speed, a hands-free mode, and "now you say it" with your own recording, which never leaves the device.
- **Works offline** and installs on a phone or tablet. Progress is shared between devices through your own server.

The interface and the explanations are in Spanish.

## Topics

### HSK 1

| | Topic | |
| --- | --- | --- |
| 1 | 你好 | greetings, the four tones, two third tones in a row, how a syllable is built |

For now, HSK 1, topic by topic. Other levels fit in without code changes.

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

Browser tests, with [Playwright for Python](https://playwright.dev/python/): `sh tools/test_env.sh tests/flows.py rounds` (also `book` and `rest`) and `sh tools/test_env.sh tests/shots.py`.

## License

Code: [MIT](LICENSE). Content and recordings: [CC BY-SA 4.0](content/LICENSE.md), with credits.

An independent project. Not affiliated with or endorsed by the organisers of the HSK exam or any textbook publisher. It contains no textbook texts, dialogues or recordings: please keep it that way when you contribute.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { adapt, concepts, isWord, kindsOf, make, readable, retry, round, type Ex } from './round'
import { choose, fold, level, START, summarize, WAIT, type Answer } from './srs'
import { merge } from './packs'
import { mark, plain, words, type Part, type Topic } from './types'

// The public topics on their own and, on a machine that has it, with the private overlay on top.
const part = (d: string, n: string): Part[] => existsSync(`${d}/${n}/data.json`) ? [JSON.parse(readFileSync(`${d}/${n}/data.json`, 'utf8'))] : []
const ids = readdirSync('../content').filter(f => part('../content', f).length)
const open = ids.map(n => merge(part('../content', n)))
const sets: [string, Topic[]][] = [['public', open], ...(existsSync('../private/pack') ? [['with overlay', ids.map(n => merge([...part('../content', n), ...part('../private/pack', n)]))] as [string, Topic[]]] : [])]
const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
const DAY = 86_400_000, T0 = 1_800_000_000_000
const a = (at: number, ok: boolean, c = 'x', id = String(at)): Answer => ({ id, at, c, k: 'hear', ok })

test('there is something to study', () => expect(open.length).toBeGreaterThan(0))

test('every recording of the public topics is in the repository', () => {
  const lost = ids.flatMap(n => [...new Set(readFileSync(`../content/${n}/data.json`, 'utf8').match(/[^"]+\.mp3/g))].filter(f => !existsSync(`../content/${f}`)).map(f => `${n}: ${f}`))
  expect(lost).toEqual([])
})

// Tens of thousands of checks: a plain comparison is a lot faster than one expect() each.
const same = (got: unknown, want: unknown, at: string) => { if (got !== want) throw new Error(`${at}: got ${got}, expected ${want}`) }

const HE = /^[他她]们?$/, WHO = /^([他她]们?|您|爸爸|妈妈|爷爷|奶奶|哥哥|姐姐|弟弟|妹妹|老师|医生|朋友|安娜|王明)$/
const ears = (e: Ex) => e.ear

test.each(sets.flatMap(([name, topics]) => topics.map(t => [name, t.id, t, topics] as const)))('%s, topic %s: every exercise that can appear is solvable and has one right answer', (_, _id, t, topics) => {
  let made = 0
  for (const c of concepts(t)) for (const k of kindsOf(c)) for (let s = 1; s < 25; s++) for (const mute of readable(k) ? [false, true] : [false]) {
    const e = make(t, c, k, rng(s * 7919), { mute, all: topics }), at = `${c.c} ${k}${mute ? ' mute' : ''}`
    made++
    if (mute) same(ears(e), false, at)
    if (e.kind === 'choose') {
      const o = e.opts.map(x => JSON.stringify([x.es, x.hint, x.text, x.w?.map(w => w.h)]))
      same(new Set(o).size, o.length, at)
      same(o.length > 1 && e.right >= 0 && e.right < o.length, true, at)
      if (['phrase', 'which', 'ask', 'reply'].includes(e.type)) same(o.length, 4, at)
      // the right option never shares its Spanish with another one, unless both explain the difference
      if (k === 'hear') for (const x of e.opts) if (x !== e.opts[e.right] && x.es!.toLowerCase() === e.opts[e.right]!.es!.toLowerCase()) same(!!x.hint && !!e.opts[e.right]!.hint, true, at)
      if (e.gap) {
        same(e.opts[e.right]!.w![0]!.h, words(e.gap.item.w)[e.gap.hole]!.h, at)
        if (k[0] !== 'x') same(o.length, 4, at)
        if ((k === 'gap' || k === 'use') && HE.test(e.opts[e.right]!.w![0]!.h)) same(e.opts.some((x, i) => i !== e.right && WHO.test(x.w![0]!.h)), false, at)
        if (k === 'hgap') for (const x of e.opts) if (x.w![0]!.h !== e.opts[e.right]!.w![0]!.h) same(plain(x.py ?? x.w![0]!.p) + x.w![0]!.s.map(mark) === plain(e.opts[e.right]!.w![0]!.p) + e.opts[e.right]!.w![0]!.s.map(mark), false, at)
      }
    } else if (e.kind === 'scene') {
      same(e.things.length, 4, at)
      same(new Set(e.things.map(i => i.py)).size, 4, at)
      same(e.things[e.right], e.answer, at)
    } else if (e.kind === 'build') {
      const tiles = e.tiles.map(x => x.h), mine = words(e.answer!.w).map(w => w.h)
      const spell = (s: string): boolean => !s || tiles.some(x => s.startsWith(x) && spell(s.slice(x.length)))
      same(spell(e.accept[0]!), true, at)
      // a word can come twice in the sentence, but no decoy repeats one of its words
      same(tiles.length - new Set(tiles).size, mine.length - new Set(mine).size, at)
      same(tiles.length > e.size, true, at)
      if (e.type !== 'turn') same(e.size <= 8, true, at)
      // the Spanish may leave out who does it, so no other person may be offered in the place of he or she
      if (e.type !== 'turn' && mine.some(h => HE.test(h))) same(tiles.some(h => !mine.includes(h) && WHO.test(h)), false, at)
      if (e.type === 'turn') same(words(e.from!).map(w => w.h).join('') !== e.accept[0], true, at)
    }
  }
  expect(made).toBeGreaterThan(1000)
}, 60_000)

const FAMILY: Record<string, string> = { gap: 'form', which: 'form', build: 'form', turn: 'form', ask: 'talk', reply: 'talk', phrase: 'listen', said: 'listen', hgap: 'listen', hbuild: 'listen', hear: 'vocab', pick: 'vocab', scene: 'vocab', use: 'vocab' }
const tally = (l: Ex[]) => { const n: Record<string, number> = {}; for (const e of l) { const f = FAMILY[e.type] ?? 'other'; n[f] = (n[f] ?? 0) + 1 } return n }
test.each(sets)('%s: a round is ten different concepts: 4 of sentences and grammar, 2 of dialogue listening, 3 of listening, 1 of vocab, and opens without sound', (_, topics) => {
  for (const scope of [topics, ...topics.map(t => [t])]) for (let s = 1; s < (scope.length > 1 ? 60 : 8); s++) {
    const r = round(scope, new Map(), T0, rng(s * 104729), { all: topics })
    expect(new Set(r.map(e => e.c)).size).toBe(10)
    expect(ears(r[0]!)).toBe(false)
    expect(tally(r)).toEqual({ form: 4, talk: 2, listen: 3, vocab: 1 })
    if (scope.length > 9) expect(new Set(r.map(e => e.topic)).size).toBe(10)
  }
}, 60_000)

test.each(sets)('%s: without sound there are still ten questions and none needs ears, also when switching halfway', (_, topics) => {
  for (let s = 1; s < 60; s++) {
    const r = rng(s * 104729), out = round(topics, new Map(), T0, r, { mute: true })
    expect(new Set(out.map(e => e.c)).size).toBe(10)
    expect(out.some(ears)).toBe(false)
    for (const e of round(topics, new Map(), T0, r)) {
      const m = adapt(topics, e, r, true)
      expect(m.c).toBe(e.c); expect(ears(m)).toBe(false)
      if (!ears(e)) expect(m).toBe(e)
    }
    for (const e of out) { const m = adapt(topics, e, r, false); expect(m.c).toBe(e.c); if (e.read || e.type === 'ask') expect(ears(m)).toBe(true) }
  }
}, 60_000)

test('sentences get harder when they go well and easier when they do not', () => {
  const rounds = (l: typeof START, cards = new Map()) => Array.from({ length: 60 }, (_, s) => round(open, cards, T0, rng(s * 7907 + 1), { level: l })).flat()
  const share = (l: Ex[], ...k: string[]) => l.filter(e => k.includes(e.type)).length / l.length
  const low = rounds({ form: 0, listen: 0, vocab: 0 }), high = rounds({ form: 12, listen: 12, vocab: 12 })
  expect(share(low, 'turn', 'hbuild')).toBe(0)
  expect(share(high, 'turn', 'hbuild')).toBeGreaterThan(.25)
  expect(share(high, 'phrase', 'said')).toBeLessThan(.05)
  const log = (ok: boolean) => Array.from({ length: 20 }, (_, i): Answer => ({ id: String(i), at: T0 + i, c: 'x', k: 'build', ok }))
  expect(level(log(true)).form).toBe(12)
  expect(level(log(false)).form).toBe(0)
  expect(level(log(true)).listen).toBe(START.listen)
  // the same sentence climbs one step after each success and goes down after a miss
  const next = (k: string, ok: boolean) => fold([{ ...a(T0, ok), k }]).get('x')!.next
  expect([next('gap', true), next('build', true), next('turn', false), next('gap', false), next('phrase', true), next('hgap', true), next('hear', true)]).toEqual([{ form: 1 }, { form: 2 }, { form: 1 }, { form: 0 }, { listen: 1 }, { listen: 2 }, { vocab: 1 }])
})

test('a missed word comes back inside a sentence, and each time in another one if there is', () => {
  let seen = 0
  for (const t of open) for (const c of concepts(t).filter(x => x.ways.vocab?.[1])) {
    const r = rng(seen + 5), first = make(t, c, 'hear', r, { all: open }), again = retry(open, first, r, false)
    expect([again.type, again.c]).toEqual(['use', c.c])
    expect(isWord(again.answer!)).toBe(false)
    expect(retry(open, again, r, false).answer!.id).not.toBe(again.answer!.id)
    seen++
  }
  expect(seen).toBeGreaterThan(100)
})

test('failed comes back in minutes, known things wait longer each time', () => {
  expect(fold([a(T0, false)]).get('x')!.due).toBe(T0 + WAIT[0]!)
  const once = fold([a(T0, true)]).get('x')!
  expect(once.due - T0).toBe(3 * DAY)
  expect(fold([a(T0, true), a(T0 + 3 * DAY, true)]).get('x')!.due).toBe(T0 + 10 * DAY)
})

test('practising early does not postpone, and order of arrival does not matter', () => {
  const l = [a(T0, true), a(T0 + 1000, true), a(T0 + 2000, true)]
  expect(fold(l).get('x')!.due).toBe(T0 + 3 * DAY)
  const m = [a(T0, true), a(T0 + 5000, false), a(T0 + 9 * DAY, true)]
  expect(fold(m.toReversed())).toEqual(fold(m))
})

test('overdue goes first but three new ones always fit', () => {
  const all = Array.from({ length: 40 }, (_, i) => ({ c: 'c' + i, tier: 1, topic: '101' }))
  const cards = fold(all.slice(0, 20).map((x, i) => a(T0 + i, false, x.c, x.c)))
  const got = choose(all, cards, T0 + DAY, 10, rng(5))
  expect(got.filter(c => cards.has(c)).sort()).toEqual(['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'])
  expect(got.length).toBe(10)
  const done = fold(all.map((x, i) => a(T0 + i, true, x.c, x.c)))
  expect(choose(all, done, T0 + 1000, 10, rng(5)).length).toBe(10)
})

const course = (n: number, each = 30) => Array.from({ length: n }, (_, t) => Array.from({ length: each }, (_, i) => ({ c: `${t}:${i}`, tier: 1 + i % 3, topic: String(t) }))).flat()
const spread = (l: string[]) => new Set(l.map(c => c.split(':')[0])).size
test.each([[2, 2], [7, 7], [15, 10], [30, 10]])('with %i topics a round touches %i of them, whatever is due', (n, want) => {
  const all = course(n)
  for (let s = 1; s < 40; s++) {
    const r = rng(s * 7907)
    const none = new Map()
    // One topic far behind with everything overdue, the rest learnt or half learnt.
    const behind = fold(all.filter(x => x.topic === '0' || r() < .8).map((x, i) => a(T0 + i, x.topic !== '0', x.c, x.c)))
    for (const cards of [none, behind]) {
      const got = choose(all, cards, T0 + DAY, 10, r)
      expect(new Set(got).size).toBe(10)
      expect(spread(got)).toBe(want)
    }
  }
})

test('with thirty topics none is forgotten: a week of rounds reaches all of them', () => {
  const all = course(30), log: Answer[] = [], r = rng(11)
  for (let k = 0; k < 6; k++) for (const c of choose(all, fold(log), T0 + k * DAY, 10, r)) log.push(a(T0 + k * DAY + log.length, true, c, String(log.length)))
  expect(spread(log.map(x => x.c))).toBeGreaterThan(24)
})

test('infinite review batches cover all 15 topics without immediate repeats', () => {
  const r = rng(42), turns = new Map<string, number>(), recent = new Set<string>()
  const b1 = round(open, new Map(), T0, r, { all: open, turns, recent })
  for (const e of b1) { turns.set(e.topic, (turns.get(e.topic) ?? 0) + 1); recent.add(e.c) }
  const b2 = round(open, new Map(), T0 + 1000, r, { all: open, turns, recent })
  expect(b1.length).toBe(10)
  expect(b2.length).toBe(10)
  expect(new Set([...b1, ...b2].map(e => e.topic)).size).toBe(15)
  expect(b2.filter(e => recent.has(e.c))).toEqual([])
})

test('progress summary computes today count, streak, 14-day history and per-topic states', () => {
  const list = [
    { id: '101', concepts: ['101:a', '101:b', '101:c'] },
    { id: '102', concepts: ['102:a', '102:b'] },
  ]
  const now = new Date(2026, 11, 25, 18, 0, 0).getTime()
  const log: Answer[] = [
    { id: '1', at: now - 2 * DAY, c: '101:a', k: 'build', ok: true },
    { id: '2', at: now - 1 * DAY, c: '101:b', k: 'phrase', ok: false },
    { id: '3', at: now - 1000, c: '102:a', k: 'words', ok: true },
    { id: '4', at: now, c: '101:b', k: 'phrase', ok: false },
  ]
  const s = summarize(list, log, fold(log), now)
  expect(s.today).toBe(2)
  expect(s.todayRight).toBe(1)
  expect(s.streak).toBe(3)
  expect(s.days.length).toBe(14)
  expect(s.days.at(-1)!.total).toBe(2)
  expect(s.days.at(-2)!.total).toBe(1)
  expect(s.days.at(-3)!.total).toBe(1)
  // A single correct answer puts a concept in learning, not mastered.
  expect(s.byTopic.get('101')).toMatchObject({ total: 3, mastered: 0, learning: 2, fresh: 1, answered: 3, right: 1 })
  expect(s.byTopic.get('102')).toMatchObject({ total: 2, mastered: 0, learning: 1, fresh: 1, due: 0, answered: 1, right: 1 })
  // Yesterday streak still counts before the first answer today
  const sYesterday = summarize(list, log.slice(0, 2), fold(log.slice(0, 2)), now)
  expect(sYesterday.today).toBe(0)
  expect(sYesterday.streak).toBe(2)
})

test('mastery requires two spaced correct answers, not one or same-day repeats', () => {
  const list = [{ id: '101', concepts: ['101:a'] }]
  const oneRight = [a(T0, true, '101:a', '1')]
  expect(summarize(list, oneRight, fold(oneRight), T0).byTopic.get('101')).toMatchObject({ mastered: 0, learning: 1 })
  const sameDay = [...oneRight, a(T0 + 1000, true, '101:a', '2'), a(T0 + 2000, true, '101:a', '3')]
  expect(summarize(list, sameDay, fold(sameDay), T0 + 3000).byTopic.get('101')).toMatchObject({ mastered: 0, learning: 1 })
  const spaced = [...oneRight, a(T0 + 3 * DAY, true, '101:a', '2')]
  expect(summarize(list, spaced, fold(spaced), T0 + 3 * DAY).byTopic.get('101')).toMatchObject({ mastered: 1, learning: 0 })
})

test('ask and reply count toward listening adaptation, while read does not', () => {
  const askAns: Answer = { id: '1', at: T0, c: '101:d1', k: 'ask', ok: true }
  const replyAns: Answer = { id: '2', at: T0 + 1, c: '101:d2', k: 'reply', ok: true }
  const readAns: Answer = { id: '3', at: T0 + 2, c: '101:s1', k: 'read', ok: true }
  expect(level([askAns]).listen).toBe(START.listen + 1)
  expect(level([replyAns]).listen).toBe(START.listen + 1)
  expect(level([readAns]).listen).toBe(START.listen)
  expect(level([{ ...askAns, ok: false }]).listen).toBe(START.listen - 2)
  expect(level([{ ...replyAns, ok: false }]).listen).toBe(START.listen - 2)
  expect(fold([askAns]).get('101:d1')!.next.listen).toBe(1)
  expect(fold([replyAns]).get('101:d2')!.next.listen).toBe(2)
  expect(fold([readAns]).get('101:s1')!.next.listen).toBeUndefined()
})

test('muted reply emits type read and restores to reply when unmuted', () => {
  const t = open.find(x => x.items.length && concepts(x).some(c => c.ways.talk?.[0]!.some(k => x.exercises[Number(k.slice(1))]?.k === 'reply')))!
  const c = concepts(t).find(x => x.ways.talk?.[0]!.some(k => t.exercises[Number(k.slice(1))]?.k === 'reply'))!
  const k = c.ways.talk![0]!.find(w => t.exercises[Number(w.slice(1))]?.k === 'reply')!
  const muted = make(t, c, k, rng(7), { mute: true, all: open })
  expect(muted.type).toBe('read')
  expect(muted.ear).toBe(false)
  const audio = adapt(open, muted, rng(8), false)
  expect(audio.type).toBe('reply')
  expect(audio.ear).toBe(true)
})

test('focus modes work on full course and every single topic without blocking, and mute listen falls back to reading', () => {
  for (const focus of ['mixed', 'listen', 'gram', 'form'] as const) {
    const full = round(open, new Map(), T0, rng(123), { all: open, focus })
    expect(full.length).toBe(10)
    expect(new Set(full.map(e => e.c)).size).toBe(10)
    const tf = tally(full)
    if (focus === 'listen') expect((tf.listen ?? 0) + (tf.talk ?? 0)).toBe(10)
    if (focus === 'gram') expect(full.filter(e => e.type === 'gap' || e.type === 'which').length).toBeGreaterThanOrEqual(5)
    if (focus === 'form') expect(tf.form ?? 0).toBeGreaterThanOrEqual(7)

    const quiet = round(open, new Map(), T0, rng(123), { all: open, focus, mute: true })
    expect(quiet.length).toBe(10)
    expect(quiet.some(ears)).toBe(false)

    for (const t of open) {
      const single = round([t], new Map(), T0, rng(321), { all: open, focus })
      expect(single.length).toBe(10)
      expect(new Set(single.map(e => e.c)).size).toBe(10)
    }
  }
})

test('default mixed rounds prioritize Spanish meaning (said) over sound matching (phrase) and stay varied when short', () => {
  const all = Array.from({ length: 40 }, (_, s) => round(open, new Map(), T0, rng(s * 991 + 3), { all: open, level: { form: 0, listen: 0, vocab: 0 } })).flat()
  const saidCount = all.filter(e => e.type === 'said').length
  const phraseCount = all.filter(e => e.type === 'phrase').length
  expect(saidCount).toBeGreaterThan(phraseCount * 1.4)

  const short = round(open, new Map(), T0, rng(55), { all: open, size: 5 })
  expect(short.length).toBe(5)
  expect(new Set(short.map(e => FAMILY[e.type])).size).toBeGreaterThanOrEqual(3)
  expect(short.filter(e => FAMILY[e.type] === 'listen' || FAMILY[e.type] === 'talk').length).toBeGreaterThanOrEqual(2)
})

test('retrying a missed choose exercise shuffles options and moves the right answer letter', () => {
  const t = open[0]!
  const c = concepts(t).find(x => x.ways.listen?.[0]!.includes('said'))!
  const first = make(t, c, 'said', rng(17), { all: open })
  expect(first.kind).toBe('choose')
  if (first.kind !== 'choose') return
  const rightOpt = first.opts[first.right]!
  const retried = retry(open, first, rng(17), false)
  expect(retried.kind).toBe('choose')
  if (retried.kind !== 'choose') return
  expect(retried.opts.length).toBe(first.opts.length)
  expect(retried.opts[retried.right]).toEqual(rightOpt)
  expect(retried.right).not.toBe(first.right)
})

test('round terminates cleanly when a topic has fewer than size concepts', () => {
  const tiny = { ...open[0]!, items: open[0]!.items.slice(0, 3), dialogues: [], notes: [], exercises: [] }
  const out = round([tiny], new Map(), T0, rng(1), { all: open, size: 10 })
  expect(out.length).toBeLessThanOrEqual(3)
  expect(out.length).toBeGreaterThan(0)
})

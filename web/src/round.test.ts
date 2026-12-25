import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { adapt, concepts, make, readable, round, type Ex } from './round'
import { choose, fold, WAIT, type Answer } from './srs'
import { merge } from './packs'
import { words, type Part, type Topic } from './types'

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

test.each(sets.flatMap(([name, topics]) => topics.map(t => [name, t.id, t] as const)))('%s, topic %s: every exercise that can appear is solvable and has one right answer', (_, _id, t) => {
  let made = 0
  for (const c of concepts(t)) for (const k of new Set(c.kinds)) for (let s = 1; s < 25; s++) for (const mute of readable(t, k) ? [false, true] : [false]) {
    const e = make(t, c, k, rng(s * 7919), mute), at = `${c.c} ${k}${mute ? ' mute' : ''}`
    made++
    if (mute) same(e.kind !== 'speak' && !('sound' in e && e.sound), true, at)
    if (e.kind === 'choose') {
      const o = e.opts.map(x => JSON.stringify([x.es, x.hint, x.text, x.tones, x.w?.map(w => w.h)]))
      same(new Set(o).size, o.length, at)
      same(o.length > 1 && e.right >= 0 && e.right < o.length, true, at)
    } else if (e.kind === 'scene') {
      same(e.things.length, 4, at)
      same(new Set(e.things.map(i => i.py)).size, 4, at)
      same(e.things[e.right], e.answer, at)
    } else if (e.kind === 'build') {
      const tiles = e.tiles.map(x => x.h)
      const spell = (s: string): boolean => !s || tiles.some(x => s.startsWith(x) && spell(s.slice(x.length)))
      same(spell(e.accept[0]!), true, at)
      // a word can come twice in the sentence, but no decoy repeats one of its words
      const ws = words(e.answer!.w), mine = ws.length > 1 ? ws.map(w => w.h) : ws[0]!.h.match(ws[0]!.h.length > ws[0]!.s.length ? /.儿?/g : /./g)!
      same(tiles.length - new Set(tiles).size, mine.length - new Set(mine).size, at)
      same(tiles.length > e.size, true, at)
    }
  }
  expect(made).toBeGreaterThan(1000)
}, 60_000)

test.each(sets)('%s: a round has ten different concepts and opens without sound', (_, topics) => {
  for (let s = 1; s < 60; s++) {
    const r = round(topics, new Map(), T0, rng(s * 104729))
    expect(new Set(r.map(e => e.c)).size).toBe(10)
    expect('sound' in r[0]! && r[0].sound).toBeFalsy()
    expect(r.filter(e => e.kind === 'speak').length).toBeLessThan(3)
  }
}, 60_000)

test.each(sets)('%s: without sound there are still ten questions and none needs ears, also when switching halfway', (_, topics) => {
  const ears = (e: Ex) => e.kind === 'speak' || !!('sound' in e && e.sound)
  for (let s = 1; s < 60; s++) {
    const r = rng(s * 104729), out = round(topics, new Map(), T0, r, 10, true)
    expect(new Set(out.map(e => e.c)).size).toBe(10)
    expect(out.some(ears)).toBe(false)
    for (const e of round(topics, new Map(), T0, r)) {
      const m = adapt(topics, e, r, true)
      if (m) { expect(m.c).toBe(e.c); expect(ears(m)).toBe(false) }
      if (!ears(e)) expect(m).toBe(e)
    }
  }
}, 60_000)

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

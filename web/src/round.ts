/** Turns a topic into concepts to remember and each concept into a playable exercise. */
import { tonesOf, words, type Dialogue, type Item, type Topic, type Word } from './types'
import { choose, type Card } from './srs'

export type Opt = { es?: string; hint?: string; w?: Word[]; tones?: number[]; text?: string; py?: string }
export type Sound = { a: string; b: string; item?: Item }
type Base = { c: string; topic: string; title: string; why?: string; answer?: Item }
export type Ex = Base & (
  | { kind: 'choose'; type: string; sound?: Sound; bare?: string; es?: string; hint?: string; gap?: { item: Item; hole: number }; dialogue?: Dialogue; opts: Opt[]; right: number }
  | { kind: 'scene'; type: 'scene'; sound: Sound; things: Item[]; right: number }
  | { kind: 'build'; type: 'build' | 'hbuild'; sound?: Sound; es?: string; hint?: string; tiles: Word[]; accept: string[]; size: number }
  | { kind: 'speak'; type: 'speak'; sound: Sound }
)
export type Rnd = () => number

export const shuffle = <T,>(a: readonly T[], r: Rnd) => {
  const o = [...a]
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!] }
  return o
}
const one = <T,>(a: readonly T[], r: Rnd) => a[Math.floor(r() * a.length)]!
const soundOf = (i: Item): Sound => ({ a: i.a, b: i.b, item: i })
const heard = (i: Item) => words(i.w).flatMap(x => x.s.map((s, k) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '') + x.t[k]!)).join(' ').toLowerCase()
const label = (i: Item) => i.es + '|' + (i.hint ?? '')
const bare = (i: Item) => i.py.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC').replace(/[!?.]/g, '')

export type Concept = { c: string; tier: number; kinds: string[] }

const itemKinds = (i: Item) => {
  const w = words(i.w), n = w.flatMap(x => x.s).length
  const k = ['hear', 'pick', 'speak']
  if (i.pic) k.push('scene', 'scene')
  if (n > 1) k.push('build')
  if (n > 1 && n < 5) k.push('melody')
  if (w.length > 1) k.push('build', 'hbuild')
  return k
}

export function concepts(t: Topic): Concept[] {
  const m = new Map<string, Concept>()
  for (const i of t.items) {
    if (i.same) continue
    m.set(i.id, { c: `${t.id}:${i.id}`, tier: t.groups[i.g]?.[1] ?? 1, kinds: itemKinds(i) })
  }
  for (const s of t.tones_syl) m.set('tn_' + s, { c: `${t.id}:tn_${s}`, tier: 1, kinds: ['tone'] })
  t.exercises.forEach((e, n) => {
    const c = m.get(e.c) ?? { c: `${t.id}:${e.c}`, tier: e.c.startsWith('son_') ? 2 : 1, kinds: [] }
    c.kinds.push('x' + n)
    m.set(e.c, c)
  })
  return [...m.values()]
}

const PLAY = { hear: 'Escucha. ¿Qué significa?', scene: 'Escucha y toca lo que pide', build: '¿Cómo lo dirías?', hbuild: 'Escucha y móntalo', speak: 'Ahora dilo tú', melody: '¿Qué melodía tiene?', tone: '¿Qué tono suena?' }

export function make(t: Topic, concept: Concept, kind: string, r: Rnd): Ex {
  const id = concept.c.slice(t.id.length + 1)
  const get = (x: string) => t.items.find(i => i.id === x)!
  const base = { c: concept.c, topic: t.id }
  const mixed = (opts: Opt[], right: number) => {
    const o = shuffle(opts.map((x, i) => [x, i] as const), r)
    return { opts: o.map(x => x[0]), right: o.findIndex(x => x[1] === right) }
  }

  if (kind[0] === 'x') {
    const e = t.exercises[Number(kind.slice(1))]!
    if (e.k === 'gap') {
      const item = get(e.ask)
      return { ...base, kind: 'choose', type: 'gap', title: 'Completa la frase', es: e.es, gap: { item, hole: e.hole }, ...mixed(e.opts.map(w => ({ w: [w] })), e.right), why: e.why, answer: item }
    }
    if (e.k === 'quiz') return { ...base, kind: 'choose', type: 'quiz', title: e.q, ...mixed(e.opts.map(text => ({ text })), 0), why: e.why, answer: e.say ? get(e.say) : undefined }
    if (e.k === 'hear') { const s = t.syls[e.syl]!; return { ...base, kind: 'choose', type: 'sound', title: '¿Qué sílaba suena?', sound: { a: s[0], b: s[1] }, ...mixed(e.opts.map(text => ({ text })), 0), why: e.why } }
    if (e.k === 'dialog') return { ...base, kind: 'choose', type: 'dialog', title: e.q, dialogue: t.dialogues.find(d => d.id === e.d)!, ...mixed(e.opts.map(text => ({ text })), 0), why: e.why }
    const h = get(e.heard)
    return { ...base, kind: 'choose', type: 'reply', title: 'Te dicen esto. ¿Qué respondes?', sound: soundOf(h), ...mixed(e.opts.map(o => ({ w: words(get(o).w) })), 0), why: e.why, answer: get(e.opts[0]!) }
  }

  if (kind === 'tone') {
    const syl = id.slice(3), n = 1 + Math.floor(r() * 4), s = t.syls[syl + n]!
    return { ...base, kind: 'choose', type: 'tone', title: PLAY.tone, sound: { a: s[0], b: s[1] }, bare: syl, opts: [1, 2, 3, 4].map(x => ({ tones: [x], text: ['Alto', 'Sube', 'Baja y sube', 'Cae'][x - 1] })), right: n - 1 }
  }

  const item = get(id)
  const others = (n: number, ok: (i: Item) => boolean) => {
    const pool = t.items.filter(i => i.id !== id && !i.same && i.zh !== item.zh && !item.ok.includes(i.zh) && !i.ok.includes(item.zh) && ok(i))
    const near = pool.filter(i => i.g === item.g || (words(i.w).length > 1) === (words(item.w).length > 1))
    const out: Item[] = []
    for (const i of [...shuffle(near.filter(x => x.g === item.g), r), ...shuffle(near.filter(x => x.g !== item.g), r), ...shuffle(pool, r)])
      if (out.length < n && !out.some(o => o.zh === i.zh || label(o) === label(i) || heard(o) === heard(i))) out.push(i)
    return out
  }
  const differ = (i: Item) => heard(i) !== heard(item) && label(i) !== label(item)

  if (kind === 'scene') {
    const things = shuffle([item, ...others(3, i => !!i.pic && differ(i))], r)
    return { ...base, kind: 'scene', type: 'scene', title: PLAY.scene, sound: soundOf(item), things, right: things.indexOf(item), answer: item }
  }
  if (kind === 'speak') return { ...base, kind: 'speak', type: 'speak', title: PLAY.speak, sound: soundOf(item), answer: item }
  if (kind === 'melody') {
    const right = tonesOf(item), seen = new Set([right.join('')]), opts: Opt[] = [{ tones: right }]
    for (let guard = 0; opts.length < 3 && guard < 200; guard++) {
      const x = [...right], at = Math.floor(r() * x.length)
      if (x[at] === 5) continue
      // full and half third are told apart by position, never by ear: do not offer one against the other
      x[at] = one([1, 2, 4, at === x.length - 1 ? 3 : 6].filter(v => v !== right[at]), r)
      if (!seen.has(x.join(''))) { seen.add(x.join('')); opts.push({ tones: x }) }
    }
    return { ...base, kind: 'choose', type: 'melody', title: PLAY.melody, sound: soundOf(item), bare: bare(item), ...mixed(opts, 0), answer: item }
  }
  if (kind === 'build' || kind === 'hbuild') {
    const ws = words(item.w), whole = ws.length > 1
    const units: Word[] = whole ? ws : ws.flatMap(cut)
    const have = new Set(units.map(u => u.h))
    const extra: Word[] = []
    const others = shuffle(t.items.filter(i => !i.same && (whole || words(i.w).flatMap(x => x.s).length > 1)).flatMap(i => whole ? words(i.w) : words(i.w).flatMap(cut)), r)
    const sounds = new Set(units.map(u => u.p.toLowerCase()))
    for (const w of others) {
      if (extra.length >= Math.max(2, 5 - units.length)) break
      if (have.has(w.h) || sounds.has(w.p.toLowerCase())) continue
      have.add(w.h); sounds.add(w.p.toLowerCase()); extra.push(w)
    }
    return {
      ...base, kind: 'build', type: kind, title: kind === 'hbuild' ? PLAY.hbuild : PLAY.build,
      sound: kind === 'hbuild' ? soundOf(item) : undefined, es: kind === 'build' ? item.es : undefined, hint: kind === 'build' ? item.hint : undefined,
      tiles: shuffle([...units, ...extra], r), accept: kind === 'hbuild' ? [item.zh] : [item.zh, ...item.ok], size: units.length, answer: item,
    }
  }
  const list = [item, ...others(kind === 'hear' ? 2 : 3, differ)]
  if (kind === 'hear') return { ...base, kind: 'choose', type: 'hear', title: PLAY.hear, sound: soundOf(item), ...mixed(list.map(i => ({ es: i.es, hint: i.hint })), 0), answer: item }
  return { ...base, kind: 'choose', type: 'pick', title: '¿Cómo se dice?', es: item.es, hint: item.hint, ...mixed(list.map(i => ({ w: words(i.w), py: i.py })), 0), answer: item }
}

/** One tile per syllable; the shown tone is the written one. */
const cut = (w: Word): Word[] => w.s.map((s, i) => ({ h: w.h[i]!, p: s, s: [s], t: [w.t[i]!] }))

export function round(topics: Topic[], cards: Map<string, Card>, now: number, r: Rnd, size = 10): Ex[] {
  const all = topics.flatMap(t => concepts(t).map(x => ({ ...x, t, topic: t.id })))
  const by = new Map(all.map(x => [x.c, x]))
  let prev = '', out: Ex[] = []
  let spoken = 0
  for (const c of choose(all, cards, now, size, r)) {
    const x = by.get(c)!, last = cards.get(c)?.last
    let kinds = [...x.kinds]
    const drop = (f: (k: string) => boolean) => { const rest = kinds.filter(k => !f(k)); if (rest.length) kinds = rest }
    drop(k => k === last || k === prev)
    // Saying it aloud needs a quiet room: once per round is enough.
    if (spoken) drop(k => k === 'speak')
    const k = one(kinds, r)
    if (k === 'speak') spoken++
    prev = k
    out.push(make(x.t, x, k, r))
  }
  // Browsers stay silent until the first touch, so the round opens with something to read.
  const quiet = out.findIndex(e => e.kind !== 'scene' && e.kind !== 'speak' && !('sound' in e && e.sound) && !('dialogue' in e && e.dialogue))
  if (quiet > 0) [out[0], out[quiet]] = [out[quiet]!, out[0]!]
  return out
}

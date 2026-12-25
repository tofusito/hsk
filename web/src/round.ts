/** Turns the topics into concepts to remember, and a round into ten exercises about sentences. */
import { mark, plain, words, type Item, type Piece, type Authored, type Topic, type Word } from './types'
import { choose, START, type Card, type Level } from './srs'

export type Opt = { es?: string; hint?: string; w?: Word[]; text?: string; py?: string }
export type Sound = { a: string; item?: Item }
export type Said = [who: string, item: Item]
/** `read` stands in for `sound` when there is no sound: the same question, on paper. */
type Base = {
  c: string; topic: string; title: string; why?: string; answer?: Item; read?: Item
  /** the kind it was made from, to make it again */
  how: string
  /** what is heard in a conversation, one line after another */
  talk?: Said[]
  /** it is asked with the voice */
  ear: boolean
}
export type Ex = Base & (
  | { kind: 'choose'; type: string; sound?: Sound; es?: string; hint?: string; gap?: { item: Item; hole: number }; opts: Opt[]; right: number }
  | { kind: 'scene'; type: 'scene'; sound?: Sound; things: Item[]; right: number }
  | { kind: 'build'; type: 'build' | 'hbuild' | 'turn'; sound?: Sound; es?: string; hint?: string; from?: Piece[]; tiles: Word[]; accept: string[]; size: number }
)
export type Rnd = () => number

export const shuffle = <T,>(a: readonly T[], r: Rnd) => {
  const o = [...a]
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j]!, o[i]!] }
  return o
}
const one = <T,>(a: readonly T[], r: Rnd) => a[Math.floor(r() * a.length)]!
const soundOf = (i: Item): Sound => ({ a: i.a, item: i })
const kept = <K extends object, V>(f: (k: K) => V) => { const m = new WeakMap<K, V>(); return (k: K) => { let v = m.get(k); if (v === undefined) m.set(k, v = f(k)); return v } }

/** Syllables with their tone, as said (a half third is still a third) and as written. */
const said = kept((w: Word) => w.s.map((s, k) => plain(s) + (w.t[k] === 6 ? 3 : w.t[k])).join(' '))
const written = kept((w: Word) => w.s.map(s => plain(s) + mark(s)).join(' '))
/** How it sounds, to never offer two options that sound the same. */
const heard = kept((i: Item) => words(i.w).map(said).join(' '))
const label = (i: Item) => i.es + '|' + (i.hint ?? '')

/** Words that fit almost anywhere: never a hole, and never a spare tile that would also be right. */
const LOOSE = new Set([...'也都很太了呢吧啊吗的些再就还不没和这那', '现在', '今天', '一起', '一些', '一点儿', '没有'])
/** Never one against the other: more than one would do. */
const ALIKE = ['你 您', '想 要 喜欢 爱', '会 能 可以', '说 讲 话', '两 二', '很 真 太', '看 看见 见 读', '学 学习 读', '个 口 位 本 块', '几 多少', '去 来 回 回来', '汉语 中文', '星期天 星期日', '时候 时间', '点 分 分钟', '饭店 商店', '小姐 先生', '晚上 下午 中午', '好看 漂亮', '叫 是', '月 号', '学生 同学'].map(x => new Set(x.split(' ')))
const alike = (a: string, b: string) => a.includes(b) || b.includes(a) || ALIKE.some(s => s.has(a) && s.has(b))

/** «Trabaja aquí» does not say who, so where he or she is said, nobody else can be offered. */
const THIRD = new Set(['他', '她', '他们', '她们']), PEOPLE = new Set('他 她 您 他们 她们 爸爸 妈妈 爷爷 奶奶 哥哥 姐姐 弟弟 妹妹 儿子 女儿 老师 学生 同学 朋友 医生 先生 小姐 司机 人 人们 安娜 王明 李月 大卫'.split(' '))
/** The meanings of a word, one by one: two words that share one are never put against each other. */
const gloss = (i?: Item) => new Set((i?.es ?? '').toLowerCase().split(/[,;/()]/).map(x => x.trim()).filter(Boolean))
/** Longer sentences are too much to hold in the head: they are heard with a hole and completed, not rebuilt. */
const LONG = 8
/** Four sentences to choose from have to fit on a phone. */
const WIDE = 12

export const isWord = (i: Item) => words(i.w).length === 1

type Known = { w: Word; item?: Item; at: number; g: string; tier: number }
/** Every word of the course, with the topic and group that teach it. `until` has what is known by each topic and `main` the part to be learnt, without words that are there for their sound. */
const lexicon = kept((topics: Topic[]) => {
  const m = new Map<string, Known>()
  topics.forEach((t, at) => { for (const i of t.items) if (!i.same && isWord(i)) {
    const w = words(i.w)[0]!, tier = t.groups[i.g]?.[1] ?? 1, old = m.get(w.h)
    if (!old || tier < old.tier) m.set(w.h, { w, item: i, at, g: t.id + i.g, tier })
  } })
  topics.forEach((t, at) => { for (const i of t.items) for (const w of words(i.w)) if (!m.has(w.h)) m.set(w.h, { w, at, g: '', tier: 2 }) })
  const list = [...m.values()]
  return { get: (h: string) => m.get(h), until: topics.map((_, n) => list.filter(k => k.at <= n)), main: topics.map((_, n) => list.filter(k => k.at <= n && k.tier === 1)) }
})

const CLOSE = ['b p', 'd t', 'g k h', 'j q x', 'zh ch sh z c s r', 'n l', 'm f'].map(x => x.split(' '))
const parts = (syl: string) => { const [, a, b, t] = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw]?)(.*)(\d)$/.exec(syl)!; return [a!, b!, t!] as const }
/** 0 is the same sound. A different tone is the smallest step, then a sister consonant or -n against -ng. */
const far = (a: Word, b: Word) => {
  if (a.s.length !== b.s.length) return 99
  const y = written(b).split(' ')
  return written(a).split(' ').reduce((n, x, k) => {
    const [i1, f1, t1] = parts(x), [i2, f2, t2] = parts(y[k]!)
    return n + (i1 === i2 ? 0 : CLOSE.some(g => g.includes(i1) && g.includes(i2)) ? 1 : 2) + (f1 === f2 ? 0 : f1.replace(/ng$/, 'n') === f2.replace(/ng$/, 'n') ? 1 : f1[0] === f2[0] ? 1.5 : 2.5) + (t1 === t2 ? 0 : .5)
  }, 0)
}

/** What can be asked about a concept, by skill. Each skill is a ladder of steps and each step a list of equivalent kinds.
 *  `x3` is the exercise number 3 written by hand in the topic. `read` replaces listening when there is no sound. */
export type Family = 'form' | 'gram' | 'talk' | 'listen' | 'read' | 'vocab'
export type Concept = { c: string; tier: number; ways: Partial<Record<Family, string[][]>> }
export const kindsOf = (c: Concept) => [...new Set(Object.values(c.ways).flat(2))]

const syllables = (i: Item) => words(i.w).flatMap(x => x.s).length
const withWord = (t: Topic, h: string) => t.items.filter(i => !i.same && !isWord(i) && words(i.w).some(w => w.h === h))

const TYPE: Partial<Record<Authored['k'], string>> = { gap: 'gap', turn: 'turn', which: 'which', dialog: 'ask', reply: 'reply' }
/** What a kind is called once it is an exercise. */
const typeOf = (t: Topic, kind: string) => kind[0] === 'x' ? TYPE[t.exercises[Number(kind.slice(1))]!.k]! : kind
/** Sentences that sound different from this one, the most alike first. */
const similar = (topics: Topic[], item: Item) => {
  const mine = new Set(words(item.w).map(w => w.h)), size = syllables(item)
  return topics.flatMap(t => t.items).filter(i => !i.same && !isWord(i) && i.id !== item.id && heard(i) !== heard(item) && syllables(i) <= WIDE)
    .map(i => { const ws = new Set(words(i.w).map(w => w.h)), both = [...ws].filter(h => mine.has(h)).length; return [both / (mine.size + ws.size - both) - Math.abs(syllables(i) - size) * .06, i] as const })
    .sort((a, b) => b[0] - a[0]).map(x => x[1])
}

/** Items, the grammar notes that have exercises and the conversations. Questions about theory stay in the topic files, but no round deals them. */
export const concepts = kept((t: Topic): Concept[] => {
  const byHand = (ok: (e: Authored) => boolean) => t.exercises.flatMap((e, n) => ok(e) ? ['x' + n] : [])
  const items = t.items.filter(i => !i.same).map((i): Concept => {
    const size = words(i.w).length, gaps = byHand(e => e.k === 'gap' && e.ask === i.id), h = words(i.w)[0]!.h
    return {
      c: `${t.id}:${i.id}`, tier: t.groups[i.g]?.[1] ?? 1,
      ways: isWord(i)
        ? { vocab: [['hear', 'pick', ...(i.pic ? ['scene', 'scene'] : [])], ...(!LOOSE.has(h) && withWord(t, h).length ? [['use']] : [])] }
        : { form: [gaps.length ? gaps : ['gap'], size > LONG ? [] : ['build'], byHand(e => e.k === 'turn' && e.c === i.id)], listen: [syllables(i) > WIDE ? ['said'] : ['said', 'said', 'said', 'phrase'], ['hgap'], size > LONG ? [] : ['hbuild']], read: [['said']] },
    }
  })
  const more = (family: Family, ids: string[], ok: (e: Authored) => boolean) => ids.flatMap((id): Concept[] => {
    const kinds = byHand(e => e.c === id && ok(e))
    return kinds.length ? [{ c: `${t.id}:${id}`, tier: 1, ways: { [family]: [kinds] } }] : []
  })
  return [...items, ...more('gram', t.notes.map(n => n.id), e => e.k === 'gap' || e.k === 'which'), ...more('talk', t.dialogues.map(d => d.id), e => e.k === 'dialog' || e.k === 'reply')]
})

const PLAY = { hear: 'Escucha. ¿Qué significa?', said: 'Escucha. ¿Qué ha dicho?', scene: 'Escucha y toca lo que pide', ask: 'Escucha y contesta', reply: 'Te dicen esto. ¿Qué contestas?', build: '¿Cómo lo dirías?', hbuild: 'Escucha y monta la frase', turn: 'Cambia la frase' }
const READ = { hear: '¿Qué significa?', said: '¿Qué significa?', scene: 'Toca lo que pide', ask: 'Lee y contesta' }
/** Kinds that need no ears. */
export const readable = (kind: string) => !['phrase', 'hgap', 'hbuild'].includes(kind)

/** `all` gives the words to choose decoys from; `not` has the sentences to avoid because they have just been seen. */
export function make(t: Topic, concept: Concept, kind: string, r: Rnd, { mute = false, all = [t], not }: { mute?: boolean; all?: Topic[]; not?: ReadonlySet<string> } = {}): Ex {
  const id = concept.c.slice(t.id.length + 1)
  const get = (x: string) => t.items.find(i => i.id === x)!
  const base = { c: concept.c, topic: t.id, how: kind, ear: false }
  const cue = (i: Item) => mute ? { read: i } : { sound: soundOf(i), ear: true }
  const titles = mute ? { ...PLAY, ...READ } : PLAY
  const mixed = (opts: Opt[], right: number) => {
    const o = shuffle(opts.map((x, i) => [x, i] as const), r)
    return { opts: o.map(x => x[0]), right: o.findIndex(x => x[1] === right) }
  }
  const lex = lexicon(all), here = all.indexOf(t), known = lex.until[here]!, main = lex.main[here]!
  /** Tiles that do not belong: never a word of the answer, one that sounds like it or one that would do as well. */
  const spare = (taken: Word[], n: number) => {
    const out: Word[] = [], open = taken.some(w => THIRD.has(w.h))
    for (const k of [...shuffle(main.filter(k => k.at === here), r), ...shuffle(main, r)]) {
      if (out.length >= n) break
      if (!LOOSE.has(k.w.h) && !(open && PEOPLE.has(k.w.h)) && ![...taken, ...out].some(w => alike(w.h, k.w.h) || said(w) === said(k.w) || written(w) === written(k.w))) out.push(k.w)
    }
    return out
  }
  /** The sentence with a hole and its Spanish: only one of the four words says that. */
  const gapOf = (item: Item, hole: number) => {
    const w = words(item.w)[hole]!, home = lex.get(w.h)
    const mine = gloss(home?.item), out: Word[] = []
    const fits = (k: Known) => !LOOSE.has(k.w.h) && !(THIRD.has(w.h) && PEOPLE.has(k.w.h)) && !words(item.w).some(x => x.h === k.w.h) && ![w, ...out].some(x => alike(x.h, k.w.h) || written(x) === written(k.w)) && ![...gloss(k.item)].some(x => mine.has(x))
    for (const k of [...shuffle(known.filter(k => home?.g && k.g === home.g), r), ...shuffle(main.filter(k => k.at === here), r), ...shuffle(main, r)]) if (out.length < 3 && fits(k)) out.push(k.w)
    return { kind: 'choose' as const, title: 'Completa la frase', es: item.es, hint: item.hint, gap: { item, hole }, ...mixed([w, ...out].map(x => ({ w: [x] })), 0), answer: item }
  }
  /** Places of the words worth asking for: with meaning of their own, better if the course teaches them. */
  const holes = (item: Item) => {
    const ws = words(item.w).map((w, i) => [w, i] as const), full = ws.filter(([w]) => !LOOSE.has(w.h)), best = full.filter(([w]) => lex.get(w.h)?.item && !/nombres$/.test(lex.get(w.h)!.g))
    return (best.length ? best : full.length ? full : ws).map(x => x[1])
  }
  /** Words that are not in the sentence, closest in sound first. */
  const echoes = (item: Item, w: Word, taken: Word[]) => {
    const ws = words(item.w), text = [` ${ws.map(said).join(' ')} `, ` ${ws.map(written).join(' ')} `]
    return known.filter(k => k.w.s.length === w.s.length && !ws.some(x => x.h === k.w.h) && !text.some(x => x.includes(` ${said(k.w)} `) || x.includes(` ${written(k.w)} `)) && !taken.some(x => x.h === k.w.h || written(x) === written(k.w)))
      .map(k => [far(w, k.w) + (k.tier - 1) * .4 + r() * .8, k.w] as const).sort((a, b) => a[0] - b[0]).map(x => x[1])
  }

  if (kind[0] === 'x') {
    const e = t.exercises[Number(kind.slice(1))]!
    if (e.k === 'gap') {
      const item = get(e.ask)
      return { ...base, kind: 'choose', type: 'gap', title: 'Completa la frase', es: e.es, gap: { item, hole: e.hole }, ...mixed(e.opts.map(w => ({ w: [w] })), e.right), why: e.why, answer: item }
    }
    if (e.k === 'which') {
      const item = get(e.ask)
      return { ...base, kind: 'choose', type: 'which', title: '¿Cuál está bien dicha?', es: item.es, hint: item.hint, ...mixed([item.w, ...e.bad].map(w => ({ w: words(w) })), 0), why: e.why, answer: item }
    }
    if (e.k === 'dialog') {
      const talk = t.dialogues.find(d => d.id === e.d)!.lines.map(([who, i]): Said => [who, get(i)])
      return { ...base, ear: !mute, kind: 'choose', type: 'ask', title: titles.ask, es: e.q, talk, ...mixed(e.opts.map(es => ({ es })), 0), why: e.why }
    }
    if (e.k === 'reply') {
      const item = get(e.heard), opts = e.opts.map(get)
      return { ...base, ...cue(item), kind: 'choose', type: mute ? 'read' : 'reply', title: titles.reply, talk: [['A', item], ['B', opts[0]!]], ...mixed(opts.map(i => ({ w: words(i.w) })), 0), why: e.why, answer: opts[0]! }
    }
    if (e.k === 'turn') {
      const item = get(e.c), units = words(item.w), left = units.map(w => w.h), extra: Word[] = []
      for (const w of [...words(e.from), ...e.with]) if (![...left, ...extra.map(x => x.h)].includes(w.h)) extra.push(w)
      extra.push(...spare([...units, ...words(e.from), ...extra], 2 - extra.length))
      return { ...base, kind: 'build', type: 'turn', title: PLAY.turn, es: e.do, from: e.from, tiles: shuffle([...units, ...extra], r), accept: [item.zh, ...item.ok], size: units.length, answer: item }
    }
    throw new Error(`${concept.c}: ${e.k} is not dealt in rounds`)
  }

  const item = get(id), ws = words(item.w)
  if (kind === 'gap') return { ...base, type: 'gap', ...gapOf(item, one(holes(item), r)) }
  if (kind === 'use') {
    const list = withWord(t, ws[0]!.h), other = list.filter(i => !not?.has(i.id)), s = one(other.length ? other : list, r)
    return { ...base, type: 'use', ...gapOf(s, words(s.w).findIndex(w => w.h === ws[0]!.h)) }
  }
  if (kind === 'hgap') {
    const hole = one(holes(item), r), w = ws[hole]!, near = echoes(item, w, []), out: Word[] = []
    for (const x of [...near, ...spare(ws, 9)]) if (out.length < 3 && !out.some(o => o.h === x.h || written(o) === written(x))) out.push(x)
    return { ...base, kind: 'choose', type: 'hgap', title: 'Escucha. ¿Qué palabra falta?', ...cue(item), gap: { item, hole }, ...mixed([w, ...out].map(x => ({ w: [x] })), 0), answer: item }
  }
  if (kind === 'phrase') {
    // Picked among the closest, so that catching one word is not enough.
    const near = similar(all.slice(0, here + 1), item), out: Item[] = []
    for (const i of [...shuffle(near.slice(0, 5), r), ...near.slice(5)]) if (out.length < 3 && !out.some(o => heard(o) === heard(i))) out.push(i)
    return { ...base, ...cue(item), kind: 'choose', type: 'phrase', title: '¿Qué frase has oído?', ...mixed([item, ...out].map(i => ({ w: words(i.w) })), 0), answer: item }
  }

  const mean = gloss(item)
  /** Too close to be told apart by meaning. The same Spanish twice needs a hint on both sides: «¡Hola!» to one, «¡Hola!» to many. */
  const close = (i: Item) => i.es.toLowerCase() === item.es.toLowerCase() && !(i.hint && item.hint) || isWord(i) && isWord(item) && (alike(words(i.w)[0]!.h, ws[0]!.h) || [...gloss(i)].some(x => mean.has(x)))
  const others = (n: number, ok: (i: Item) => boolean) => {
    const pool = t.items.filter(i => i.id !== id && !i.same && i.zh !== item.zh && !item.ok.includes(i.zh) && !i.ok.includes(item.zh) && !close(i) && ok(i))
    const near = pool.filter(i => i.g === item.g || isWord(i) === isWord(item))
    const out: Item[] = []
    for (const i of [...shuffle(near.filter(x => x.g === item.g), r), ...shuffle(near.filter(x => x.g !== item.g), r), ...shuffle(pool, r)])
      if (out.length < n && !out.some(o => o.zh === i.zh || label(o) === label(i) || heard(o) === heard(i))) out.push(i)
    return out
  }
  const differ = (i: Item) => heard(i) !== heard(item) && label(i) !== label(item)

  if (kind === 'scene') {
    const things = shuffle([item, ...others(3, i => !!i.pic && differ(i))], r)
    return { ...base, kind: 'scene', type: 'scene', title: titles.scene, ...cue(item), things, right: things.indexOf(item), answer: item }
  }
  if (kind === 'build' || kind === 'hbuild') {
    const ear = kind === 'hbuild'
    return {
      ...base, kind: 'build', type: kind, title: PLAY[kind], ...(ear ? cue(item) : { es: item.es, hint: item.hint }),
      tiles: shuffle([...ws, ...spare(ws, Math.max(2, 5 - ws.length))], r), accept: ear ? [item.zh] : [item.zh, ...item.ok], size: ws.length, answer: item,
    }
  }
  const list = [item, ...others(3, differ)]
  // Read instead of heard, it says nothing about the ear.
  if (kind === 'hear' || kind === 'said') return { ...base, kind: 'choose', type: kind === 'said' && mute ? 'read' : kind, title: titles[kind], ...cue(item), ...mixed(list.map(i => ({ es: i.es, hint: i.hint })), 0), answer: item }
  return { ...base, kind: 'choose', type: 'pick', title: '¿Cómo se dice?', es: item.es, hint: item.hint, ...mixed(list.map(i => ({ w: words(i.w), py: i.py })), 0), answer: item }
}

/** Focus mode for a round: default `mixed` prioritises listening (at least 5/10). */
export type Focus = 'mixed' | 'listen' | 'gram' | 'form'
const PLANS: Record<Focus, { audio: Family[]; quiet: Family[] }> = {
  mixed: {
    audio: ['form', 'listen', 'talk', 'gram', 'listen', 'talk', 'form', 'listen', 'vocab', 'gram'],
    quiet: ['form', 'read', 'talk', 'gram', 'read', 'talk', 'form', 'read', 'vocab', 'gram'],
  },
  listen: {
    audio: ['listen', 'talk', 'listen', 'listen', 'talk', 'listen', 'talk', 'listen', 'listen', 'listen'],
    quiet: ['read', 'talk', 'read', 'read', 'talk', 'read', 'talk', 'read', 'read', 'read'],
  },
  gram: {
    audio: ['gram', 'form', 'gram', 'form', 'gram', 'talk', 'gram', 'form', 'gram', 'vocab'],
    quiet: ['gram', 'form', 'gram', 'form', 'gram', 'talk', 'gram', 'form', 'gram', 'vocab'],
  },
  form: {
    audio: ['form', 'form', 'talk', 'form', 'form', 'gram', 'form', 'form', 'listen', 'form'],
    quiet: ['form', 'form', 'talk', 'form', 'form', 'gram', 'form', 'form', 'read', 'form'],
  },
}
/** The step to ask: the nearest one below that exists. */
const rung = (steps: string[][], n: number) => { for (let k = Math.min(n, steps.length - 1); k >= 0; k--) if (steps[k]!.length) return steps[k]!; return steps.find(s => s.length) ?? [] }
/** Where a new sentence starts: around the level, now and then one step up or down. */
const start = (level: number, r: Rnd) => Math.min(2, Math.max(0, Math.round(level / 6 + (r() - .5) * 1.6)))
const without = (kinds: string[], ...drop: (string | undefined)[]) => { const rest = kinds.filter(k => !drop.includes(k)); return rest.length ? rest : kinds }

/** The sentence of a grammar exercise has already been in the round. */
const shown = (x: { t: Topic }, kind: string, seen: ReadonlySet<string>) => { const e = x.t.exercises[Number(kind.slice(1))]!; return 'ask' in e && seen.has(e.ask) }

export type Options = { size?: number; mute?: boolean; level?: Level; all?: Topic[]; recent?: ReadonlySet<string>; turns?: Map<string, number>; focus?: Focus }
export function round(topics: Topic[], cards: Map<string, Card>, now: number, r: Rnd, { size = 10, mute = false, level = START, all = topics, recent, turns: seedTurns, focus = 'mixed' }: Options = {}): Ex[] {
  const pool = topics.flatMap(t => concepts(t).map(x => ({ ...x, t, topic: t.id })))
  type Row = typeof pool[number]
  const by = new Map(pool.map(x => [x.c, x])), used = new Set<string>(), turns = new Map(seedTurns)
  const take = (list: Row[], n: number, fresh: number) => {
    if (n <= 0) return []
    const avail = list.filter(x => !used.has(x.c))
    const cool = recent?.size ? avail.filter(x => !recent.has(x.c)) : avail
    const picked = choose(cool.length >= n ? cool : avail, cards, now, n, r, fresh, turns)
    return picked.map(c => { used.add(c); return by.get(c)! })
  }
  const plan = PLANS[focus][mute ? 'quiet' : 'audio']
  const order = Array.from({ length: size }, (_, i) => plan[i % plan.length]!), count = (f: Family) => order.filter(x => x === f).length
  /** A sentence is seen once in a round, whatever the question. */
  const seen = new Set<string>()
  const deal = (x: Row, kind: string) => {
    const e = make(x.t, x, kind, r, { mute, all, not: seen })
    for (const i of [e.answer, ...e.talk?.map(l => l[1]) ?? []]) if (i) { seen.add(i.id); used.add(`${x.topic}:${i.id}`) }
    return e
  }
  const hand: Record<Family, Ex[]> = { form: [], gram: [], talk: [], listen: [], read: [], vocab: [] }

  // The scarce ones choose first, and never the same way as the last time if there is another.
  for (const f of ['talk', 'gram'] as const) for (let n = count(f); n > 0; n--) {
    const free = pool.filter(x => x.ways[f]?.[0]!.some(k => !shown(x, k, seen))), [x] = take(free, 1, n === 1 ? 1 : 0)
    if (!x) break
    const kinds = x.ways[f]![0]!, open = kinds.filter(k => !shown(x, k, seen)), other = open.filter(k => typeOf(x.t, k) !== cards.get(x.c)?.last)
    hand[f].push(deal(x, one(other.length ? other : open, r)))
  }
  let prev = ''
  for (const x of take(pool.filter(x => x.ways.vocab), count('vocab'), 1)) {
    const card = cards.get(x.c), k = one(without(rung(x.ways.vocab!, card?.next.vocab ?? 0), card?.last, prev), r)
    prev = k; hand.vocab.push(deal(x, k))
  }
  for (const x of take(pool.filter(x => x.ways.listen), count('listen'), 1)) hand.listen.push(deal(x, one(rung(x.ways.listen!, cards.get(x.c)?.next.listen ?? start(level.listen, r)), r)))
  for (const x of take(pool.filter(x => x.ways.read), count('read'), 1)) hand.read.push(deal(x, 'said'))
  // Grammar already brings holes, so a sentence is put together from the start. Only some can be transformed: those places look among them.
  const steps = Array.from({ length: count('form') }, () => Math.max(1, start(level.form, r))), top = steps.filter(x => x === 2).length
  const form = (x: Row, n: number) => deal(x, one(rung(x.ways.form!, n), r))
  const turned = take(pool.filter(x => x.ways.form?.[2]!.length), top, 1).map(x => form(x, cards.get(x.c)?.next.form === 0 ? 0 : 2))
  const low = steps.filter(x => x < 2)
  hand.form = shuffle([...turned, ...take(pool.filter(x => x.ways.form), steps.length - turned.length, turned.length ? 0 : 1).map((x, i) => form(x, cards.get(x.c)?.next.form ?? low[i] ?? 1))], r)

  const out = order.flatMap(f => hand[f].splice(0, 1))
  if (out.length < size) {
    const fallback: Family[] = mute
      ? ['read', 'form', 'gram', 'talk', 'vocab']
      : focus === 'listen'
        ? ['listen', 'talk', 'form', 'gram', 'vocab']
        : focus === 'gram'
          ? ['gram', 'form', 'talk', 'listen', 'vocab']
          : ['form', 'listen', 'gram', 'talk', 'vocab']
    while (out.length < size) {
      let added = false
      for (const f of fallback) {
        const avail = pool.filter(x => x.ways[f]?.length && !used.has(x.c))
        if (!avail.length) continue
        const [x] = take(avail, 1, 0)
        if (!x) continue
        let k: string
        if (f === 'read') k = 'said'
        else if (f === 'talk' || f === 'gram') {
          const kinds = x.ways[f]![0]!, open = kinds.filter(w => !shown(x, w, seen))
          k = one(open.length ? open : kinds, r)
        } else {
          const step = cards.get(x.c)?.next[f] ?? (f === 'vocab' ? 0 : start(level[f], r))
          k = one(rung(x.ways[f]!, step), r)
        }
        out.push(deal(x, k))
        added = true
        break
      }
      if (!added) break
    }
  }
  return out
}

/** The same question for the other mode when the sound is switched in the middle of a round. */
export function adapt(topics: Topic[], e: Ex, r: Rnd, mute: boolean): Ex {
  if (mute ? !e.ear : !e.read && (e.type !== 'ask' || e.ear)) return e
  const t = topics.find(x => x.id === e.topic)!, c = concepts(t).find(x => x.c === e.c)!
  const kind = mute && !readable(e.how) ? 'said' : !mute && e.how === 'said' ? one(c.ways.listen!.slice(0, 2).flat(), r) : e.how
  return make(t, c, kind, r, { mute, all: topics })
}

/** Re-order options/tiles so a retried miss never keeps the answer at the same letter. */
function reshuffle(e: Ex, r: Rnd): Ex {
  if (e.kind === 'choose') {
    const order = shuffle(e.opts.map((o, i) => [o, i] as const), r)
    if (order.length > 1 && order.findIndex(([, i]) => i === e.right) === e.right) order.push(order.shift()!)
    return { ...e, opts: order.map(([o]) => o), right: order.findIndex(([, i]) => i === e.right) }
  }
  if (e.kind === 'scene') {
    const order = shuffle(e.things.map((t, i) => [t, i] as const), r)
    if (order.length > 1 && order.findIndex(([, i]) => i === e.right) === e.right) order.push(order.shift()!)
    return { ...e, things: order.map(([t]) => t), right: order.findIndex(([, i]) => i === e.right) }
  }
  return { ...e, tiles: shuffle(e.tiles, r) }
}

/** What to ask when a miss comes back later in the round: a word returns inside another sentence, the rest reshuffled. */
export function retry(topics: Topic[], e: Ex, r: Rnd, mute: boolean): Ex {
  const t = topics.find(x => x.id === e.topic)!, c = concepts(t).find(x => x.c === e.c)!
  if (!['hear', 'pick', 'scene', 'use'].includes(e.type) || !c.ways.vocab?.[1]) return reshuffle(e, r)
  const x = make(t, c, 'use', r, { mute, all: topics, not: new Set(e.answer ? [e.answer.id] : []) })
  return x.answer?.id === e.answer?.id ? make(t, c, 'hear', r, { mute, all: topics }) : x
}

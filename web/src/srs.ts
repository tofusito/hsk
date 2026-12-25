/** Spaced repetition, derived by replaying the shared list of answers. */
export type Answer = { id: string; at: number; c: string; k: string; ok: boolean }
/** Three skills with a ladder each. A step is what the kind of exercise asks for, easy first. */
export type Skill = 'form' | 'listen' | 'vocab'
const STEP: Record<string, [Skill, number] | undefined> = {
  gap: ['form', 0], build: ['form', 1], turn: ['form', 2],
  phrase: ['listen', 0], said: ['listen', 0], hgap: ['listen', 1], hbuild: ['listen', 2],
  hear: ['vocab', 0], pick: ['vocab', 0], scene: ['vocab', 0], use: ['vocab', 1], which: ['form', 1],
  // no longer dealt, but still in the list of answers
  words: ['listen', 0],
}
/** `next` is the step this concept is ready for in each skill. */
export type Card = { box: number; due: number; n: number; fails: number; last: string; next: Partial<Record<Skill, number>> }
/** How well each skill goes in general, 0 to 12. It decides where a new sentence starts. */
export type Level = Record<Skill, number>
export const START: Level = { form: 3, listen: 3, vocab: 3 }
export function rate(l: Level, a: Answer): Level {
  const s = STEP[a.k]?.[0]
  return s ? { ...l, [s]: Math.min(12, Math.max(0, l[s] + (a.ok ? 1 : -2))) } : l
}
export const level = (list: Iterable<Answer>) => inOrder(list).reduce(rate, START)

const MIN = 60_000, DAY = 86_400_000
/** Wait after reaching each box. Box 0 is a failed answer: back in ten minutes. */
export const WAIT = [10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 90 * DAY]
export const KNOWN = 2

export function step(c: Card | undefined, a: Answer): Card {
  const old = c ?? { box: 0, due: 0, n: 0, fails: 0, last: '', next: {} }
  // This is review of a course already taken: right at first sight skips a step.
  // An early review (free practice, before it is due) never pushes the card further.
  const box = !a.ok ? 0 : !c ? 2 : a.at < old.due - DAY / 2 && old.box > 0 ? old.box : Math.min(old.box + 1, WAIT.length - 1)
  const due = a.ok && box === old.box && c && box > 0 && box < WAIT.length - 1 ? old.due : a.at + WAIT[box]!
  const s = STEP[a.k]
  return { box, due, n: old.n + 1, fails: old.fails + (a.ok ? 0 : 1), last: a.k, next: s ? { ...old.next, [s[0]]: Math.min(2, Math.max(0, s[1] + (a.ok ? 1 : -1))) } : old.next }
}

const inOrder = (list: Iterable<Answer>) => [...list].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1))
export function fold(list: Iterable<Answer>): Map<string, Card> {
  const m = new Map<string, Card>()
  for (const a of inOrder(list)) m.set(a.c, step(m.get(a.c), a))
  return m
}

/** What to practise now: every topic takes a turn, overdue first, always leaving room for something new (`fresh`).
 *  `turns` counts what each topic already has in the round when it is chosen in several goes. */
export function choose(all: { c: string; tier: number; topic: string }[], cards: Map<string, Card>, now: number, size: number, rnd: () => number, room = 3, turns = new Map<string, number>()): string[] {
  const mix = <T,>(a: T[]) => a.map(x => [rnd(), x] as const).sort((p, q) => p[0] - q[0]).map(x => x[1])
  const old = all.filter(x => cards.has(x.c)).sort((a, b) => cards.get(a.c)!.due - cards.get(b.c)!.due)
  const fresh = mix(all.filter(x => !cards.has(x.c))).sort((a, b) => a.tier - b.tier)
  const line = [...old.filter(x => cards.get(x.c)!.due <= now), ...fresh, ...old.filter(x => cards.get(x.c)!.due > now)]
  const out: string[] = []
  let news = Math.min(fresh.length, room)
  while (out.length < size && line.length) {
    const must = size - out.length <= news
    // The first in line of the topic with fewest turns so far.
    let best = -1
    line.forEach((x, i) => { if ((!must || !cards.has(x.c)) && (best < 0 || (turns.get(x.topic) ?? 0) < (turns.get(line[best]!.topic) ?? 0))) best = i })
    const [x] = line.splice(best, 1)
    if (!cards.has(x!.c)) news--
    turns.set(x!.topic, (turns.get(x!.topic) ?? 0) + 1)
    out.push(x!.c)
  }
  return mix(out)
}

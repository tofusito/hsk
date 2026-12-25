/** Spaced repetition, derived by replaying the shared list of answers. */
export type Answer = { id: string; at: number; c: string; k: string; ok: boolean }
export type Card = { box: number; due: number; n: number; fails: number; last: string }

const MIN = 60_000, DAY = 86_400_000
/** Wait after reaching each box. Box 0 is a failed answer: back in ten minutes. */
export const WAIT = [10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 90 * DAY]
export const KNOWN = 2

export function step(c: Card | undefined, a: Answer): Card {
  const old = c ?? { box: 0, due: 0, n: 0, fails: 0, last: '' }
  // This is review of a course already taken: right at first sight skips a step.
  // An early review (free practice, before it is due) never pushes the card further.
  const box = !a.ok ? 0 : !c ? 2 : a.at < old.due - DAY / 2 && old.box > 0 ? old.box : Math.min(old.box + 1, WAIT.length - 1)
  const due = a.ok && box === old.box && c && box > 0 && box < WAIT.length - 1 ? old.due : a.at + WAIT[box]!
  return { box, due, n: old.n + 1, fails: old.fails + (a.ok ? 0 : 1), last: a.k }
}

export function fold(list: Iterable<Answer>): Map<string, Card> {
  const m = new Map<string, Card>()
  for (const a of [...list].sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1))) m.set(a.c, step(m.get(a.c), a))
  return m
}

/** What to practise now: every topic takes a turn, overdue first, always leaving room for something new. */
export function choose(all: { c: string; tier: number; topic: string }[], cards: Map<string, Card>, now: number, size: number, rnd: () => number): string[] {
  const mix = <T,>(a: T[]) => a.map(x => [rnd(), x] as const).sort((p, q) => p[0] - q[0]).map(x => x[1])
  const old = all.filter(x => cards.has(x.c)).sort((a, b) => cards.get(a.c)!.due - cards.get(b.c)!.due)
  const fresh = mix(all.filter(x => !cards.has(x.c))).sort((a, b) => a.tier - b.tier)
  const line = [...old.filter(x => cards.get(x.c)!.due <= now), ...fresh, ...old.filter(x => cards.get(x.c)!.due > now)]
  const turns = new Map<string, number>(), out: string[] = []
  let news = Math.min(fresh.length, 3)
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

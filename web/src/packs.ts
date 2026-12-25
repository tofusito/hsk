/** Joins the parts of a topic. Overlays only ever add. */
import type { Part, Topic } from './types'

export function merge(parts: Part[]): Topic {
  const [first] = parts
  if (!first?.title) throw new Error(`topic ${first?.id}: the first part has no title`)
  const list = <K extends 'items' | 'notes' | 'dialogues' | 'exercises' | 'tones_syl' | 'words'>(k: K) => parts.flatMap(p => (p[k] ?? []) as unknown[]) as Topic[K]
  const own = <K extends 'items' | 'notes' | 'dialogues'>(k: K) => parts.flatMap(p => (p[k] ?? []).map(x => p.tag ? { ...x, tag: p.tag } : x)) as Topic[K]
  return {
    id: first.id, title: parts.findLast(p => p.title)!.title!,
    items: own('items'), notes: own('notes'), dialogues: own('dialogues'),
    exercises: list('exercises'), tones_syl: list('tones_syl'), words: list('words'),
    groups: Object.assign({}, ...parts.map(p => p.groups)), syls: Object.assign({}, ...parts.map(p => p.syls)), glosses: Object.assign({}, ...parts.map(p => p.glosses)),
  }
}

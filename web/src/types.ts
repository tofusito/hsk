/** Shape of the compiled topic files (see tools/build_content.py). */
export type Word = { h: string; p: string; s: string[]; t: number[] }
export type Piece = Word | string
export type Item = {
  id: string; es: string; hint?: string; g: string; pg?: number; ex?: string; hz?: 1; note?: string; v?: string
  /** a number, or the drawing itself (SVG) */
  pic?: string
  /** where it comes from, when it is not part of the public pack */
  tag?: string
  w: Piece[]; py: string; zh: string; same?: string; ok: string[]
  /** audio files, normal and slow, with the start of every syllable plus the end */
  a: string; b: string; m: number[]; n: number[]
}
export type Block = {
  p?: string; ex?: string[]; tones?: string[]; say?: string[]; sounds?: [string, string][]; table?: { head: string[]; rows: string[][] }
}
export type Note = { id: string; title: string; tag?: string; pg?: number; tab?: 'tonos' | 'sonidos'; body: Block[] }
export type Dialogue = { id: string; title: string; sum: string; tag?: string; pg?: number; lines: [string, string][] }
export type Authored =
  | { k: 'gap'; c: string; ask: string; hole: number; opts: Word[]; right: number; es: string; why?: string }
  | { k: 'quiz'; c: string; q: string; opts: string[]; say?: string; why: string }
  | { k: 'hear'; c: string; syl: string; opts: string[]; why: string }
  | { k: 'dialog'; c: string; d: string; q: string; opts: string[]; why: string }
  | { k: 'reply'; c: string; heard: string; opts: string[]; why: string }
export type Topic = {
  id: string; title: { w: Piece[]; es: string }
  items: Item[]; notes: Note[]; dialogues: Dialogue[]; exercises: Authored[]
  groups: Record<string, [string, number]>
  syls: Record<string, [string, string]>; tones_syl: string[]; words: string[]
}
/** One topic can come in parts: the public pack first, then private overlays with a `tag`. */
export type Part = Partial<Topic> & { id: string; tag?: string }
export type Entry = { id: string; files: string[] }

export const words = (w: Piece[]) => w.filter((x): x is Word => typeof x !== 'string')
export const tonesOf = (i: Item) => words(i.w).flatMap(x => x.t)

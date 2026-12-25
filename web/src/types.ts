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
  /** the recording, and the start of every syllable in it plus the end */
  a: string; m: number[]
}
export type Block = {
  p?: string; ex?: string[]; tones?: string[]; say?: string[]; sounds?: [string, string][]; table?: { head: string[]; rows: string[][] }
}
export type Note = { id: string; title: string; tag?: string; pg?: number; tab?: 'tonos' | 'sonidos'; body: Block[] }
export type Dialogue = { id: string; title: string; sum: string; tag?: string; pg?: number; lines: [string, string][] }
export type Authored =
  | { k: 'gap'; c: string; ask: string; hole: number; opts: Word[]; right: number; es: string; why?: string }
  | { k: 'turn'; c: string; from: Piece[]; do: string; with: Word[] }
  /** `ask` is the right sentence and `bad` three ways of getting it wrong */
  | { k: 'which'; c: string; ask: string; bad: Piece[][]; why: string }
  | { k: 'quiz'; c: string; q: string; opts: string[]; say?: string; why: string }
  | { k: 'hear'; c: string; syl: string; opts: string[]; why: string }
  | { k: 'dialog'; c: string; d: string; q: string; opts: string[]; why: string }
  | { k: 'reply'; c: string; heard: string; opts: string[]; why: string }
export type Topic = {
  id: string; title: { w: Piece[]; es: string }
  items: Item[]; notes: Note[]; dialogues: Dialogue[]; exercises: Authored[]
  groups: Record<string, [string, number]>
  syls: Record<string, string>; tones_syl: string[]; words: string[]
  /** meaning in Spanish of the words of a sentence: by «字», or by «字/zì» when the reading matters */
  glosses: Record<string, string>
}
/** One topic can come in parts: the public pack first, then private overlays with a `tag`. */
export type Part = Partial<Topic> & { id: string; tag?: string }
export type Entry = { id: string; files: string[] }

export const words = (w: Piece[]) => w.filter((x): x is Word => typeof x !== 'string')
export const tonesOf = (i: Item) => words(i.w).flatMap(x => x.t)
/** Tones as written: a mark over the vowel, or none. What is said can differ (see Word.t). */
export const mark = (s: string) => { const m = s.normalize('NFD'); return m.includes('\u0304') ? 1 : m.includes('\u0301') ? 2 : m.includes('\u030c') ? 3 : m.includes('\u0300') ? 4 : 5 }
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC').toLowerCase()

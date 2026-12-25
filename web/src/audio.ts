/** One shared <audio>: it ignores the iPhone silent switch and lets the strokes follow currentTime. */
import { useSyncExternalStore } from 'react'
import { isMute } from './prefs'

const el = new Audio()
const blobs = new Map<string, Promise<string>>()
let key = '', wait = 0, queue = '', run = 0
const subs = new Set<() => void>()
const tell = () => subs.forEach(f => f())
const set = (k: string) => { if (k !== key) { key = k; tell() } }
const line = (k: string) => { if (k !== queue) { queue = k; tell() } }
const listen = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function load(file: string): Promise<string> {
  let p = blobs.get(file)
  if (!p) {
    p = fetch('/audio/' + file).then(r => { if (!r.ok) throw new Error('audio ' + r.status); return r.blob() }).then(b => URL.createObjectURL(b))
    p.catch(() => blobs.delete(file))
    blobs.set(file, p)
    if (blobs.size > 80) { const [k, old] = blobs.entries().next().value!; blobs.delete(k); old.then(u => u !== el.src && URL.revokeObjectURL(u), () => {}) }
  }
  return p
}

/** Slow is the same recording stretched on the device, pitch untouched: half the files and the tones stay true. */
const SLOW = .72
/** Name under which the slow version of a file plays. */
export const slow = (file: string) => file + '*'

/** Resolves true when it played to the end, false when stopped, replaced or refused. */
async function play(id: string, src: string | Promise<string>, rate = 1): Promise<boolean> {
  if (isMute()) return false
  const mine = ++wait
  el.pause()
  set(id)
  try {
    const url = await src
    if (mine !== wait) return false
    el.src = url
    el.preservesPitch = true
    el.playbackRate = rate
    await el.play()
  } catch {
    if (mine === wait) set('')
    return false
  }
  return new Promise(done => {
    const end = (full: boolean) => {
      el.removeEventListener('ended', yes); el.removeEventListener('pause', no)
      if (mine === wait) set('')
      done(full)
    }
    const yes = () => end(true)
    const no = () => { if (!el.ended) end(false) }
    el.addEventListener('ended', yes); el.addEventListener('pause', no)
  })
}
const file = (f: string, slowly: boolean) => play(slowly ? slow(f) : f, load(f), slowly ? SLOW : 1)
export const playFile = (f: string, slowly = false) => { run++; line(''); return file(f, slowly) }
/** One after another with a breath between them, under one name. Anything else that plays cuts it. */
export async function playList(id: string, files: string[], slowly = false) {
  const mine = ++run
  line(slowly ? slow(id) : id)
  for (const f of files) {
    if (!await file(f, slowly) || mine !== run) break
    await new Promise(r => setTimeout(r, 350))
    if (mine !== run) return
  }
  if (mine === run) line('')
}
export const stop = () => { run++; wait++; el.pause(); line(''); set('') }
export const position = () => el.currentTime
export const usePlaying = () => useSyncExternalStore(listen, () => key)
/** Name of the list that is playing. */
export const useQueue = () => useSyncExternalStore(listen, () => queue)

/** The first touch unlocks later playback on iPhone and iPad. */
export function unlock() {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer)
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i) }
  s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true)
  b.fill(128, 44)
  const url = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))
  const first = () => {
    if (isMute()) return
    removeEventListener('pointerdown', first, true)
    if (!el.src) { el.src = url; el.play().catch(() => {}) }
  }
  addEventListener('pointerdown', first, true)
}

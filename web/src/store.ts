/** Answers live on the device (IndexedDB) and are exchanged with the server when there is one. */
import { useSyncExternalStore } from 'react'
import { fold, level as levelOf, rate, START, step, type Answer, type Card } from './srs'
import { merge } from './packs'
import type { Entry, Part, Topic } from './types'

type Row = Answer & { new?: 1 }
let db: IDBDatabase | undefined
const rows = new Map<string, Row>()
export let cards = new Map<string, Card>()
export let level = START
let rev = 0, cache: { rev: number; answers: Answer[]; cards: Map<string, Card> } = { rev: -1, answers: [], cards }
const dataSubs = new Set<() => void>()
const notifyData = () => { rev++; dataSubs.forEach(f => f()) }
const replay = () => { cards = fold(rows.values()); level = levelOf(rows.values()); notifyData() }
export const useProgressData = () => useSyncExternalStore(
  f => { dataSubs.add(f); return () => { dataSubs.delete(f) } },
  () => cache.rev === rev ? cache : (cache = { rev, answers: [...rows.values()], cards }),
)
let since = 0
export type Status = { pending: number; sync: 'ok' | 'off' | 'error' | 'login'; audio: number; total: number }
let status: Status = { pending: 0, sync: 'off', audio: 0, total: 0 }
const subs = new Set<() => void>()
const put = (p: Partial<Status>) => { status = { ...status, ...p }; subs.forEach(f => f()) }
export const useStatus = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => status)
const pending = () => [...rows.values()].filter(r => r.new)

const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
function save(list: Row[]) {
  if (!db) return
  const t = db.transaction(['answers', 'kv'], 'readwrite')
  for (const r of list) t.objectStore('answers').put(r)
  t.objectStore('kv').put(since, 'since')
}

export async function open() {
  try {
    const r = indexedDB.open('hsk', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('answers', { keyPath: 'id' }); r.result.createObjectStore('kv') }
    db = await done(r)
    const t = db.transaction(['answers', 'kv'])
    const [list, n] = await Promise.all([done(t.objectStore('answers').getAll() as IDBRequest<Row[]>), done(t.objectStore('kv').get('since'))])
    for (const x of list) rows.set(x.id, x)
    since = n ?? 0
    navigator.storage?.persist?.().catch(() => {})
  } catch { /* private window: progress stays in memory and on the server */ }
  replay()
  put({ pending: pending().length })
}

const uid = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('')
export function answer(c: string, k: string, ok: boolean) {
  const a: Row = { id: uid(), at: Date.now(), c, k, ok, new: 1 }
  rows.set(a.id, a)
  cards = new Map(cards).set(c, step(cards.get(c), a))
  level = rate(level, a)
  notifyData()
  save([a])
  put({ pending: pending().length })
  clearTimeout(timer)
  timer = setTimeout(sync, 1500)
}

let timer: ReturnType<typeof setTimeout> | undefined, busy = false
export async function sync() {
  if (busy) return
  busy = true
  try {
    for (let more = true, guard = 0; more && guard < 200; guard++) {
      const send = pending().slice(0, 400)
      const r = await fetch('/api/sync', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ since, events: send.map(({ new: _, ...a }) => a) }) })
      // Whatever guards the address (Cloudflare Access, a proxy) wants a new sign-in.
      if (r.type === 'opaqueredirect' || r.status === 401) { put({ sync: 'login' }); return }
      if (!r.ok) { put({ sync: 'error' }); return }
      const got = await r.json() as { last: number; more: boolean; events: Answer[] }
      const back = got.last < since
      const changed: Row[] = []
      for (const s of send) { const c = { ...s }; delete c.new; rows.set(c.id, c); changed.push(c) }
      for (const a of got.events) if (!rows.has(a.id)) { rows.set(a.id, a); changed.push(a) }
      // The server went back in time (restored copy): give it everything again.
      if (back) for (const x of rows.values()) { x.new = 1; changed.push(x) }
      since = got.last
      save(changed)
      more = got.more || pending().length > 0
    }
    replay()
    put({ pending: pending().length, sync: 'ok' })
  } catch { put({ sync: 'off' }) } finally { busy = false }
}

export function follow() {
  addEventListener('online', sync)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync() })
  sync()
}

export const topics: Topic[] = []
export async function content() {
  const get = async <T,>(f: string): Promise<T> => { const r = await fetch('/content/' + f); if (!r.ok) throw new Error(f + ' ' + r.status)
    const t = await r.text()
    // The first visit runs before the service worker is in charge.
    if ('caches' in window && !navigator.serviceWorker?.controller) caches.open('content').then(c => c.put('/content/' + f, new Response(t, { headers: { 'content-type': 'application/json' } }))).catch(() => {})
    return JSON.parse(t) as T
  }
  const idx = await get<Entry[]>('index.json')
  topics.splice(0, topics.length, ...await Promise.all(idx.map(e => Promise.all(e.files.map(f => get<Part>(f))).then(merge))))
}

/** Every recording is kept on the device, so the whole app works without network. */
export async function keepAudio() {
  if (!('caches' in window)) return
  const want = new Set(topics.flatMap(t => [...t.items.map(i => i.a), ...Object.values(t.syls)]).map(f => '/audio/' + f))
  const c = await caches.open('audio')
  const have = new Set((await c.keys()).map(r => decodeURI(new URL(r.url).pathname)))
  for (const h of have) if (!want.has(h)) { c.delete(h); have.delete(h) }
  put({ audio: have.size, total: want.size })
  const todo = [...want].filter(f => !have.has(f))
  let n = have.size
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let f = todo.pop(); f; f = todo.pop()) try {
      const r = await fetch(f)
      if (r.ok && !r.redirected) { await c.put(f, r); put({ audio: ++n }) }
    } catch { return }
  }))
}

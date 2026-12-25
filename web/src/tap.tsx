/** Tap a word of a sentence to see what it means. One label for the whole page. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { hideTapHint, tapHint, useTapHint } from './prefs'
import { topics } from './store'
import { words, type Word } from './types'

let book: Map<string, string> | undefined
/** By reading first, because 上 is not the same in 上课 and in 桌子上. */
export function meaning(w: Word) {
  if (!book) {
    book = new Map()
    for (const t of topics) for (const i of t.items) if (i.w.length === 1) for (const w of words(i.w)) for (const k of [`${w.h}/${w.p}`, w.h]) if (!book.has(k)) book.set(k, i.es)
    for (const t of topics) for (const [k, es] of Object.entries(t.glosses)) book.set(k, es)
  }
  return book.get(`${w.h}/${w.p}`) ?? book.get(w.h)
}

type Open = { el: HTMLElement; es: string }
let open: Open | undefined
const subs = new Set<() => void>()
const show = (o?: Open) => { if (o !== open) { open = o; subs.forEach(f => f()) } }
const useOpen = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => open)

export function Tap({ w, children }: { w: Word; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null), on = useOpen()?.el === ref.current && !!ref.current, es = meaning(w)
  useEffect(() => { const el = ref.current; return () => { if (open?.el === el) show() } }, [])
  if (!es) return children
  return <button ref={ref} type="button" data-word="" aria-expanded={on} className={`-mx-1 rounded-lg px-1 transition-colors duration-150 ${on ? 'bg-ink/12' : ''}`}
    onClick={() => { if (tapHint()) hideTapHint(); show(on ? undefined : { el: ref.current!, es }) }}>{children}</button>
}

/** The label. It closes with a tap anywhere else, when the page moves or with Escape. */
export function Meaning() {
  const o = useOpen(), box = useRef<HTMLDivElement>(null), [at, setAt] = useState({ x: 0, y: 0, from: '50% 100%' })
  useLayoutEffect(() => {
    if (!o || !box.current) return
    const a = o.el.getBoundingClientRect(), w = box.current.offsetWidth, h = box.current.offsetHeight, mid = a.left + a.width / 2
    const x = Math.max(12, Math.min(innerWidth - w - 12, mid - w / 2)), above = a.top - h - 8 >= 8
    setAt({ x, y: above ? a.top - h - 8 : a.bottom + 8, from: `${mid - x}px ${above ? '100%' : '0%'}` })
  }, [o])
  useEffect(() => {
    if (!o) return
    const away = (e: Event) => { if (!o.el.contains(e.target as Node)) show() }, shut = () => show(), key = (e: KeyboardEvent) => { if (e.key === 'Escape') show() }
    addEventListener('pointerdown', away, true); addEventListener('scroll', shut, true); addEventListener('resize', shut); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('scroll', shut, true); removeEventListener('resize', shut); removeEventListener('keydown', key) }
  }, [o])
  return createPortal(<div aria-live="polite">{o && <div key={o.es} ref={box} className="meaning" style={{ left: at.x, top: at.y, transformOrigin: at.from }}>{o.es}</div>}</div>, document.body)
}

export const TapHint = ({ className = '' }: { className?: string }) => useTapHint() ? <p className={`text-[15px] leading-6 text-mute ${className}`}>Toca una palabra para ver qué significa.</p> : null

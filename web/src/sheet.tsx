/** What appears after answering: the right answer, how it sounds and why. */
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { Icon, Thing } from './art'
import { Lines, PlayAll } from './play'
import type { Opt, Said } from './round'
import { Listen, Say } from './say'
import { TapHint } from './tap'
import { mark, tonesOf, words, type Item } from './types'

const put = (s: string, t: number) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/, ['', '\u0304', '\u0301', '\u030c', '\u0300'][t]!).normalize('NFC')
/** Syllables that are written with one tone and said with another. */
export function shifts(i: Item): string | undefined {
  const x = words(i.w).flatMap(w => w.s.map((s, k) => [s, w.t[k]!] as const)).filter(([s, t]) => t < 5 && mark(s) !== t && mark(s) !== 5)
  return x.length ? [...new Set(x.map(([s, t]) => `${s} suena ${put(s, t)}`))].join(' y ') : undefined
}

export type Picked = { opt?: Opt; item?: Item; text?: string; es?: string }

function PickedContent({ p }: { p: Picked }) {
  if (p.opt?.w) return <span className="inline-flex flex-wrap items-end justify-start gap-x-2.5 gap-y-1"><Say item={{ w: p.opt.w, a: '', m: [] }} size="s" className="!justify-start" /></span>
  if (p.opt?.es) return <span className="text-[16px] leading-6 first-letter:uppercase">{p.opt.es}</span>
  if (p.opt?.text) return <span className="text-[16px] leading-6">{p.opt.text}</span>
  if (p.item) return <span className="inline-flex items-center gap-2">{p.item.pic && <Thing pic={p.item.pic} className="size-8 shrink-0" />}<span className="text-[16px] leading-6 first-letter:uppercase">{p.item.es}</span></span>
  if (p.text) return <span className="text-[16px] leading-6">{p.text}</span>
  return null
}

export function Sheet({ ok, item, talk, pic, note, why, picked, next, label = 'Seguir' }: { ok: boolean; item?: Item; talk?: Said[]; pic?: boolean; note?: string; why?: string; picked?: Picked; next: () => void; label?: string }) {
  const calm = useReducedMotion(), btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { btn.current?.focus({ preventScroll: true }) }, [])
  const shift = item && !talk && shifts(item)
  const noteText = [why, shift && `Aquí ${shift}.`].filter(Boolean).join(' ')
  const showContrast = !ok && picked && (picked.opt || picked.item || picked.text)
  return <motion.div role="status" data-testid="result-sheet" data-ok={ok ? 'true' : 'false'} initial={{ transform: calm ? 'translateY(0%)' : 'translateY(100%)', opacity: calm ? 0 : 1 }} animate={{ transform: 'translateY(0%)', opacity: 1 }} transition={{ duration: calm ? .15 : .28, ease: [.32, .72, 0, 1] }}
    className="sheet-panel">
    <div className="mx-auto min-h-0 w-full max-w-[560px] overflow-y-auto">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-[17px] leading-11 font-semibold ${ok ? 'text-good' : 'text-bad'}`}><Icon n={ok ? 'ok' : 'close'} s={22} />{ok ? 'Bien' : 'Era esto'}</p>
          {note && !showContrast && <p className="mt-1 text-[16px] leading-6">{note}</p>}
        </div>
        {talk ? <PlayAll id="sheet" name="la conversación" lines={talk} /> : item && <Listen s={{ a: item.a }} />}
      </div>
      {showContrast && <div data-testid="correction-contrast" className="mt-2 grid gap-2">
        <div className="contrast-row contrast-bad">
          <span className="contrast-label"><Icon n="close" s={14} />Tu respuesta</span>
          <div className="min-w-0"><PickedContent p={picked} /></div>
        </div>
        <div className="contrast-row contrast-good">
          <span className="contrast-label"><Icon n="ok" s={14} />Correcta</span>
          <div className="min-w-0">
            {talk && !item ? <p className="text-[16px] leading-6 font-semibold first-letter:uppercase">{note}</p> : item ? <div className="flex items-center gap-3">{pic && <Thing pic={item.pic} className="size-10 shrink-0" />}<div className="min-w-0"><Say item={item} tap size="s" className="!justify-start" /><p className="mt-0.5 text-[15px] leading-5 first-letter:uppercase">{item.es}</p></div></div> : note && <p className="text-[16px] leading-6 font-semibold">{note}</p>}
          </div>
        </div>
      </div>}
      {talk ? <div className="mt-3"><Lines lines={talk} es /></div> : !showContrast && item && <div className="mt-3 flex items-center justify-center gap-5">{pic && <Thing pic={item.pic} className="size-16 shrink-0" />}<div className="min-w-0 text-center"><Say item={item} tap size={tonesOf(item).length > 9 ? 'm' : 'l'} /><p className="mt-1 text-[17px] leading-6 first-letter:uppercase">{item.es}</p></div></div>}
      {noteText && <div data-testid="sheet-rule" className="rule-box mt-3">
        <span className="text-[13px] font-semibold text-mute">{why ? 'Regla' : 'Tono'}</span>
        <p className="mt-0.5 text-[15px] leading-6 text-balance text-ink">{noteText}</p>
      </div>}
      {(talk || item) && <TapHint className="mt-3 text-center" />}
    </div>
    <button ref={btn} type="button" data-testid="sheet-next" onClick={next} className="press mx-auto mt-4 h-14 w-full max-w-[560px] shrink-0 rounded-full bg-ink text-[18px] font-semibold text-white">{label}</button>
  </motion.div>
}

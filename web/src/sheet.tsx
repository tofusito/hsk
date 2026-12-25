/** What appears after answering: the right answer, how it sounds and why. */
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { Icon, Thing } from './art'
import { Lines, PlayAll } from './play'
import type { Said } from './round'
import { Listen, Say } from './say'
import { TapHint } from './tap'
import { mark, tonesOf, words, type Item } from './types'

const put = (s: string, t: number) => s.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/, ['', '\u0304', '\u0301', '\u030c', '\u0300'][t]!).normalize('NFC')
/** Syllables that are written with one tone and said with another. */
export function shifts(i: Item): string | undefined {
  const x = words(i.w).flatMap(w => w.s.map((s, k) => [s, w.t[k]!] as const)).filter(([s, t]) => t < 5 && mark(s) !== t && mark(s) !== 5)
  return x.length ? [...new Set(x.map(([s, t]) => `${s} suena ${put(s, t)}`))].join(' y ') : undefined
}

export function Sheet({ ok, item, talk, pic, note, why, next, label = 'Seguir' }: { ok: boolean; item?: Item; talk?: Said[]; pic?: boolean; note?: string; why?: string; next: () => void; label?: string }) {
  const calm = useReducedMotion(), btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { btn.current?.focus({ preventScroll: true }) }, [])
  const shift = item && !talk && shifts(item)
  return <motion.div role="status" initial={{ transform: calm ? 'translateY(0%)' : 'translateY(100%)', opacity: calm ? 0 : 1 }} animate={{ transform: 'translateY(0%)', opacity: 1 }} transition={{ duration: calm ? .15 : .32, ease: [.32, .72, 0, 1] }}
    className={`absolute inset-x-0 bottom-0 z-20 flex max-h-[calc(100%-8px)] flex-col rounded-t-[24px] px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--color-line),0_-24px_60px_-20px_#17352d2e] bg-white`}>
    <div className="mx-auto min-h-0 w-full max-w-[560px] overflow-y-auto">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className={`flex items-center gap-2 text-[17px] leading-11 font-semibold ${ok ? 'text-good' : 'text-bad'}`}><Icon n={ok ? 'ok' : 'close'} s={22} />{ok ? 'Bien' : 'Era esto'}</p>
          {note && <p className="mt-1 text-[16px] leading-6">{note}</p>}
        </div>
        {talk ? <PlayAll id="sheet" name="la conversación" lines={talk} /> : item && <Listen s={{ a: item.a }} />}
      </div>
      {talk ? <div className="mt-3"><Lines lines={talk} es /></div> : item && <div className="mt-3 flex items-center justify-center gap-5">{pic && <Thing pic={item.pic} className="size-16 shrink-0" />}<div className="min-w-0 text-center"><Say item={item} tap size={tonesOf(item).length > 9 ? 'm' : 'l'} /><p className="mt-1 text-[17px] leading-6 first-letter:uppercase">{item.es}</p></div></div>}
      {(why || shift) && <p className="mx-auto mt-3 max-w-[46ch] text-center text-[16px] leading-6 text-balance text-mute">{[why, shift && `Aquí ${shift}.`].filter(Boolean).join(' ')}</p>}
      {(talk || item) && <TapHint className="mt-3 text-center" />}
    </div>
    <button ref={btn} type="button" onClick={next} className="press mx-auto mt-4 h-14 w-full max-w-[560px] shrink-0 rounded-full bg-ink text-[18px] font-semibold text-white">{label}</button>
  </motion.div>
}

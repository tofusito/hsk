/** Chinese on screen: tone strokes, pinyin, characters. The strokes fill while the audio plays. */
import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './art'
import { playFile, position, slow, stop, useAudioBusy, useAudioError, usePlaying } from './audio'
import { flipMute, useMute } from './prefs'
import { Tap } from './tap'
import type { Item, Piece, Word } from './types'
import type { Sound } from './round'

const D: Record<number, string> = { 1: 'M3 4.500H23', 2: 'M3 17Q14 14 23 4.500', 3: 'M3 9C6 22 14 22 23 8', 4: 'M4 4Q15 6 22 18.500', 6: 'M3 9C6 18 13 18.500 23 18.500' }
/** A neutral syllable is a dot; its height depends on the tone before it. */
const dot = (before?: number) => `M12.500 ${{ 1: 13, 2: 11, 3: 7, 6: 7, 4: 18 }[before ?? 1] ?? 13}h1`
const NAME = ['', 'alto', 'sube', 'baja y sube', 'cae', 'neutro', 'bajo']

export function Tones({ t, before, w = 26, light, on = true }: { t: number[]; before?: number; w?: number; light?: boolean; on?: boolean }) {
  return <span className="inline-flex justify-center" role="img" aria-label={'Tono: ' + t.map(x => NAME[x]).join(', ')}>
    {t.map((x, i) => {
      const d = x === 5 ? dot(i ? t[i - 1] : before) : D[x]!
      return <svg key={i} viewBox="0 0 26 22" width={w} height={w * 22 / 26} fill="none" strokeWidth="3" strokeLinecap="round" className="block">
        <path d={d} stroke={light ? '#ffffff55' : '#d3dcd2'} />
        <path d={d} data-ink="" pathLength={1} stroke={light ? '#fff' : 'var(--color-ink-red)'} style={{ strokeDasharray: '1 2', strokeDashoffset: on ? 0 : 1.2 }} />
      </svg>
    })}
  </span>
}

export function Han({ w, before, size = 'm', strokes = true, light, hide }: { w: Word; before?: number; size?: 's' | 'm' | 'l' | 'xl'; strokes?: boolean; light?: boolean; hide?: boolean }) {
  const px = { s: [17, 13, 20], m: [21, 14, 25], l: [27, 17, 34], xl: [36, 19, 44] }[size]!
  return <span className="inline-flex flex-col items-center leading-none">
    {strokes && <Tones t={w.t} before={before} w={Math.max(px[2]!, 0)} light={light} />}
    <span className="whitespace-nowrap font-semibold" style={{ fontSize: px[0], lineHeight: 1.35, visibility: hide ? 'hidden' : undefined }}>{w.p}</span>
    <span lang="zh-Hans" className="han whitespace-nowrap" style={{ fontSize: px[1], lineHeight: 1.4, visibility: hide ? 'hidden' : undefined }}>{w.h}</span>
  </span>
}

/** Fills the strokes inside `ref` in step with the shared audio element. */
function useInk(ref: React.RefObject<HTMLElement | null>, active: boolean, marks: number[]) {
  useEffect(() => {
    if (!active || !ref.current) return
    const ink = [...ref.current.querySelectorAll<SVGPathElement>('[data-ink]')]
    if (ink.length !== marks.length - 1) return
    let f = 0
    const draw = () => {
      const now = position()
      ink.forEach((p, i) => { const a = marks[i]!, b = marks[i + 1]!, k = Math.min(1, Math.max(0, (now - a) / Math.max(.12, b - a))); p.style.strokeDashoffset = String(k <= 0 ? 1.2 : 1 - k) })
      f = requestAnimationFrame(draw)
    }
    draw()
    return () => { cancelAnimationFrame(f); ink.forEach(p => { p.style.strokeDashoffset = '0' }) }
  }, [active, marks, ref])
}

/** Punctuation stays with the word before it when the sentence wraps. */
const joined = (w: Piece[]) => w.reduce<Piece[][]>((l, x) => { if (typeof x === 'string' && l.length) l.at(-1)!.push(x); else l.push([x]); return l }, [])

/** What Say needs of an item: a sentence that only exists to be changed has no recording. */
export type Spoken = Pick<Item, 'w' | 'a' | 'm'>

/** `tap` lets every word be touched to see its meaning: never before answering. */
export function Say({ item, size = 'm', light, hide, hole, fill, tap, className = '' }: { item: Spoken; size?: 's' | 'm' | 'l' | 'xl'; light?: boolean; hide?: boolean; hole?: number; fill?: Word; tap?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null), playing = usePlaying()
  useInk(ref, playing === item.a || playing === slow(item.a), item.m)
  let k = -1, last: number | undefined
  const cell = (x: Piece, i: number): ReactNode => {
    if (typeof x === 'string') return <span key={i} lang="zh-Hans" className="han self-end pb-0.5" style={{ fontSize: 15, marginRight: i === item.w.length - 1 ? -19 : undefined, visibility: hide ? 'hidden' : undefined }}>{x}</span>
    k++
    const b = last; last = x.t.at(-1)
    if (k === hole && !fill) return <span key={i} className="h-12 w-16 self-end rounded-xl border-2 border-dashed border-mute/50" role="img" aria-label="hueco" />
    const han = <Han key={i} w={k === hole && fill ? fill : x} before={b} size={size} light={light} hide={hide} />
    return tap ? <Tap key={i} w={x}>{han}</Tap> : han
  }
  return <span ref={ref} className={`inline-flex flex-wrap justify-center gap-x-3 gap-y-2 ${className}`}>{joined(item.w).map((g, i) => g.length > 1 ? <span key={i} className="inline-flex gap-x-1">{g.map(cell)}</span> : cell(g[0]!, i))}</span>
}

/** Inline notice when audio fails to load or autoplay is blocked, with retry and reading fallback. */
export function AudioFallback({ kind, onRetry, onMute }: { kind: 'blocked' | 'load'; onRetry: () => void; onMute?: () => void }) {
  const switchMute = onMute ?? (() => { stop(); flipMute() })
  return <div role="alert" data-testid="audio-error" className="audio-error">
    <p className="flex items-center justify-center gap-1.5 text-[14px] leading-5 text-bad">
      <Icon n="alert" s={16} />
      <span>{kind === 'blocked' ? 'Toca para escuchar el audio' : 'No se pudo cargar el audio'}</span>
    </p>
    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
      <button type="button" data-testid="audio-retry" onClick={onRetry} className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[14px] font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]">
        <Icon n="retry" s={16} />Reintentar
      </button>
      {kind === 'load' && <button type="button" data-testid="audio-read-fallback" onClick={switchMute} className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-soft px-4 text-[14px] font-semibold text-ink">
        <Icon n="mute" s={16} />Seguir leyendo
      </button>}
    </div>
  </div>
}

/** Big: the play button sits on the axis of the page, with `side` at its left. */
export function Listen({ s, big, side, onMute }: { s: Sound; big?: boolean; side?: ReactNode; onMute?: () => void }) {
  const p = usePlaying(), busy = useAudioBusy(), err = useAudioError(), mute = useMute()
  const on = p === s.a, lento = p === slow(s.a), loading = busy === s.a || busy === slow(s.a)
  const failed = err?.target === s.a ? err : undefined
  if (mute) return null
  return <span className={big ? 'flex flex-col items-center gap-2' : 'inline-flex shrink-0 flex-col items-end gap-1'}>
    <span className={big ? 'grid grid-cols-[4rem_auto_4rem] items-center justify-items-center gap-1' : 'inline-flex shrink-0 items-center gap-1'}>
      {big && <span>{side}</span>}
      <button type="button" data-testid={big ? 'play-main' : undefined} aria-busy={loading || undefined} className={`round ${big ? 'size-16 bg-ink text-white' : 'size-11'}`} aria-label={on ? 'Parar' : 'Escuchar'} onClick={() => on ? stop() : void playFile(s.a)}><Icon n={on ? 'pause' : big ? 'play' : 'sound'} s={big ? 28 : 22} /></button>
      <button type="button" data-testid={big ? 'play-slow' : undefined} className={`press h-11 rounded-full px-3 text-[15px] ${lento ? 'font-semibold text-ink' : 'text-mute'}`} aria-label={lento ? 'Parar' : 'Más lento'} aria-pressed={lento} onClick={() => lento ? stop() : void playFile(s.a, true)}>Lento</button>
    </span>
    {failed && big && <AudioFallback kind={failed.kind} onRetry={() => void playFile(s.a)} onMute={onMute} />}
    {failed && !big && <button type="button" data-testid="audio-retry" onClick={() => void playFile(s.a)} className="text-[13px] font-semibold text-bad underline">Reintentar audio</button>}
  </span>
}

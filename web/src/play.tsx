/** The kinds of exercise. Each one says once if it went well; the round decides what follows. */
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, Thing } from './art'
import { clearAudioError, load, playFile, playList, slow, stop, useAudioBusy, useAudioError, usePlaying, useQueue } from './audio'
import { flipMute, isMute, useMute } from './prefs'
import type { Ex, Opt, Said, Sound } from './round'
import { AudioFallback, Han, Listen, Say } from './say'
import type { Picked } from './sheet'
import { topics } from './store'
import { tonesOf, type Item, type Word } from './types'

export type Done = (ok: boolean, note?: string, picked?: Picked) => void
type Of<K extends Ex['kind']> = Extract<Ex, { kind: K }>

/** One thing per screen: a quiet instruction, what matters in the middle, the answer within reach of the thumb. */
export function Screen({ title, mid, children }: { title: string; mid: ReactNode; children: ReactNode }) {
  return <>
    <h1 tabIndex={-1} className="text-center font-sans! text-[16px] leading-6 font-medium! tracking-normal! text-mute outline-none">{title}</h1>
    <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6">{mid}</div>
    <div>{children}</div>
  </>
}
const Ask = ({ es, hint }: { es?: string; hint?: string }) => es ? <div className="text-center"><p className="font-title text-[29px] leading-9 font-semibold text-balance first-letter:uppercase">{es}</p>{hint && <p className="mt-1 text-[16px] leading-6 text-mute">{hint}</p>}</div> : null
const Eye = ({ on, toggle }: { on: boolean; toggle: () => void }) => { return <button type="button" onClick={toggle} aria-pressed={on} aria-label={on ? 'Ocultar pinyin' : 'Ver pinyin'} className="round size-11 text-mute"><Icon n={on ? 'eye' : 'eyeoff'} s={22} /></button> }
export const Mute = ({ flip = () => { stop(); flipMute() } }: { flip?: () => void }) => { const on = useMute(); return <button type="button" onClick={flip} aria-pressed={on} aria-label={on ? 'Activar sonido' : 'Sin sonido'} className="round size-11"><Icon n={on ? 'mute' : 'sound'} s={25} /></button> }
const fit = (i: Item) => { const n = tonesOf(i).length; return n < 4 ? 'xl' : n < 8 ? 'l' : 'm' }

/** Sound of the exercise with its strokes. Without `eye` it is for the ears alone until it is answered. */
function Prompt({ s, answered, eye, onMute }: { s: Sound; answered: boolean; eye?: boolean; onMute?: () => void }) {
  const [show, setShow] = useState(false)
  return <>
    {s.item && <div className="flex min-h-[116px] items-center justify-center text-center">{(show && eye) || answered ? <Say item={s.item} size={fit(s.item)} /> : <Ears />}</div>}
    <Listen s={s} big side={eye && s.item && <Eye on={show} toggle={() => setShow(!show)} />} onMute={onMute} />
  </>
}
const Ears = () => <span className="inline-flex items-center gap-2 rounded-full bg-soft px-4 py-2 text-[15px] font-medium text-mute"><Icon n="ear" s={18} />Solo de oído</span>

/** A line of a conversation: its words can be touched, and the page follows the voice. */
function Line({ who, i, es }: { who: string; i: Item; es?: boolean }) {
  const p = usePlaying(), mute = useMute(), calm = useReducedMotion(), ref = useRef<HTMLLIElement>(null), on = p === i.a || p === slow(i.a)
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }) }, [on, calm])
  return <li ref={ref} className={`flex scroll-my-6 items-center gap-2 rounded-2xl py-2 pr-1 pl-2.5 text-left transition-colors duration-200 ${on ? 'bg-ink/6' : ''}`}>
    <span className="w-4 shrink-0 text-[15px] text-mute">{who}</span>
    <span className="min-w-0 flex-1"><Say item={i} size="s" tap className="!justify-start" />{es && <span className="block text-[16px] leading-6 text-mute">{i.es}</span>}</span>
    {!mute && <button type="button" aria-label={on ? 'Parar' : 'Escuchar'} className="round size-11" onClick={() => on ? stop() : void playFile(i.a)}><Icon n={on ? 'pause' : 'sound'} s={20} /></button>}
  </li>
}
/** `es` puts the Spanish under every line. */
export const Lines = ({ lines, es }: { lines: Said[]; es?: boolean }) => <ol className="space-y-1">{lines.map(([who, i], n) => <Line key={n} who={who} i={i} es={es} />)}</ol>

/** Plays a whole conversation, normal or slow. */
export function PlayAll({ id, name, lines, big, onMute }: { id: string; name: string; lines: Said[]; big?: boolean; onMute?: () => void }) {
  const q = useQueue(), busy = useAudioBusy(), err = useAudioError(), mute = useMute()
  const on = q === id, lento = q === slow(id), loading = lines.some(l => busy === l[1].a || busy === slow(l[1].a))
  const failed = err?.target === id ? err : undefined
  const run = (slowly: boolean) => void playList(id, lines.map(l => l[1].a), slowly)
  useEffect(() => stop, [])
  if (mute) return null
  return <span className={big ? 'flex flex-col items-center gap-2' : 'inline-flex shrink-0 flex-col items-end gap-1'}>
    <span className={big ? 'grid grid-cols-[4rem_auto_4rem] items-center justify-items-center gap-1' : 'inline-flex shrink-0 items-center gap-1'}>
      {big && <span />}
      <button type="button" data-testid={big ? 'play-main' : undefined} aria-busy={loading || undefined} aria-label={on ? 'Parar' : `Escuchar ${name}`} className={`round bg-ink text-white ${big ? 'size-16' : 'size-12'}`} onClick={() => on ? stop() : run(false)}><Icon n={on ? 'pause' : 'play'} s={big ? 28 : 24} /></button>
      <button type="button" data-testid={big ? 'play-slow' : undefined} aria-label={lento ? 'Parar' : `Escuchar ${name} más lento`} aria-pressed={lento} className={`press h-11 rounded-full px-3 text-[15px] ${lento ? 'font-semibold text-ink' : 'text-mute'}`} onClick={() => lento ? stop() : run(true)}>Lento</button>
    </span>
    {failed && big && <AudioFallback kind={failed.kind} onRetry={() => run(false)} onMute={onMute} />}
    {failed && !big && <button type="button" data-testid="audio-retry" onClick={() => run(false)} className="text-[13px] font-semibold text-bad underline">Reintentar audio</button>}
  </span>
}

const say = (o: Opt) => o.text ?? o.es ?? (o.w ? o.w.map(w => w.p).join(' ') : '')
function OptBody({ o, strokes, tight }: { o: Opt; strokes: boolean; tight: boolean }) {
  if (o.w) return <span className={`flex flex-wrap items-end ${tight ? 'gap-x-2.5' : 'gap-x-3 gap-y-1'}`}>{o.w.map((w, i) => <Han key={i} w={w} size={tight ? 's' : 'm'} before={o.w![i - 1]?.t.at(-1)} strokes={strokes} />)}</span>
  return <span className="min-w-0 block"><span className="block text-[18px] leading-6 break-words">{o.es ? <span className="inline-block first-letter:uppercase">{o.es}</span> : o.text}</span>{o.hint && <span className="block text-[15px] leading-5 text-mute">{o.hint}</span>}</span>
}

export function Choose({ e, done, answered, onMute }: { e: Of<'choose'>; done: Done; answered: boolean; onMute?: () => void }) {
  const [pick, setPick] = useState<number>()
  const grid = e.opts.every(o => o.w?.length === 1)
  // sentences that would push the last answer off a phone go smaller
  const tight = e.opts.reduce((n, o) => n + (o.w?.reduce((a, w) => a + w.t.length, 0) ?? 0), 0) > 20
  const cols = !grid ? '' : e.opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
  const choose = (i: number) => {
    setPick(i)
    const ok = i === e.right
    done(ok, ok ? undefined : e.answer ? undefined : say(e.opts[e.right]!), ok ? undefined : { opt: e.opts[i] })
  }
  return <Screen title={e.title} mid={<>
    {e.gap ? <><Ask es={e.es} hint={e.hint} /><Say item={e.gap.item} size="l" hole={e.gap.hole} fill={answered ? e.opts[e.right]!.w![0] : undefined} /></> : <Ask es={e.es} hint={e.hint} />}
    {e.type === 'ask' && e.talk && (e.ear ? <PlayAll id={e.c} name="la conversación" lines={e.talk} big onMute={onMute} /> : <ol className="w-full space-y-3">{e.talk.map(([who, i], n) => <li key={n} className="flex items-center gap-2"><span className="w-4 shrink-0 text-[15px] text-mute">{who}</span><Say item={i} size="s" className="!justify-start" /></li>)}</ol>)}
    {e.sound && (e.gap ? <Listen s={e.sound} big onMute={onMute} /> : <Prompt s={e.sound} answered={answered} eye={e.type === 'hear' || e.type === 'reply'} onMute={onMute} />)}
    {e.read && <Say item={e.read} size={fit(e.read)} />}
  </>}>
    <div className={`grid gap-2 ${cols}`} data-testid="options">
      {e.opts.map((o, i) => <button key={i} type="button" disabled={answered} onClick={() => choose(i)}
        data-opt={'ABCD'[i]}
        className={`opt ${grid ? '!px-2 text-center [&>span]:justify-center' : `flex items-center gap-3 ${tight ? '!px-4 !py-2' : ''}`} ${!answered ? '' : i === e.right ? 'shadow-[inset_0_0_0_2px_var(--color-good)]!' : i === pick ? 'shadow-[inset_0_0_0_2px_var(--color-bad)]!' : 'opacity-45'}`}>{!grid && <span aria-hidden="true" className="opt-badge">{'ABCD'[i]}</span>}<OptBody o={o} strokes={!e.gap} tight={tight} /></button>)}
    </div>
  </Screen>
}

export function Scene({ e, done, answered, onMute }: { e: Of<'scene'>; done: Done; answered: boolean; onMute?: () => void }) {
  const [pick, setPick] = useState<number>()
  return <Screen title={e.title} mid={e.sound ? <Prompt s={e.sound} answered={answered} eye onMute={onMute} /> : <Say item={e.read!} size={fit(e.read!)} />}>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="options">{e.things.map((t, i) => <button key={t.id} type="button" disabled={answered} aria-label={t.es} onClick={() => {
      setPick(i)
      const ok = i === e.right
      done(ok, undefined, ok ? undefined : { item: t })
    }}
      className={`opt thing relative grid h-[min(17dvh,132px)] place-items-center ${!answered ? '' : i === e.right ? 'shadow-[inset_0_0_0_2px_var(--color-good)]!' : i === pick ? 'shadow-[inset_0_0_0_2px_var(--color-bad)]!' : 'opacity-40'}`}>
      <Thing pic={t.pic} className="size-[min(9dvh,68px)]" />
      {answered && (i === e.right || i === pick) && <span className={`absolute top-2 right-2 grid size-7 place-items-center rounded-full text-white ${i === e.right ? 'bg-good' : 'bg-bad'}`}><Icon n={i === e.right ? 'ok' : 'close'} s={18} /></span>}
    </button>)}</div>
  </Screen>
}

const wordAudio = (h: string) => topics.flatMap(t => t.items).find(i => i.zh === h && i.w.length === 1)?.a
export function Build({ e, done, answered, onMute }: { e: Of<'build'>; done: Done; answered: boolean; onMute?: () => void }) {
  const [line, setLine] = useState<number[]>([]), calm = useReducedMotion()
  const move = { layout: { duration: calm ? 0 : .22, ease: [.23, 1, .32, 1] as const } }
  const add = (i: number) => { setLine([...line, i]); const a = wordAudio(e.tiles[i]!.h); if (a) void playFile(a) }
  const tile = (w: Word, i: number, inLine: boolean) => <motion.button layoutId={`${e.c}-${i}`} transition={move} key={i} type="button" disabled={answered} className="tile"
    onClick={() => inLine ? setLine(line.filter(x => x !== i)) : add(i)}><Han w={w} strokes={inLine} before={inLine ? e.tiles[line[line.indexOf(i) - 1] ?? -1]?.t.at(-1) : undefined} /></motion.button>
  const check = () => {
    const built = line.map(i => e.tiles[i]!)
    const ok = e.accept.includes(built.map(w => w.h).join(''))
    done(ok, undefined, ok ? undefined : { opt: { w: built } })
  }
  return <Screen title={e.title} mid={<>
    {e.from && <Say item={{ w: e.from, a: '', m: [] }} />}
    <Ask es={e.es} hint={e.hint} />
    {e.sound && <Prompt s={e.sound} answered={answered} onMute={onMute} />}
  </>}>
    <div role="group" aria-label="Tu frase" className="flex min-h-[92px] flex-wrap content-end items-end justify-center gap-2 border-b border-ink/20 pb-3">{line.map(i => tile(e.tiles[i]!, i, true))}</div>
    <div role="group" aria-label="Fichas" className="mt-4 flex flex-wrap justify-center gap-2">
      {e.tiles.map((w, i) => line.includes(i) ? <span key={i} aria-hidden="true" className="tile !bg-soft"><span className="invisible"><Han w={w} strokes={false} /></span></span> : tile(w, i, false))}
    </div>
    <button type="button" data-testid="build-check" className="press go mt-5" disabled={answered || !line.length} onClick={check}>Comprobar</button>
  </Screen>
}

/** Fetch the files early and speak as soon as the exercise is on the table. */
export function useOpening(e: Ex) {
  useEffect(() => {
    clearAudioError()
    if (isMute()) return
    const s = e.ear && 'sound' in e ? e.sound : undefined, talk = e.ear && e.type === 'ask' ? e.talk!.map(l => l[1].a) : undefined
    for (const f of [s?.a, e.answer?.a, ...talk ?? []]) if (f) load(f).catch(() => {})
    const id = setTimeout(() => { if (talk) void playList(e.c, talk); else if (s) void playFile(s.a) }, 380)
    return () => { clearTimeout(id); stop() }
  }, [e])
}

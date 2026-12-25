/** The kinds of exercise. Each one says once if it went well; the round decides what follows. */
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, Thing } from './art'
import { load, play, playFile, slow, stop, usePlaying } from './audio'
import { flipMute, flipPinyin, isMute, useMute, usePinyin } from './prefs'
import { canRecord, useRecorder } from './record'
import type { Ex, Opt, Sound } from './round'
import { Han, Listen, Say, Tones } from './say'
import { topics } from './store'
import { tonesOf, type Dialogue, type Item, type Word } from './types'

export type Done = (ok: boolean, note?: string) => void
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
const Eye = () => { const on = usePinyin(); return <button type="button" onClick={flipPinyin} aria-pressed={!on} aria-label={on ? 'Ocultar pinyin' : 'Ver pinyin'} className="round size-11 text-mute"><Icon n={on ? 'eye' : 'eyeoff'} s={22} /></button> }
export const Mute = ({ flip = () => { stop(); flipMute() } }: { flip?: () => void }) => { const on = useMute(); return <button type="button" onClick={flip} aria-pressed={on} aria-label="Sin sonido" className="round size-11"><Icon n={on ? 'mute' : 'sound'} s={25} /></button> }
const fit = (i: Item) => { const n = tonesOf(i).length; return n < 4 ? 'xl' : n < 8 ? 'l' : 'm' }

/** Sound of the exercise with its strokes. Without `eye` it is for the ears alone until it is answered. `bare` keeps the tone secret because it is the question. */
function Prompt({ s, bare, answered, eye }: { s: Sound; bare?: string; answered: boolean; eye?: boolean }) {
  const show = usePinyin()
  return <>
    {(s.item || bare) && <div className="flex min-h-[116px] items-center justify-center text-center">
      {bare && !(s.item && answered) ? <span className="text-[36px] font-semibold">{bare}</span> : s.item && (show && eye || answered || bare) ? <Say item={s.item} size={fit(s.item)} /> : <span className="text-[16px] text-mute">Solo de oído</span>}
    </div>}
    <Listen s={s} big side={eye && s.item && !bare && <Eye />} />
  </>
}

/** The whole width for the text: a tap on a line plays it, and the page follows the voice. */
function Line({ who, i }: { who: string; i: Item }) {
  const p = usePlaying(), mute = useMute(), calm = useReducedMotion(), ref = useRef<HTMLLIElement>(null), on = p === i.a || p === slow(i.a)
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }) }, [on, calm])
  return <li ref={ref} className="scroll-my-6"><button type="button" disabled={mute} onClick={() => on ? stop() : void playFile(i.a)} className={`flex w-full items-center gap-2 rounded-2xl px-2.5 py-2 text-left transition-colors duration-200 ${on ? 'bg-white' : ''}`}>
    <span className="w-4 shrink-0 text-[15px] text-mute">{who}</span><Say item={i} size="s" className="min-w-0 flex-1 !justify-start" />
  </button></li>
}
export const Lines = ({ d, items }: { d: Dialogue; items: Item[] }) => <ol className="space-y-1">{d.lines.map(([who, id], n) => <Line key={n} who={who} i={items.find(x => x.id === id)!} />)}</ol>

/** Plays the whole dialogue, normal or slow. */
export function PlayAll({ d, items }: { d: Dialogue; items: Item[] }) {
  const [mode, setMode] = useState<'' | 'normal' | 'slow'>(''), turn = useRef(0), mute = useMute()
  const run = async (m: 'normal' | 'slow') => {
    const mine = ++turn.current
    setMode(m)
    for (const [, id] of d.lines) {
      if (!await playFile(items.find(x => x.id === id)!.a, m === 'slow') || mine !== turn.current) break
      await new Promise(r => setTimeout(r, 350))
      if (mine !== turn.current) return
    }
    if (mine === turn.current) setMode('')
  }
  const halt = () => { turn.current++; setMode(''); stop() }
  useEffect(() => () => { turn.current++; stop() }, [])
  if (mute) return null
  return <span className="inline-flex shrink-0 items-center gap-1">
    <button type="button" aria-label={mode === 'normal' ? 'Parar' : `Escuchar ${d.title} entero`} className="round size-12 bg-ink text-white" onClick={() => mode === 'normal' ? halt() : void run('normal')}><Icon n={mode === 'normal' ? 'pause' : 'play'} /></button>
    <button type="button" aria-label={mode === 'slow' ? 'Parar' : `Escuchar ${d.title} lento`} className={`press h-11 rounded-full px-3 text-[15px] ${mode === 'slow' ? 'font-semibold text-ink' : 'text-mute'}`} onClick={() => mode === 'slow' ? halt() : void run('slow')}>Lento</button>
  </span>
}

const say = (o: Opt) => o.text ?? o.es ?? (o.w ? o.w.map(w => w.p).join(' ') : '')
function OptBody({ o, strokes, tight }: { o: Opt; strokes: boolean; tight: boolean }) {
  if (o.tones) return <span className="flex flex-col items-center gap-1"><Tones t={o.tones} w={o.tones.length > 3 ? 28 : o.tones.length > 1 ? 36 : 44} />{o.text && <span className="text-[16px]">{o.text}</span>}</span>
  if (o.w) return <span className={`flex flex-wrap items-end ${tight ? 'gap-x-2.5' : 'gap-x-3 gap-y-1'}`}>{o.w.map((w, i) => <Han key={i} w={w} size={tight ? 's' : 'm'} before={o.w![i - 1]?.t.at(-1)} strokes={strokes} />)}</span>
  return <span className="block"><span className="block text-[18px] leading-6">{o.es ? <span className="inline-block first-letter:uppercase">{o.es}</span> : o.text}</span>{o.hint && <span className="block text-[15px] leading-5 text-mute">{o.hint}</span>}</span>
}

export function Choose({ e, done, answered }: { e: Of<'choose'>; done: Done; answered: boolean }) {
  const [pick, setPick] = useState<number>()
  const grid = e.opts.every(o => o.tones || (o.w && o.w.length === 1) || (o.text && o.text.length < 6))
  // sentences that would push the last answer off a phone go smaller
  const tight = e.opts.reduce((n, o) => n + (o.w?.reduce((a, w) => a + w.t.length, 0) ?? 0), 0) > 20
  const cols = !grid ? '' : e.type === 'melody' || e.opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
  const choose = (i: number) => { setPick(i); done(i === e.right, i === e.right ? undefined : e.answer ? undefined : say(e.opts[e.right]!)) }
  return <Screen title={e.title} mid={<>
    {e.gap ? <><Ask es={e.es} hint={e.hint} /><Say item={e.gap.item} size="l" hole={e.gap.hole} fill={answered ? e.opts[e.right]!.w![0] : undefined} /></> : <Ask es={e.es} hint={e.hint} />}
    {e.sound && (e.gap ? <Listen s={e.sound} big /> : <Prompt s={e.sound} bare={e.bare} answered={answered} eye={e.type === 'hear'} />)}
    {e.read && <Say item={e.read} size={fit(e.read)} />}
    {e.bare && !e.sound && <span className="text-[36px] font-semibold">{e.bare}</span>}
  </>}>
    <div className={`grid gap-2 ${cols}`}>
      {e.opts.map((o, i) => <button key={i} type="button" disabled={answered} onClick={() => choose(i)}
        className={`opt ${grid ? '!px-2 text-center [&>span]:justify-center' : tight ? '!px-4 !py-2' : ''} ${!answered ? '' : i === e.right ? 'shadow-[inset_0_0_0_2px_var(--color-good)]!' : i === pick ? 'shadow-[inset_0_0_0_2px_var(--color-bad)]!' : 'opacity-45'}`}><OptBody o={o} strokes={!e.gap} tight={tight} /></button>)}
    </div>
  </Screen>
}

export function Scene({ e, done, answered }: { e: Of<'scene'>; done: Done; answered: boolean }) {
  const [pick, setPick] = useState<number>()
  return <Screen title={e.title} mid={e.sound ? <Prompt s={e.sound} answered={answered} eye /> : <Say item={e.read!} size={fit(e.read!)} />}>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{e.things.map((t, i) => <button key={t.id} type="button" disabled={answered} aria-label={t.es} onClick={() => { setPick(i); done(i === e.right) }}
      className={`opt thing relative grid h-[min(17dvh,132px)] place-items-center ${!answered ? '' : i === e.right ? 'shadow-[inset_0_0_0_2px_var(--color-good)]!' : i === pick ? 'shadow-[inset_0_0_0_2px_var(--color-bad)]!' : 'opacity-40'}`}>
      <Thing pic={t.pic} className="size-[min(9dvh,68px)]" />
      {answered && (i === e.right || i === pick) && <span className={`absolute top-2 right-2 grid size-7 place-items-center rounded-full text-white ${i === e.right ? 'bg-good' : 'bg-bad'}`}><Icon n={i === e.right ? 'ok' : 'close'} s={18} /></span>}
    </button>)}</div>
  </Screen>
}

const wordAudio = (h: string) => topics.flatMap(t => t.items).find(i => i.zh === h && i.w.length === 1)?.a
export function Build({ e, done, answered }: { e: Of<'build'>; done: Done; answered: boolean }) {
  const [line, setLine] = useState<number[]>([]), calm = useReducedMotion()
  const move = { layout: { duration: calm ? 0 : .22, ease: [.23, 1, .32, 1] as const } }
  const add = (i: number) => { setLine([...line, i]); const a = wordAudio(e.tiles[i]!.h); if (a) void playFile(a) }
  const tile = (w: Word, i: number, inLine: boolean) => <motion.button layoutId={`${e.c}-${i}`} transition={move} key={i} type="button" disabled={answered} className="tile"
    onClick={() => inLine ? setLine(line.filter(x => x !== i)) : add(i)}><Han w={w} strokes={inLine} before={inLine ? e.tiles[line[line.indexOf(i) - 1] ?? -1]?.t.at(-1) : undefined} /></motion.button>
  return <Screen title={e.title} mid={<>
    {e.from && <Say item={{ w: e.from, a: '', m: [] }} />}
    <Ask es={e.es} hint={e.hint} />
    {e.sound && <Prompt s={e.sound} answered={answered} />}
  </>}>
    <div role="group" aria-label="Tu frase" className="flex min-h-[92px] flex-wrap content-end items-end justify-center gap-2 border-b border-ink/20 pb-3">{line.map(i => tile(e.tiles[i]!, i, true))}</div>
    <div role="group" aria-label="Fichas" className="mt-4 flex flex-wrap justify-center gap-2">
      {e.tiles.map((w, i) => line.includes(i) ? <span key={i} aria-hidden="true" className="tile !bg-soft"><span className="invisible"><Han w={w} strokes={false} /></span></span> : tile(w, i, false))}
    </div>
    <button type="button" className="press go mt-5" disabled={answered || !line.length} onClick={() => done(e.accept.includes(line.map(i => e.tiles[i]!.h).join('')))}>Comprobar</button>
  </Screen>
}

/** Tap every word that was in the sentence. The tiles stay silent: they would give it away. */
export function Words({ e, done, answered }: { e: Of<'words'>; done: Done; answered: boolean }) {
  const [on, setOn] = useState<number[]>([]), many = e.right.filter(Boolean).length
  const look = (i: number) => !answered ? on.includes(i) ? 'bg-ink! text-white' : '' : e.right[i] ? on.includes(i) ? 'shadow-[inset_0_0_0_2px_var(--color-good)]!' : 'missed' : on.includes(i) ? 'shadow-[inset_0_0_0_2px_var(--color-bad)]!' : 'opacity-45'
  return <Screen title={e.title} mid={<><Prompt s={e.sound} answered={answered} /><p className="text-[16px] leading-6 text-mute">Hay {many}</p></>}>
    <div role="group" aria-label="Palabras" className="flex flex-wrap justify-center gap-2">{e.tiles.map((w, i) => <button key={i} type="button" disabled={answered} aria-pressed={on.includes(i)} className={`tile ${look(i)}`}
      onClick={() => setOn(on.includes(i) ? on.filter(x => x !== i) : [...on, i])}><Han w={w} strokes={false} /></button>)}</div>
    <button type="button" className="press go mt-5" disabled={answered || !on.length} onClick={() => done(e.right.every((x, i) => x === on.includes(i)))}>Comprobar</button>
  </Screen>
}

export function Speak({ e, done }: { e: Of<'speak'>; done: Done }) {
  const r = useRecorder(), p = usePlaying(), item = e.sound.item!, able = canRecord() && r.state !== 'denied'
  return <Screen title={e.title} mid={<>
    <div className="text-center"><Say item={item} size={fit(item)} /><p className="mt-2 text-[18px] text-mute">{item.es}</p></div>
    <Listen s={item} big />
  </>}>
    <div className="flex min-h-20 items-center gap-4 border-t border-line py-3">
      {able ? <>
        <button type="button" disabled={r.state === 'wait'} onClick={r.state === 'rec' ? r.stop : r.start} aria-label={r.state === 'rec' ? 'Terminar' : 'Grabar'} className="round size-14 bg-white text-ink-red shadow-[inset_0_0_0_1px_var(--color-line)]"><Icon n={r.state === 'rec' ? 'stop' : 'mic'} s={26} /></button>
        <span className="flex h-10 min-w-0 flex-1 items-center gap-[3px]">{r.state === 'rec' ? <span className="rec text-[17px] font-semibold">Grabando. Toca para terminar</span> : r.take ? r.take.bars.map((b, i) => <i key={i} className="w-1 rounded-full bg-ink" style={{ height: 4 + b * 34 }} />) : <span className="text-[17px] text-mute">Grábate y compara de oído</span>}</span>
        {r.take && r.state === 'idle' && <button type="button" aria-label={p === 'mine' ? 'Parar' : 'Oír tu voz'} onClick={() => p === 'mine' ? stop() : void play('mine', Promise.resolve(r.take!.url))} className="round size-12"><Icon n={p === 'mine' ? 'pause' : 'play'} /></button>}
      </> : <span className="text-[16px] leading-6">{r.state === 'denied' ? 'No hay permiso para el micrófono. ' : 'Aquí no se puede grabar. '}Dilo en voz alta y compáralo con el modelo.</span>}
    </div>
    <button type="button" className="press go mt-2" onClick={() => done(true)}>Suena bien, seguir</button>
    <button type="button" className="press mt-2 h-12 w-full rounded-full text-[17px] font-semibold text-mute" onClick={() => done(false)}>Repetirlo otro día pronto</button>
  </Screen>
}

/** Fetch the files early and speak as soon as the exercise is on the table. */
export function useOpening(e: Ex) {
  useEffect(() => {
    if (isMute()) return
    const s = 'sound' in e ? e.sound : undefined
    for (const f of [s?.a, e.answer?.a]) if (f) load(f).catch(() => {})
    const id = setTimeout(() => { if (s && e.kind !== 'speak') void playFile(s.a) }, 380)
    return () => { clearTimeout(id); stop() }
  }, [e])
}

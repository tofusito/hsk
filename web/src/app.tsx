import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './art'
import { playFile, stop } from './audio'
import { Book } from './book'
import { Build, Choose, Mute, Scene, useOpening } from './play'
import { flipMute, isMute } from './prefs'
import { Progress } from './progress'
import { adapt, concepts, make, retry, round, type Ex } from './round'
import { Sheet } from './sheet'
import { dayKey } from './srs'
import { answer, cards, level, sync, topics, useProgressData } from './store'
import { Meaning } from './tap'
import { renew } from './update'

type Step = { e: Ex; again?: boolean }

function Stage({ s, onDone, onNext }: { s: Step; onDone: () => void; onNext: (ok: boolean) => void }) {
  const [res, setRes] = useState<{ ok: boolean; note?: string }>(), calm = useReducedMotion(), panel = useRef<HTMLDivElement>(null)
  const { e } = s
  useOpening(e)
  if (import.meta.env.VITE_TEST) Object.assign(window, { ex: e })
  useEffect(() => { panel.current?.querySelector('h1')?.focus({ preventScroll: true }) }, [])
  const done = useCallback((ok: boolean, note?: string) => {
    if (!s.again) answer(e.c, e.type, ok)
    onDone()
    setRes({ ok, note })
    // Hear the right answer when the question was silent, and again after a miss.
    if (e.answer && (!ok || !e.ear || e.type === 'reply')) void playFile(e.answer.a)
  }, [e, s, onDone, onNext])
  const answered = !!res
  return <motion.section ref={panel} className="panel" initial={{ transform: calm ? 'translateY(0px)' : 'translateY(10px)', opacity: 0 }} animate={{ transform: 'translateY(0px)', opacity: 1 }} exit={{ opacity: 0, transition: { duration: .1 } }} transition={{ duration: .26, ease: [.23, 1, .32, 1] }}>
    <div className="panel-in"><div className="page">
      {s.again && <p className="text-center text-[15px] font-semibold text-ink-red">Otra vez</p>}
      {e.kind === 'choose' ? <Choose e={e} done={done} answered={answered} /> : e.kind === 'scene' ? <Scene e={e} done={done} answered={answered} /> : <Build e={e} done={done} answered={answered} />}
    </div></div>
    {res && <Sheet ok={res.ok} pic={e.kind === 'scene'} item={e.answer} talk={e.talk} note={res.note} why={e.why} next={() => onNext(res.ok)} />}
  </motion.section>
}

const rnd = Math.random
/** Test builds only: #101:kafei/scene,101:nihao/hear deals exactly those exercises. */
const forced = (): Step[] | undefined => {
  if (!import.meta.env.VITE_TEST || !location.hash) return
  return decodeURIComponent(location.hash.slice(1)).split(',').map(x => {
    const [id, kind] = x.split('/') as [string, string], t = topics.find(y => id.startsWith(y.id + ':'))!
    return { e: make(t, concepts(t).find(c => c.c === id)!, kind, rnd, { mute: isMute(), all: topics }) }
  })
}
const scope = (topic?: string) => topic ? topics.filter(t => t.id === topic) : topics
const isForced = () => Boolean(import.meta.env.VITE_TEST && location.hash)

export function App() {
  const turns = useRef(new Map<string, number>())
  const recent = useRef<string[]>([])
  const batch = useCallback((topic?: string): Step[] => {
    const f = forced()
    if (f) return f
    const nextBatch = round(scope(topic), cards, Date.now(), rnd, { mute: isMute(), level, all: topics, recent: new Set(recent.current), turns: turns.current })
    for (const e of nextBatch) {
      turns.current.set(e.topic, (turns.current.get(e.topic) ?? 0) + 1)
      recent.current.push(e.c)
    }
    if (recent.current.length > 24) recent.current.splice(0, recent.current.length - 24)
    return nextBatch.map(e => ({ e }))
  }, [])

  const [only, setOnly] = useState<string>()
  const [steps, setSteps] = useState<Step[]>(() => batch())
  const [at, setAt] = useState(0)
  const [run, setRun] = useState(0)
  const [view, setView] = useState<'play' | 'book' | 'progress'>('play')
  const { answers } = useProgressData()

  const today = useMemo(() => {
    const dk = dayKey(Date.now())
    return answers.filter(a => dayKey(a.at) === dk).length
  }, [answers])

  const start = (topic?: string) => {
    if (!topic && renew()) return
    turns.current = new Map()
    recent.current = []
    setOnly(topic)
    setSteps(batch(topic))
    setAt(0)
    setRun(n => n + 1)
    setView('play')
  }
  const backToPlay = () => { if (!only && renew()) return; setView('play') }

  const s = steps[at], answered = useRef(false)
  const settle = useCallback(() => { answered.current = true }, [])
  useEffect(() => { answered.current = false }, [at, run])

  /** What is already answered stays; the rest of the queue moves to the other mode. */
  const flip = () => {
    stop(); flipMute()
    const mute = isMute(), from = mute && !answered.current ? at : at + 1
    const rest = steps.slice(from).map(x => ({ ...x, e: adapt(topics, x.e, rnd, mute) }))
    if (from === at && rest[0]?.e !== s?.e) setRun(n => n + 1)
    setSteps([...steps.slice(0, from), ...rest])
  }

  const next = (ok: boolean) => {
    if (!s) return
    const nextAt = at + 1
    let queue = steps
    if (!ok && !s.again) {
      const rep: Step = { e: retry(topics, s.e, rnd, isMute()), again: true }
      const pos = Math.min(at + 4, queue.length)
      queue = [...queue.slice(0, pos), rep, ...queue.slice(pos)]
    }
    if (!isForced() && nextAt + 3 >= queue.length) {
      queue = [...queue, ...batch(only)]
    }
    if (nextAt % 10 === 0) void sync()
    setSteps(queue)
    setAt(nextAt)
  }

  if (view === 'book') return <><Book close={backToPlay} practise={start} /><Meaning /></>
  if (view === 'progress') return <><Progress close={backToPlay} practise={start} /><Meaning /></>

  const topicLabel = only ? `Tema ${Number(only.slice(1))}` : undefined
  return <main className="flex h-dvh flex-col overflow-hidden">
    <div className="topbar">
      {only && <button type="button" aria-label="Volver a todos los temas" className="round size-11" onClick={() => start()}><Icon n="close" s={26} /></button>}
      <button type="button" onClick={() => { stop(); setView('progress') }} className="press flex min-w-0 flex-1 items-center gap-2 rounded-full py-1.5 text-left">
        <span className="truncate text-[15px] font-semibold text-ink tabular-nums">
          {topicLabel ? `${topicLabel} · Hoy ${today}` : `Hoy ${today}`}
        </span>
      </button>
      <button type="button" aria-label="Progreso" className="round size-11" onClick={() => { stop(); setView('progress') }}><Icon n="stats" s={24} /></button>
      <Mute flip={flip} />
      <button type="button" aria-label="Temario" className="round size-11" onClick={() => { stop(); setView('book') }}><Icon n="book" s={27} /></button>
    </div>
    <AnimatePresence mode="wait" initial={false}>
      {s && <Stage key={`${run}-${at}`} s={s} onDone={settle} onNext={next} />}
    </AnimatePresence>
    <Meaning />
  </main>
}

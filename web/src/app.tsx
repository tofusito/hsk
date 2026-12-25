import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './art'
import { playFile, stop } from './audio'
import { Book } from './book'
import { Build, Choose, Mute, Scene, useOpening } from './play'
import { flipMute, getFocus, isMute, setFocus, useFocus, useMute } from './prefs'
import { Progress } from './progress'
import { adapt, concepts, make, retry, round, type Ex, type Focus } from './round'
import { Sheet, type Picked } from './sheet'
import { dayKey } from './srs'
import { answer, cards, level, sync, topics, useProgressData } from './store'
import { Meaning } from './tap'
import { renew } from './update'

type Step = { id: number; e: Ex; again?: boolean }
type StepResult = { stepId: number; ok: boolean; note?: string; picked?: Picked }

const FOCUS_ITEMS: readonly { id: Focus; label: string; muteLabel?: string }[] = [
  { id: 'mixed', label: 'Mixto' },
  { id: 'listen', label: 'Oído', muteLabel: 'Lectura' },
  { id: 'gram', label: 'Gramática' },
  { id: 'form', label: 'Frases' },
]

function FocusBar({ value, onChange }: { value: Focus; onChange: (f: Focus) => void }) {
  const mute = useMute()
  return <div role="tablist" aria-label="Enfoque del repaso" data-testid="focus-bar" className="focus-bar">
    {FOCUS_ITEMS.map(f => {
      const active = value === f.id
      const text = mute && f.muteLabel ? f.muteLabel : f.label
      return <button key={f.id} type="button" role="tab" aria-selected={active} data-focus={f.id}
        onClick={() => onChange(f.id)}
        className={`press focus-pill ${active ? 'focus-pill-on' : ''}`}>{text}</button>
    })}
  </div>
}

function Stage({ s, res, onDone, onNext, onMute }: { s: Step; res?: StepResult; onDone: (ok: boolean, note?: string, picked?: Picked) => void; onNext: (ok: boolean) => void; onMute: () => void }) {
  const calm = useReducedMotion(), panel = useRef<HTMLDivElement>(null)
  const { e } = s
  const answered = res?.stepId === s.id
  useOpening(e)
  if (import.meta.env.VITE_TEST) Object.assign(window, { ex: e })
  useEffect(() => { if (!answered) panel.current?.querySelector('h1')?.focus({ preventScroll: true }) }, [answered])
  const done = useCallback((ok: boolean, note?: string, picked?: Picked) => {
    onDone(ok, note, picked)
    // Hear the right answer when the question was silent, and again after a miss.
    if (e.answer && (!ok || !e.ear || e.type === 'reply')) void playFile(e.answer.a)
  }, [e, onDone])
  return <motion.section ref={panel} className="panel" data-testid="stage" data-type={e.type} data-ear={e.ear ? 'true' : 'false'}
    initial={{ transform: calm ? 'translateY(0px)' : 'translateY(8px)', opacity: 0 }}
    animate={{ transform: 'translateY(0px)', opacity: 1 }}
    exit={{ opacity: 0, transition: { duration: .1 } }}
    transition={{ duration: .24, ease: [.23, 1, .32, 1] }}>
    <div className="panel-in"><div className="page">
      {s.again && <p className="text-center text-[15px] font-semibold text-ink-red">Otra vez</p>}
      {e.kind === 'choose' ? <Choose e={e} done={done} answered={answered} onMute={onMute} /> : e.kind === 'scene' ? <Scene e={e} done={done} answered={answered} onMute={onMute} /> : <Build e={e} done={done} answered={answered} onMute={onMute} />}
    </div></div>
    {answered && res && <Sheet ok={res.ok} pic={e.kind === 'scene'} item={e.answer} talk={e.talk} note={res.note} why={e.why} picked={res.picked} next={() => onNext(res.ok)} />}
  </motion.section>
}

const rnd = Math.random
/** Test builds only: #101:kafei/scene,101:nihao/hear deals exactly those exercises. */
const forced = (nextId: () => number): Step[] | undefined => {
  if (!import.meta.env.VITE_TEST || !location.hash) return
  return decodeURIComponent(location.hash.slice(1)).split(',').map(x => {
    const [id, kind] = x.split('/') as [string, string], t = topics.find(y => id.startsWith(y.id + ':'))!
    return { id: nextId(), e: make(t, concepts(t).find(c => c.c === id)!, kind, rnd, { mute: isMute(), all: topics }) }
  })
}
const scope = (topic?: string) => topic ? topics.filter(t => t.id === topic) : topics
const isForced = () => Boolean(import.meta.env.VITE_TEST && location.hash)

const MAX_PAST = 2
const TRIM_AT = 8

export function App() {
  const stepSeq = useRef(0)
  const nextId = useCallback(() => ++stepSeq.current, [])
  const turns = useRef(new Map<string, number>())
  const recent = useRef<string[]>([])
  const seenCount = useRef(0)
  const answeredStep = useRef<number | undefined>(undefined)

  const focus = useFocus()

  const batch = useCallback((topic?: string, mode: Focus = getFocus()): Step[] => {
    const f = forced(nextId)
    if (f) return f
    const nextBatch = round(scope(topic), cards, Date.now(), rnd, { mute: isMute(), level, all: topics, recent: new Set(recent.current), turns: turns.current, focus: mode })
    for (const e of nextBatch) {
      turns.current.set(e.topic, (turns.current.get(e.topic) ?? 0) + 1)
      recent.current.push(e.c)
    }
    if (recent.current.length > 24) recent.current.splice(0, recent.current.length - 24)
    return nextBatch.map(e => ({ id: nextId(), e }))
  }, [nextId])

  const [only, setOnly] = useState<string>()
  const [steps, setSteps] = useState<Step[]>(() => batch(undefined, getFocus()))
  const [at, setAt] = useState(0)
  const [res, setRes] = useState<StepResult>()
  const [view, setView] = useState<'play' | 'book' | 'progress'>('play')
  const { answers } = useProgressData()

  const today = useMemo(() => {
    const dk = dayKey(Date.now())
    return answers.filter(a => dayKey(a.at) === dk).length
  }, [answers])

  const start = (topic?: string, mode: Focus = focus) => {
    if (!topic && renew()) return
    stop()
    turns.current = new Map()
    recent.current = []
    answeredStep.current = undefined
    setRes(undefined)
    setOnly(topic)
    setSteps(batch(topic, mode))
    setAt(0)
    setView('play')
  }

  const pickFocus = (mode: Focus) => {
    if (mode === focus) return
    setFocus(mode)
    start(only, mode)
  }

  const backToPlay = () => { if (!only && renew()) return; setView('play') }

  const s = steps[at]

  const onDone = useCallback((ok: boolean, note?: string, picked?: Picked) => {
    if (!s || answeredStep.current === s.id) return
    answeredStep.current = s.id
    const recKind = !s.e.ear && s.e.type === 'ask' ? 'read' : s.e.type
    if (!s.again) answer(s.e.c, recKind, ok)
    setRes({ stepId: s.id, ok, note, picked })
  }, [s])

  /** What is already answered stays; the rest of the queue moves to the other mode. */
  const flip = useCallback(() => {
    stop(); flipMute()
    const mute = isMute()
    setSteps(prev => {
      const cur = prev[at]
      const notAnswered = cur && answeredStep.current !== cur.id
      const from = mute && notAnswered ? at : at + 1
      const rest = prev.slice(from).map(x => ({ ...x, e: adapt(topics, x.e, rnd, mute) }))
      return [...prev.slice(0, from), ...rest]
    })
  }, [at])

  const next = (ok: boolean) => {
    if (!s) return
    seenCount.current++
    let nextAt = at + 1
    let queue = steps
    if (!ok && !s.again) {
      const rep: Step = { id: nextId(), e: retry(topics, adapt(topics, s.e, rnd, isMute()), rnd, isMute()), again: true }
      const pos = Math.min(at + 4, queue.length)
      queue = [...queue.slice(0, pos), rep, ...queue.slice(pos)]
    }
    if (!isForced() && nextAt + 3 >= queue.length) {
      queue = [...queue, ...batch(only, focus)]
    }
    // Trim old completed steps so infinite sessions stay bounded while preserving retries ahead.
    if (nextAt >= TRIM_AT) {
      const drop = nextAt - MAX_PAST
      queue = queue.slice(drop)
      nextAt -= drop
    }
    if (seenCount.current % 10 === 0) void sync()
    answeredStep.current = undefined
    setRes(undefined)
    setSteps(queue)
    setAt(nextAt)
  }

  if (view === 'book') return <><Book close={backToPlay} practise={t => start(t)} /><Meaning /></>
  if (view === 'progress') return <><Progress close={backToPlay} practise={t => start(t)} /><Meaning /></>

  const topicLabel = only ? `Tema ${Number(only.slice(1))}` : undefined
  return <main className="flex h-dvh flex-col overflow-hidden">
    <div className="topbar">
      {only && <button type="button" aria-label="Volver a todos los temas" data-testid="exit-topic" className="round size-11" onClick={() => start()}><Icon n="close" s={26} /></button>}
      <button type="button" onClick={() => { stop(); setView('progress') }} data-testid="today-btn" className="press flex min-w-0 flex-1 items-center gap-2 rounded-full py-1.5 text-left">
        <span className="truncate text-[15px] font-semibold text-ink tabular-nums">
          {topicLabel ? `${topicLabel} · Hoy ${today}` : `Hoy ${today}`}
        </span>
      </button>
      <button type="button" aria-label="Progreso" data-testid="progress-btn" className="round size-11" onClick={() => { stop(); setView('progress') }}><Icon n="stats" s={24} /></button>
      <Mute flip={flip} />
      <button type="button" aria-label="Temario" data-testid="book-btn" className="round size-11" onClick={() => { stop(); setView('book') }}><Icon n="book" s={27} /></button>
    </div>
    {!isForced() && <div className="focus-wrap"><FocusBar value={focus} onChange={pickFocus} /></div>}
    <AnimatePresence mode="wait" initial={false}>
      {s && <Stage key={s.id} s={s} res={res?.stepId === s.id ? res : undefined} onDone={onDone} onNext={next} onMute={flip} />}
    </AnimatePresence>
    <Meaning />
  </main>
}

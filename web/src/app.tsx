import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './art'
import { playFile, stop } from './audio'
import { Book, Login } from './book'
import { Build, Choose, Mute, Scene, Speak, useOpening, Words } from './play'
import { flipMute, isMute, useMute } from './prefs'
import { adapt, concepts, make, retry, round, type Ex } from './round'
import { Sheet } from './sheet'
import { answer, cards, level, sync, topics, useStatus } from './store'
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
    if (e.kind === 'speak') return onNext(ok)
    onDone()
    setRes({ ok, note })
    // Hear the right answer when the question was silent, and again after a miss.
    if (e.answer && (!ok || !('sound' in e && e.sound))) void playFile(e.answer.a)
  }, [e, s, onDone, onNext])
  const answered = !!res
  return <motion.section ref={panel} className="panel" initial={{ transform: calm ? 'translateY(0px)' : 'translateY(10px)', opacity: 0 }} animate={{ transform: 'translateY(0px)', opacity: 1 }} exit={{ opacity: 0, transition: { duration: .1 } }} transition={{ duration: .26, ease: [.23, 1, .32, 1] }}>
    <div className="panel-in"><div className="page">
      {s.again && <p className="text-center text-[15px] font-semibold text-ink-red">Otra vez</p>}
      {e.kind === 'choose' ? <Choose e={e} done={done} answered={answered} /> : e.kind === 'scene' ? <Scene e={e} done={done} answered={answered} /> : e.kind === 'build' ? <Build e={e} done={done} answered={answered} /> : e.kind === 'words' ? <Words e={e} done={done} answered={answered} /> : <Speak e={e} done={done} />}
    </div></div>
    {res && <Sheet ok={res.ok} pic={e.kind === 'scene'} item={e.answer} note={res.note} why={e.why} next={() => onNext(res.ok)} />}
  </motion.section>
}

function End({ list, again, book }: { list: { e: Ex; ok: boolean }[]; again: () => void; book: () => void }) {
  const good = list.filter(x => x.ok).length, bad = list.filter(x => !x.ok), st = useStatus(), mute = useMute()
  return <motion.section className="panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .35, ease: [.23, 1, .32, 1] }}>
    <div className="panel-in"><div className="page">
      <div className="flex flex-1 flex-col justify-center py-6 text-center">
        <h1 className="text-[34px] leading-[42px]">{bad.length ? `${good} de ${list.length} a la primera` : 'Ronda limpia'}</h1>
        <p className="mt-2 text-[17px] leading-6 text-mute">{bad.length ? 'Lo que ha fallado vuelve en unos minutos.' : 'Todo a la primera. Tardará unos días en volver.'}</p>
        {bad.length > 0 && <ul className="mt-8 border-t border-line text-left">{bad.filter(x => x.e.answer).slice(0, 4).map(({ e }) => <li key={e.c} className="border-b border-line"><button type="button" disabled={mute} onClick={() => void playFile(e.answer!.a)} className="press flex min-h-14 w-full items-center gap-3 text-left"><span className="min-w-0 flex-1"><b className="font-semibold">{e.answer!.py}</b> <span className="text-mute">{e.answer!.es}</span></span>{!mute && <Icon n="sound" s={20} />}</button></li>)}</ul>}
      </div>
      <div>{st.sync === 'login' && <p className="mb-4 text-center text-[15px] leading-6 text-mute"><Login /></p>}<button type="button" autoFocus className="press go" onClick={again}>Otra ronda</button>
        <button type="button" className="press mt-2 h-12 w-full rounded-full text-[17px] text-mute" onClick={book}>Abrir el temario</button></div>
    </div></div>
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
const deal = (topic?: string): Step[] => forced() ?? round(scope(topic), cards, Date.now(), rnd, { mute: isMute(), level, all: topics }).map(e => ({ e }))

export function App() {
  const [only, setOnly] = useState<string>(), [steps, setSteps] = useState(() => deal()), [at, setAt] = useState(0), [run, setRun] = useState(0)
  const [log, setLog] = useState<{ e: Ex; ok: boolean }[]>([]), [book, setBook] = useState(false)
  const start = (topic?: string) => { if (!topic && renew()) return; setOnly(topic); setSteps(deal(topic)); setAt(0); setLog([]); setRun(n => n + 1); setBook(false) }
  const s = steps[at], answered = useRef(false)
  const settle = useCallback(() => { answered.current = true }, [])
  useEffect(() => { answered.current = false }, [at, run])
  /** What is already answered stays; the rest of the round moves to the other mode. */
  const flip = () => {
    stop(); flipMute()
    const mute = isMute(), from = mute && !answered.current ? at : at + 1
    const used = new Set(steps.map(x => x.e.c)), spare = round(scope(only), cards, Date.now(), rnd, { size: 30, mute, level, all: topics }).filter(e => !used.has(e.c))
    const rest = steps.slice(from).flatMap((x): Step[] => {
      const e = adapt(topics, x.e, rnd, mute)
      if (e) return [{ ...x, e }]
      const other = x.again ? undefined : spare.pop()
      return other ? [{ e: other }] : []
    })
    if (from === at && rest[0]?.e !== s?.e) setRun(n => n + 1)
    setSteps([...steps.slice(0, from), ...rest])
  }
  const next = (ok: boolean) => {
    if (!s) return
    if (!s.again) setLog(l => [...l, { e: s.e, ok }])
    if (!ok && !s.again) setSteps(l => [...l, { e: retry(topics, s.e, rnd, isMute()), again: true }])
    if (at + 1 >= steps.length && (ok || s.again)) void sync()
    setAt(at + 1)
  }
  if (book) return <Book close={() => setBook(false)} practise={start} />
  return <main className="flex h-dvh flex-col overflow-hidden">
    <div className="topbar">
      {only && <button type="button" aria-label="Volver al surtido" className="round size-11" onClick={() => start()}><Icon n="close" s={26} /></button>}
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/12" role="progressbar" aria-label="Ronda" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={at}><b className="fill block h-full rounded-full bg-ink" style={{ transform: `scaleX(${at / steps.length})` }} /></div>
      <Mute flip={flip} />
      <button type="button" aria-label="Temario" className="round size-11" onClick={() => setBook(true)}><Icon n="book" s={27} /></button>
    </div>
    <AnimatePresence mode="wait" initial={false}>
      {s ? <Stage key={`${run}-${at}`} s={s} onDone={settle} onNext={next} /> : <End key="end" list={log} again={() => start(only)} book={() => setBook(true)} />}
    </AnimatePresence>
  </main>
}

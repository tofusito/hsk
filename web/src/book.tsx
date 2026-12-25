/** Temario: everything there is, to read and listen to at any pace. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon, Thing } from './art'
import { playFile, stop, usePlaying } from './audio'
import { Lines, Mute, PlayAll } from './play'
import { concepts, type Said } from './round'
import { useMute } from './prefs'
import { Listen, Say, Tones } from './say'
import { shifts } from './sheet'
import { KNOWN } from './srs'
import { cards, topics, useStatus } from './store'
import { TapHint } from './tap'
import { tonesOf, words, type Block, type Dialogue, type Item, type Note, type Topic } from './types'

/** Topic 102 is the second topic of HSK 1. */
const number = (t: Topic) => Number(t.id.slice(1))
type View = { v: 'home' } | { v: 'topic'; id: string } | { v: 'tones' } | { v: 'listen' }
const Tag = ({ of }: { of?: string }) => of ? <span className="rounded-full bg-soft px-2 py-0.5 font-sans text-[13px] leading-5 font-semibold text-mute">{of}</span> : null

const Bar = ({ title, back, close }: { title: string; back?: () => void; close: () => void }) => <header className="sticky top-0 z-10 bg-panel">
  <div className="mx-auto flex max-w-[1080px] items-center gap-2 px-3 pt-[max(.5rem,env(safe-area-inset-top))] pb-2">
    {back ? <button type="button" aria-label="Volver" className="round size-11" onClick={back}><Icon n="back" s={26} /></button> : <span className="w-2" />}
    <h1 className="min-w-0 flex-1 truncate text-[22px]">{title}</h1>
    <Mute />
    <button type="button" aria-label="Volver al repaso" className="round size-11" onClick={close}><Icon n="close" s={26} /></button>
  </div>
</header>

export function Book({ close, practise }: { close: () => void; practise: (topic?: string) => void }) {
  const [view, set] = useState<View>({ v: 'home' }), top = useRef<HTMLDivElement>(null)
  const go = (v: View) => { stop(); set(v); top.current?.scrollTo(0, 0) }
  const home = () => go({ v: 'home' })
  useEffect(() => stop, [])
  const t = view.v === 'topic' ? topics.find(x => x.id === view.id) : undefined
  return <div ref={top} className="h-dvh overflow-y-auto bg-panel">
    <Bar title={t ? `${number(t)}. ${t.title.es}` : view.v === 'tones' ? 'Los tonos' : view.v === 'listen' ? 'Solo escuchar' : 'Temario'} back={view.v === 'home' ? undefined : home} close={close} />
    <main className="mx-auto max-w-[1080px] px-5 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))]">
      {t ? <TopicView t={t} practise={() => practise(t.id)} /> : view.v === 'tones' ? <div className="space-y-10">{topics.flatMap(x => x.notes.filter(n => n.tab === 'tonos').map(n => <NoteView key={x.id + n.id} n={n} t={x} />))}</div> : view.v === 'listen' ? <Radio /> : <Home go={go} />}
    </main>
  </div>
}

function Home({ go }: { go: (v: View) => void }) {
  const st = useStatus(), mute = useMute()
  return <>
    <div className="grid gap-2.5 sm:grid-cols-2">
      <button type="button" className="opt flex items-center gap-4" onClick={() => go({ v: 'tones' })}><Tones t={[1, 2, 3, 4]} w={22} /><span className="flex-1 text-[18px] font-semibold">Los tonos</span><Icon n="go" s={20} /></button>
      <button type="button" disabled={mute} className="opt flex items-center gap-4 disabled:opacity-45" onClick={() => go({ v: 'listen' })}><Icon n="ear" /><span className="flex-1 text-[18px] font-semibold">Solo escuchar</span><Icon n="go" s={20} /></button>
    </div>
    {[...new Set(topics.map(t => t.id[0]!))].map(level => <section key={level} className="mt-7"><h2 className="mb-3 text-[23px]">HSK {level}</h2><ul className="grid gap-2.5 sm:grid-cols-2">{topics.filter(t => t.id[0] === level).map(t => {
      const c = concepts(t), ok = c.filter(x => (cards.get(x.c)?.box ?? 0) >= KNOWN).length
      return <li key={t.id}><button type="button" className="opt flex items-center gap-4" onClick={() => go({ v: 'topic', id: t.id })}>
        <span className="w-7 shrink-0 font-title text-[26px] font-semibold">{number(t)}</span>
        <span className="min-w-0 flex-1"><span className="block text-[19px] leading-6 font-semibold">{words(t.title.w).map(w => w.p).join(' ')}</span><span className="block text-[16px] leading-6 text-mute">{t.title.es}</span>
          <span className="mt-1.5 flex items-center gap-3"><span className="h-1 flex-1 overflow-hidden rounded-full bg-soft"><b className="fill block h-full rounded-full bg-good" style={{ transform: `scaleX(${ok / c.length})` }} /></span><span className="text-[14px] tabular-nums text-mute">{ok} de {c.length}</span></span></span>
        <Icon n="go" s={20} /></button></li>
    })}</ul></section>)}
    <div className="mt-8 space-y-1 text-[15px] leading-6 text-mute">
      <p>{st.sync === 'login' ? <Login /> : st.sync === 'ok' && !st.pending ? 'Progreso guardado y compartido.' : st.sync === 'error' ? 'El servidor no acepta el progreso. Está a salvo en este aparato.' : `Sin conexión con el servidor. ${st.pending === 1 ? 'Queda 1 respuesta' : `Quedan ${st.pending} respuestas`} por enviar.`}</p>
      <p>{st.total && st.audio >= st.total ? 'Todos los audios están en este aparato.' : `Audios en este aparato: ${st.audio} de ${st.total}.`}</p>
      <details className="pt-2"><summary className="cursor-pointer font-semibold">Voces y créditos</summary>
        <p className="mt-2 max-w-[62ch]">Sílabas y palabras sueltas: grabaciones humanas de <a className="underline" href="https://github.com/hugolpz/audio-cmn/">Audio-CMN</a> (<a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>, 2015), de Chen Wang, Yue Tan, Nicolas Vion y Hugo Pierre Lopez. Recortadas, igualadas de volumen. Frases y diálogos: voz sintética Kokoro.</p>
        <p className="mt-2 max-w-[62ch]">Dibujos: <a className="underline" href="https://phosphoricons.com">Phosphor Icons</a> (MIT) y otros propios. Contenido propio: CC BY-SA 4.0.</p>
      </details>
    </div>
  </>
}

/** The saved copy opens without asking, so an expired session is only noticed when sending. */
export const Login = () => <>Tu sesión ha caducado. Lo que respondas está a salvo en este aparato. <a className="font-semibold text-ink underline" href="/api/login">Entrar otra vez</a></>

const inline = (l: string[]) => new Intl.ListFormat('es').format(l)
const TABS = [['w', 'Palabras'], ['g', 'Gramática'], ['x', 'Textos'], ['s', 'Sonidos']] as const
function TopicView({ t, practise }: { t: Topic; practise: () => void }) {
  const [tab, set] = useState<string>('w')
  const by = (f: (n: Note) => boolean) => t.notes.filter(f).map(n => <NoteView key={n.id} n={n} t={t} />)
  return <>
    <button type="button" className="press go sm:max-w-[320px]" onClick={practise}>Practicar este tema</button>
    <div role="tablist" className="mt-5 grid grid-cols-4 rounded-full bg-soft p-1 sm:max-w-[520px]">{TABS.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => { stop(); set(k) }} className={`press h-10 rounded-full text-[15px] font-semibold ${tab === k ? 'bg-white' : 'text-mute'}`}>{n}</button>)}</div>
    <div role="tabpanel" className="mt-6">
      {tab === 'w' && <div className="space-y-9">{Object.entries(t.groups).filter(([g]) => g !== 'frase' && g !== 'extra').map(([g, [name]]) => <section key={g}><h2 className="text-[23px]">{name}</h2><ul className="mt-1 grid gap-x-12 md:grid-cols-2">{t.items.filter(i => i.g === g).map(i => <Row key={i.id} i={i} t={t} />)}</ul></section>)}
        {t.items.some(i => i.hz) && <p className="max-w-[62ch] text-[15px] leading-6 text-mute">En {inline(Object.entries(t.groups).filter(([g]) => t.items.some(i => i.g === g && i.hz)).map(([, [n]]) => `«${n}»`))}, el libro trae algunas palabras solo en pinyin. Sus caracteres están añadidos.</p>}</div>}
      {tab === 'g' && <div className="space-y-10">{by(n => !n.tab)}</div>}
      {tab === 'x' && <Texts t={t} />}
      {tab === 's' && <div className="space-y-10">{by(n => !!n.tab)}</div>}
    </div>
  </>
}

function Row({ i, t }: { i: Item; t: Topic }) {
  const mute = useMute()
  const ex = i.ex && t.items.find(x => x.id === i.ex), pic = i.pic && !/^\d/.test(i.pic)
  const s = shifts(i)
  return <li className="border-b border-line py-3">
    <div className="flex items-center gap-2">
      {pic && <Thing pic={i.pic} className="size-12 shrink-0" />}
      <div className="min-w-0 flex-1"><Say item={i} tap={i.w.length > 1} className="!justify-start" /><p className="text-[17px] leading-6">{i.es} <Tag of={i.tag} /></p>{i.hint && <p className="text-[15px] leading-5 text-mute">{i.hint}</p>}</div>
      <Listen s={i} />
    </div>
    {(i.note || s) && <p className="mt-1.5 text-[15px] leading-5 text-mute">{i.note ?? `${s}.`}</p>}
    {ex && <div className="mt-2 flex items-center gap-2"><div className="min-w-0 flex-1"><Say item={ex} size="s" tap className="!justify-start" /><p className="text-[16px] leading-6 text-mute">{ex.es}</p></div>{!mute && <button type="button" aria-label="Escuchar el ejemplo" onClick={() => void playFile(ex.a)} className="round size-11"><Icon n="sound" s={20} /></button>}</div>}
  </li>
}

function NoteView({ n, t }: { n: Note; t: Topic }) {
  return <section className="max-w-[760px]"><h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[23px] leading-8">{n.title}<Tag of={n.tag} /></h2><div className="mt-2 space-y-3">{n.body.map((b, i) => <BlockView key={i} b={b} t={t} />)}</div></section>
}
function BlockView({ b, t }: { b: Block; t: Topic }): ReactNode {
  const get = (id: string) => t.items.find(i => i.id === id)!
  if (b.p) return <p className="max-w-[62ch] text-[17px] leading-7">{b.p.split('*').map((x, i) => i % 2 ? <b key={i} className="font-bold">{x}</b> : x)}</p>
  if (b.ex) return <ul className="grid gap-x-12 sm:grid-cols-2">{b.ex.map(id => { const i = get(id); return <li key={id} className="flex items-center gap-2 border-b border-line py-2.5"><div className="min-w-0 flex-1"><Say item={i} tap={i.w.length > 1} className="!justify-start" /><p className="text-[16px] leading-6 text-mute">{i.es} <Tag of={i.tag} /></p></div><Listen s={i} /></li> })}</ul>
  if (b.tones) return <ul>{b.tones.map((id, k) => { const i = get(id); return <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-3"><span className="flex w-14 shrink-0 flex-col items-center"><Say item={i} size="l" /></span><span className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0"><span className="block text-[17px] leading-6">{b.say![k]}</span><span className="block text-[15px] text-mute">{i.es}</span></span><span className="ml-auto"><Listen s={i} /></span></li> })}</ul>
  if (b.sounds) return <div className="flex flex-wrap gap-2">{b.sounds.map(([name, f]) => <Snd key={name} name={name} file={t.syls[f]!} />)}</div>
  if (b.table) return <div className="overflow-x-auto"><table className="w-full text-left text-[16px]"><thead><tr>{b.table.head.map(h => <th key={h} className="py-2 pr-3 font-semibold text-mute">{h}</th>)}</tr></thead><tbody>{b.table.rows.map(r => <tr key={r[0]} className="border-t border-soft">{r.map((c, i) => <td key={i} lang={/[\u4e00-\u9fff]/.test(c) ? 'zh-Hans' : undefined} className="py-2.5 pr-3">{c}</td>)}</tr>)}</tbody></table></div>
  return null
}
const Snd = ({ name, file }: { name: string; file: string }) => { const on = usePlaying() === file, mute = useMute(); return <button type="button" disabled={mute} onClick={() => void playFile(file)} className={`press h-12 min-w-12 rounded-xl px-3 text-[19px] font-semibold ${on ? 'bg-ink text-white' : 'bg-white'}`}>{name}</button> }

function Texts({ t }: { t: Topic }) {
  const line = (i: Item) => <li key={i.id} className="flex items-center gap-2 border-b border-line py-2.5"><div className="min-w-0 flex-1"><Say item={i} tap={i.w.length > 1} className="!justify-start" /><p className="text-[16px] leading-6 text-mute">{i.es}</p></div><Listen s={i} /></li>
  const add = t.items.filter(i => i.g === 'extra'), said = (d: Dialogue) => d.lines.map(([who, id]): Said => [who, t.items.find(i => i.id === id)!])
  return <div className="space-y-9">
    <TapHint />
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">{t.dialogues.map(d => <section key={d.id}>
      <div className="mb-3 flex items-center gap-3"><div className="min-w-0 flex-1"><h2 className="flex items-center gap-3 text-[21px]">{d.title}<Tag of={d.tag} /></h2><p className="text-[16px] leading-6 text-mute">{d.sum}</p></div><PlayAll id={d.id} name={d.title} lines={said(d)} /></div>
      <Lines lines={said(d)} />
      <p className="mt-3 text-[15px] leading-6 text-mute">{d.lines.map(([w, id]) => `${w}: ${t.items.find(i => i.id === id)!.es}`).join(' ')}</p>
    </section>)}</div>
    {add.length > 0 && <section><h2 className="text-[23px]">Más frases</h2><ul className="mt-1 grid gap-x-12 md:grid-cols-2">{add.map(line)}</ul></section>}
  </div>
}

/** Hands free: normal, slow, normal again, next. */
function Radio() {
  const list = topics.flatMap(t => t.items.filter(i => !i.same && (words(i.w).length > 1 || t.groups[i.g]?.[1] === 1)))
  const mute = useMute(), [at, setAt] = useState(0), [on, setOn] = useState(false), i = list[at % list.length]!
  useEffect(() => {
    if (!on) return
    let live = true
    const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
    void (async () => {
      for (const slowly of [false, true, false]) { if (!live) return; if (!await playFile(i.a, slowly)) { if (live) setOn(false); return } await nap(900) }
      if (live) setAt(n => (n + 1) % list.length)
    })()
    return () => { live = false; stop() }
  }, [on, at])
  const jump = (d: number) => setAt((at + d + list.length) % list.length)
  return <div className="mx-auto grid min-h-[70dvh] max-w-[620px] content-between gap-8 py-6 text-center">
    <p className="text-[17px] leading-6 text-mute">{mute ? 'Estás sin sonido. Actívalo arriba para escuchar.' : 'Cada frase suena normal, lenta y otra vez normal. Repite en los huecos.'}</p>
    <div><Say item={i} tap={i.w.length > 1} size={tonesOf(i).length < 4 ? 'xl' : 'l'} /><p className="mt-3 text-[20px] leading-7">{i.es}</p>{tonesOf(i).length > 1 && shifts(i) && <p className="mt-1 text-[16px] text-mute">{shifts(i)}</p>}</div>
    <div><div className="flex items-center justify-center gap-5"><button type="button" aria-label="Anterior" className="round size-14" onClick={() => jump(-1)}><Icon n="prev" /></button><button type="button" aria-label={on ? 'Pausa' : 'Empezar'} disabled={mute} className="round size-20 bg-ink text-white disabled:opacity-45" onClick={() => setOn(!on)}><Icon n={on ? 'pause' : 'play'} s={34} /></button><button type="button" aria-label="Siguiente" className="round size-14" onClick={() => jump(1)}><Icon n="next" /></button></div>
      <p className="mt-4 text-[15px] tabular-nums text-mute">{at + 1} de {list.length}</p></div>
  </div>
}

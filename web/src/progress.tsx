/** Progress view: daily streak, 14-day activity and per-topic mastery with direct practice. */
import { useMemo, useState } from 'react'
import { Icon } from './art'
import { Login } from './book'
import { concepts } from './round'
import { dayKey, summarize, type TopicStats } from './srs'
import { topics, useProgressData, useStatus } from './store'
import { words, type Topic } from './types'

const number = (t: Topic) => Number(t.id.slice(1))
const pct = (a: number, b: number) => b ? Math.round((a / b) * 100) : 0

function ago(at: number | undefined, now: number): string {
  if (!at) return 'Sin empezar'
  if (dayKey(at) === dayKey(now)) return 'Hoy'
  const diff = Math.max(1, Math.round((now - at) / 86_400_000))
  return diff === 1 ? 'Ayer' : `Hace ${diff} días`
}

const score = (s: TopicStats) => s.due * 1000 + s.learning * 200 + (s.total ? Math.round((1 - s.mastered / s.total) * 100) : 0)

export function Progress({ close, practise }: { close: () => void; practise: (topic?: string) => void }) {
  const { answers, cards } = useProgressData()
  const st = useStatus()
  const [sort, setSort] = useState<'order' | 'need'>('order')
  const now = useMemo(() => Date.now(), [answers, cards])

  const summary = useMemo(() => summarize(
    topics.map(t => ({ id: t.id, concepts: concepts(t).map(c => c.c) })),
    answers, cards, now,
  ), [answers, cards, now])

  const maxDay = Math.max(1, ...summary.days.map(d => d.total))
  const list = useMemo(() => {
    const arr = [...topics]
    if (sort === 'need') arr.sort((a, b) => score(summary.byTopic.get(b.id)!) - score(summary.byTopic.get(a.id)!) || number(a) - number(b))
    return arr
  }, [sort, summary])

  return <div className="h-dvh overflow-y-auto bg-panel">
    <header className="sticky top-0 z-10 bg-panel">
      <div className="mx-auto flex max-w-[1080px] items-center gap-2 px-3 pt-[max(.5rem,env(safe-area-inset-top))] pb-2">
        <span className="w-2" />
        <h1 className="min-w-0 flex-1 truncate text-[22px]">Progreso</h1>
        <button type="button" aria-label="Volver al repaso" className="round size-11" onClick={close}><Icon n="close" s={26} /></button>
      </div>
    </header>

    <main className="mx-auto max-w-[1080px] px-5 pt-4 pb-[max(3rem,env(safe-area-inset-bottom))]">
      {/* Daily summary cards */}
      <section aria-label="Resumen" className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-white p-3.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="text-[13px] text-mute">Hoy</p>
          <p className="mt-1 font-title text-[26px] leading-8 font-semibold tabular-nums">{summary.today}</p>
          <p className="mt-0.5 text-[13px] text-mute tabular-nums">{summary.today ? `${pct(summary.todayRight, summary.today)}% acierto` : 'Sin empezar'}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="text-[13px] text-mute">Racha</p>
          <p className="mt-1 font-title text-[26px] leading-8 font-semibold tabular-nums">{summary.streak} {summary.streak === 1 ? 'día' : 'días'}</p>
          <p className="mt-0.5 text-[13px] text-mute tabular-nums">{summary.due ? `${summary.due} por refrescar` : 'Al día'}</p>
        </div>
        <div className="rounded-2xl bg-white p-3.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="text-[13px] text-mute">Dominado</p>
          <p className="mt-1 font-title text-[26px] leading-8 font-semibold tabular-nums">{pct(summary.mastered, summary.total)}%</p>
          <p className="mt-0.5 text-[13px] text-mute tabular-nums">{summary.mastered} de {summary.total}</p>
        </div>
      </section>

      {/* 14-day activity strip */}
      <section aria-label="Últimos 14 días" className="mt-4 rounded-2xl bg-white p-4 shadow-[inset_0_0_0_1px_var(--color-line)]">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-[17px]">Últimos 14 días</h2>
          <span className="text-[14px] text-mute tabular-nums">{answers.length} respuestas en total</span>
        </div>
        <div className="mt-3 flex h-14 items-end gap-1.5" role="img" aria-label={`Actividad de los últimos 14 días: ${summary.today} respuestas hoy`}>
          {summary.days.map((d, i) => {
            const isToday = i === summary.days.length - 1
            const h = d.total ? Math.max(18, Math.round((d.total / maxDay) * 100)) : 10
            return <span key={d.day} title={`${d.day}: ${d.total}`} className="flex h-full flex-1 items-end">
              <span className={`block w-full rounded-full ${!d.total ? 'bg-soft' : isToday ? 'bg-ink' : 'bg-good/75'}`} style={{ height: `${h}%` }} />
            </span>
          })}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] text-mute">
          <span>Hace 14 días</span>
          <span>Hoy</span>
        </div>
      </section>

      {/* Action + sort */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px]">Por tema</h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-mute">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-good" />Dominado</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-ink/35" />En repaso</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-soft" />Sin ver</span>
          </p>
        </div>
        <div role="tablist" aria-label="Ordenar temas" className="grid grid-cols-2 rounded-full bg-soft p-1">
          <button type="button" role="tab" aria-selected={sort === 'order'} onClick={() => setSort('order')} className={`press h-9 rounded-full px-3.5 text-[14px] font-semibold ${sort === 'order' ? 'bg-white' : 'text-mute'}`}>Temas 1–15</button>
          <button type="button" role="tab" aria-selected={sort === 'need'} onClick={() => setSort('need')} className={`press h-9 rounded-full px-3.5 text-[14px] font-semibold ${sort === 'need' ? 'bg-white' : 'text-mute'}`}>A reforzar</button>
        </div>
      </div>

      {/* Per-topic list */}
      <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {list.map(t => {
          const s = summary.byTopic.get(t.id)!
          const mPct = s.total ? (s.mastered / s.total) * 100 : 0
          const lPct = s.total ? (s.learning / s.total) * 100 : 0
          return <li key={t.id} className="rounded-2xl bg-white p-4 shadow-[inset_0_0_0_1px_var(--color-line)]">
            <div className="flex items-start gap-3">
              <span className="w-7 shrink-0 font-title text-[24px] leading-7 font-semibold tabular-nums">{number(t)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[18px] leading-6 font-semibold">{words(t.title.w).map(w => w.p).join(' ')}</p>
                <p className="truncate text-[15px] leading-5 text-mute">{t.title.es}</p>
              </div>
              <button type="button" onClick={() => practise(t.id)} className="press h-9 shrink-0 rounded-full bg-soft px-3.5 text-[14px] font-semibold text-ink">Repasar</button>
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-soft" role="img" aria-label={`${s.mastered} dominados, ${s.learning} en repaso, ${s.fresh} sin ver`}>
              {mPct > 0 && <span className="block h-full bg-good" style={{ width: `${mPct}%` }} />}
              {lPct > 0 && <span className="block h-full bg-ink/35" style={{ width: `${lPct}%` }} />}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[13px] text-mute tabular-nums">
              <span>{s.mastered} de {s.total} dominados{s.answered ? ` · ${pct(s.right, s.answered)}% acierto` : ''}</span>
              <span>{s.due ? `${s.due} por refrescar` : ago(s.lastAt, now)}</span>
            </div>
          </li>
        })}
      </ul>

      <div className="mt-7 space-y-1 text-[15px] leading-6 text-mute">
        <p>{st.sync === 'login' ? <Login /> : st.sync === 'ok' && !st.pending ? 'Progreso guardado y compartido.' : st.sync === 'error' ? 'El servidor no acepta el progreso. Está a salvo en este aparato.' : `Sin conexión con el servidor. ${st.pending === 1 ? 'Queda 1 respuesta' : `Quedan ${st.pending} respuestas`} por enviar.`}</p>
      </div>
    </main>
  </div>
}

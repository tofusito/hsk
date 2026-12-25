/** One short recording, kept in memory only. */
import { useEffect, useRef, useState } from 'react'
import { stop as hush } from './audio'

export type Take = { url: string; bars: number[] }
export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window

async function bars(b: Blob): Promise<number[]> {
  const n = 28
  try {
    const ctx = new AudioContext(), d = (await ctx.decodeAudioData(await b.arrayBuffer())).getChannelData(0)
    ctx.close()
    const out = Array.from({ length: n }, (_, i) => { let m = 0; for (let j = Math.floor(i * d.length / n); j < (i + 1) * d.length / n; j += 8) m = Math.max(m, Math.abs(d[j]!)); return m })
    const top = Math.max(...out, .01)
    return out.map(x => x / top)
  } catch { return Array(n).fill(.3) }
}

export function useRecorder() {
  const [state, set] = useState<'idle' | 'wait' | 'rec' | 'denied'>('idle'), [take, setTake] = useState<Take>()
  const rec = useRef<MediaRecorder | undefined>(undefined), gone = useRef(false), url = useRef('')
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (rec.current?.state === 'recording') rec.current.stop(); URL.revokeObjectURL(url.current) } }, [])
  const start = async () => {
    hush(); set('wait')
    let mic: MediaStream
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { set('denied'); return }
    const free = () => mic.getTracks().forEach(t => t.stop())
    if (gone.current) return free()
    const r = new MediaRecorder(mic), parts: Blob[] = []
    rec.current = r
    r.ondataavailable = e => { parts.push(e.data) }
    r.onstop = async () => {
      free(); clearTimeout(limit)
      if (gone.current) return
      const b = new Blob(parts, { type: r.mimeType }), shape = await bars(b)
      if (gone.current) return
      URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(b)
      setTake({ url: url.current, bars: shape }); set('idle')
    }
    const limit = setTimeout(() => r.state === 'recording' && r.stop(), 8000)
    r.start(); set('rec')
  }
  return { state, take, start, stop: () => { if (rec.current?.state === 'recording') rec.current.stop() } }
}

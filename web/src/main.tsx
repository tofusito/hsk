import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { unlock } from './audio'
import './index.css'
import { content, follow, keepAudio, open } from './store'

unlock()
const root = createRoot(document.getElementById('root')!)
async function boot() {
  try { await Promise.all([open(), content()]) } catch {
    root.render(<main className="grid h-dvh place-content-center gap-4 px-8 text-center"><h1 className="text-[27px]">No se ha podido cargar el temario</h1><p className="text-[17px]">La primera vez hace falta conexión. Después funciona sin ella.</p><button type="button" className="press mx-auto h-14 rounded-full bg-ink px-8 text-[18px] font-semibold text-white" onClick={() => location.reload()}>Probar otra vez</button></main>)
    return
  }
  root.render(<StrictMode><App /></StrictMode>)
  follow()
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
  void keepAudio()
}
void boot()

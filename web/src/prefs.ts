/** Choices remembered on this device. */
import { useSyncExternalStore } from 'react'
import type { Focus } from './round'

function pref(key: string, first: boolean) {
  const subs = new Set<() => void>()
  let on = first
  try { on = (localStorage.getItem(key) ?? (first ? 'si' : 'no')) !== 'no' } catch { /* private window */ }
  return {
    get: () => on,
    use: () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => on),
    flip: () => { on = !on; try { localStorage.setItem(key, on ? 'si' : 'no') } catch { /* not remembered */ } subs.forEach(f => f()) },
  }
}

const VALID_FOCUS: readonly Focus[] = ['mixed', 'listen', 'gram', 'form']
const focusSubs = new Set<() => void>()
let focusVal: Focus = 'mixed'
try {
  const saved = localStorage.getItem('focus') as Focus | null
  if (saved && VALID_FOCUS.includes(saved)) focusVal = saved
} catch { /* private window */ }

export const getFocus = (): Focus => focusVal
export const useFocus = (): Focus => useSyncExternalStore(f => { focusSubs.add(f); return () => { focusSubs.delete(f) } }, () => focusVal)
export const setFocus = (next: Focus) => {
  if (next === focusVal || !VALID_FOCUS.includes(next)) return
  focusVal = next
  try { localStorage.setItem('focus', next) } catch { /* not remembered */ }
  focusSubs.forEach(f => f())
}

/** Without sound nothing plays and every exercise can be solved by reading. */
export const { get: isMute, use: useMute, flip: flipMute } = pref('mute', false)
/** Shown until the first word is tapped. */
export const { use: useTapHint, get: tapHint, flip: hideTapHint } = pref('toca', true)

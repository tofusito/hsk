/** Choices remembered on this device. */
import { useSyncExternalStore } from 'react'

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
/** Pinyin during listening: visible unless he hides it. */
export const { use: usePinyin, flip: flipPinyin } = pref('pinyin', true)
/** Without sound nothing plays and every exercise can be solved by reading. */
export const { get: isMute, use: useMute, flip: flipMute } = pref('mute', false)
/** Shown until the first word is tapped. */
export const { use: useTapHint, get: tapHint, flip: hideTapHint } = pref('toca', true)

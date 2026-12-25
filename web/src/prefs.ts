import { useSyncExternalStore } from 'react'
/** Pinyin during listening: visible unless he hides it. Remembered on this device. */
const subs = new Set<() => void>()
const read = () => { try { return localStorage.getItem('pinyin') !== 'no' } catch { return true } }
let show = read()
export const usePinyin = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => show)
export const flipPinyin = () => { show = !show; try { localStorage.setItem('pinyin', show ? 'si' : 'no') } catch { /* not remembered */ } subs.forEach(f => f()) }

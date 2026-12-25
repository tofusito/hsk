/** A new version is already saved when the page learns about it: all that is left is to load it, never in the middle of a round. */
let ready = false, touched = false

/** Between rounds. True when the page is on its way to the new version. */
export const renew = () => { if (ready) location.reload(); return ready }

export function watch() {
  const sw = navigator.serviceWorker
  let known = !!sw.controller
  addEventListener('pointerdown', () => { touched = true }, { capture: true })
  addEventListener('keydown', () => { touched = true }, { capture: true })
  sw.addEventListener('controllerchange', () => {
    // The first visit also gets here, and there is nothing newer to load.
    if (!known) { known = true; return }
    ready = true
    if (!touched) renew()
  })
  sw.register('/sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}) })).catch(() => {})
}

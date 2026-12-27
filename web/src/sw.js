const SHELL = 'shell-__V__', FILES = __FILES__
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/cdn-cgi/')) return
  if (u.pathname.startsWith('/content/')) return e.respondWith(fresh(e.request))
  if (u.pathname.startsWith('/audio/')) return e.respondWith(caches.match(u.pathname).then(r => r || fetch(e.request)))
  const page = e.request.mode === 'navigate'
  e.respondWith(caches.open(SHELL).then(c => c.match(page ? '/' : u.pathname)).then(r => r || fetch(e.request)))
})
/** Topics: newest if the network answers, else the saved copy. */
async function fresh(req) {
  const c = await caches.open('content'), old = await c.match(req)
  const net = fetch(req).then(r => { if (r.ok && !r.redirected) c.put(req, r.clone()); return r.ok || !old ? r : old })
  if (!old) return net
  net.catch(() => {})
  return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 2500, old))])
}

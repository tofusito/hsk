import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js with the exact list of files of this build. */
const worker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', ...Object.keys(bundle).filter(f => f !== 'index.html' && !/vietnamese|cyrillic|greek/.test(f)).map(f => '/' + f)]
    const src = readFileSync('src/sw.js', 'utf8')
    const v = createHash('sha1').update(src + files.join() + JSON.stringify(Object.keys(bundle)) + readFileSync('index.html')).digest('hex').slice(0, 10)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: src.replace('__FILES__', JSON.stringify(files)).replace('__V__', v) })
  },
})

export default defineConfig({
  plugins: [react(), tailwindcss(), worker()],
  build: { assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://127.0.0.1:8080', '/content': 'http://127.0.0.1:8080', '/audio': 'http://127.0.0.1:8080' } },
})

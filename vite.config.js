import { defineConfig } from 'vite'
import pug from 'pug'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, 'src')
const data = () => JSON.parse(readFileSync(resolve(root, 'data/site.json'), 'utf8'))

// index.html is a stub: its content is replaced by the compiled src/pug/index.pug
const pugPage = {
  name: 'pug-page',
  transformIndexHtml: {
    order: 'pre',
    handler: () => pug.renderFile(resolve(root, 'pug/index.pug'), { pretty: true, basedir: resolve(root, 'pug'), ...data() })
  },
  handleHotUpdate({ file, server }) {
    if (file.endsWith('.pug') || file.endsWith('site.json')) server.ws.send({ type: 'full-reload' })
  }
}

export default defineConfig({
  root,
  plugins: [pugPage],
  build: { outDir: '../dist', emptyOutDir: true },
  css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } }
})

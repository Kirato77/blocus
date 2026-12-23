// The page's own code (app/index.html), without a page: for the tests of what it computes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

const nothing = () => new Proxy(function () {}, { get: (_, name) => name === Symbol.toPrimitive ? () => '' : name === Symbol.iterator ? [][Symbol.iterator].bind([]) : name === 'then' ? undefined : nothing(), apply: () => nothing(), construct: () => nothing(), set: () => true })

// `expression`: what is wanted from the page. `world`: what this page finds around it, over the defaults.
export function loadPage(expression, world = {}) {
  const html = readFileSync(join(import.meta.dirname, '..', 'app', 'index.html'), 'utf8')
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code).sort((a, b) => b.length - a.length)[0]
  // No dialog is open and nothing waits to be undone.
  const document = new Proxy(nothing(), { get: (target, name) => name === 'querySelector' ? selector => selector.startsWith('dialog[open]') ? null : nothing() : name === 'addEventListener' ? () => {} : target[name] })
  return vm.runInNewContext(`${script}\n;(${expression})`, {
    window: { addEventListener() {} }, document, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {} }, location: { hash: '' }, history: nothing(),
    navigator: { userAgent: '' }, CSS: { supports: () => false }, NodeFilter: {}, structuredClone, setTimeout() {}, setInterval() {}, clearTimeout() {}, requestAnimationFrame() {}, console, URL, URLSearchParams, TextEncoder, TextDecoder, Blob, crypto, atob, btoa, matchMedia: nothing(), ...world })
}
export const plain = value => JSON.parse(JSON.stringify(value))

// A device: its page, its planner on disk and the files of its courses. `mobile`: a tablet's adapter; `call`: a computer's network;
// `ai`: answers a request made to the AI, and `sizes`: the characters on each page of the files it can read.
export async function device({ planner = null, files = {}, mobile = null, call = null, ai = null, sizes = {}, storage = new Map() }) {
  const disk = { planner, rev: 1, files: new Map(Object.entries(files)) }
  const json = value => new Response(JSON.stringify(value))
  const routes = {
    'GET /api/etat': () => ({ root: 'dossier' }), 'GET /api/ia': () => ({ tools: ai ? [{ id: 'claude', label: 'Claude', models: ['sonnet'] }] : [] }),
    'POST /api/longueurs': (query, body) => { const { code, paths } = JSON.parse(body); return { files: paths.map(path => ({ path, sizes: sizes[`${code}/${path}`] ?? [] })) } },
    'GET /api/donnees': () => disk.planner && { ...disk.planner, rev: disk.rev },
    'PUT /api/donnees': (query, body) => { disk.planner = JSON.parse(body); return { rev: ++disk.rev } },
    'POST /api/presents': (query, body) => { const { code, paths } = JSON.parse(body); return { paths: paths.filter(path => disk.files.has(`${code}/${path}`)) } },
    'GET /api/fichiers': query => [...disk.files].filter(([name]) => name.startsWith(`${query.get('code')}/`)).map(([name, content]) => ({ path: name.slice(name.indexOf('/') + 1), size: content.length })),
    'POST /api/ranger': async (query, body) => { disk.files.set(`${query.get('code')}/${query.get('path')}`, Buffer.from(await new Response(body).arrayBuffer())); return { ok: true } },
    'GET /api/voisins': () => ({ addresses: ['10.0.0.9'] }),
  }
  const window = { token: 'x', addEventListener() {}, ...(mobile && { blocusMobile: mobile }) }
  // The code is read where the page draws it, and nothing else is drawn.
  const page = loadPage(`{ get data() { return data }, get link() { return link }, get state() { return syncState }, get item() { return ui.academyItem }, save, flush, findCourse, syncOnce, findDevice, pairWith, copyFiles, showCode, seal, unseal, planPrint, takePlanner, boot,
    replace(planner) { data = normalize(planner) }, prepare, preparing, pagesLeft, splitPages, addSheets,
    blind(shown, answer) {
      const real = h
      h = (tag, attributes, ...content) => { if (attributes?.class === 'pair-code') shown(content[0]); return real(tag, attributes, ...content) }
      render = toast = () => {}
      modal = () => answer
    } }`, {
    window, localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) }, Response, TextDecoderStream, AbortController,
    async fetch(path, { method = 'GET', body, headers } = {}) {
      if (headers?.['x-blocus-remplace']) disk.replaced = (disk.replaced ?? 0) + 1
      const url = new URL(path, 'http://x')
      if (url.pathname === '/api/ia' && method === 'POST') return ai(JSON.parse(body))
      if (url.pathname === '/api/appareil') return call(url.searchParams.get('adresse'), body)
      if (url.pathname === '/api/fichier') { const content = disk.files.get(`${url.searchParams.get('code')}/${url.searchParams.get('path')}`); return content ? new Response(content) : new Response('', { status: 404 }) }
      return json(await routes[`${method} ${url.pathname}`](url.searchParams, body))
    } })
  let code = ''
  // On the computer, « Copier » is pressed; on the tablet, the window of the code stays.
  page.blind(text => { code = text }, mobile ? new Promise(() => {}) : Promise.resolve('ok'))
  await page.boot()
  return { page, disk, window, storage, get code() { return code } }
}

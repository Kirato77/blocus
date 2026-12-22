// End-to-end check of the packaged app, as a new student would run it:
//   node scripts/smoke.mjs dist/blocus-linux-x64.AppImage      (Linux: under xvfb-run on a machine without a screen)
//   node scripts/smoke.mjs "%LOCALAPPDATA%\Programs\blocus\Blocus.exe"   (Windows, after installing)
// Empty settings and data folders: the window must show the first-launch screen, a save must land on disk,
// and Quit must close the app with every change written. Leaves a screenshot of the window in dist/.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const [given, ...args] = process.argv.slice(2)
if (!given) throw new Error('Usage: node scripts/smoke.mjs <app executable> [arguments]')
const command = existsSync(given) ? resolve(given) : given
const home = mkdtempSync(join(tmpdir(), 'blocus-smoke-'))
const folder = join(home, 'Mes révisions')
mkdirSync(folder)
const port = 47700 + Math.floor(Math.random() * 200)
const debugPort = port + 300
// No update check: the run must not depend on what GitHub serves today (scripts/update-test.mjs covers updates).
const env = { ...process.env, BLOCUS_PORT: String(port), BLOCUS_CONFIG_DIR: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'), BLOCUS_UPDATE_URL: '' }
const wait = ms => new Promise(done => setTimeout(done, ms))

const app = spawn(command, [...args, `--remote-debugging-port=${debugPort}`], { env, stdio: ['ignore', 'inherit', 'inherit'] })
const exited = new Promise(done => app.once('exit', code => done(code)))
try {
  const base = `http://127.0.0.1:${port}`
  let who = null
  for (let i = 0; i < 120 && !who; i++) {
    who = await fetch(`${base}/api/qui`).then(response => response.json(), () => null)
    if (!who) await wait(500)
  }
  assert.equal(who?.app, 'blocus', 'the app did not start its server')

  // The window itself, through the DevTools protocol: it must show Blocus, blank.
  let target = null
  for (let i = 0; i < 60 && !target; i++) {
    const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then(response => response.json(), () => [])
    target = targets.find(item => item.type === 'page' && item.url.startsWith(base))
    if (!target) await wait(500)
  }
  assert.ok(target, 'no window shows the app')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  let id = 0
  const pending = new Map()
  socket.onmessage = event => {
    const message = JSON.parse(event.data)
    pending.get(message.id)?.(message.result)
  }
  const cdp = (method, params = {}) => new Promise(done => { pending.set(++id, done); socket.send(JSON.stringify({ id, method, params })) })
  // undefined while the page is (re)loading
  const evaluate = async expression => (await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }))?.result?.value
  let screen = ''
  for (let i = 0; i < 40 && !screen.includes('Bienvenue dans Blocus'); i++) {
    screen = await evaluate('document.querySelector("#view")?.innerText ?? ""')
    if (!screen.includes('Bienvenue dans Blocus')) await wait(500)
  }
  assert.ok(screen.includes('Choisir mon dossier Blocus'), `the window does not show the first-launch screen: ${screen.slice(0, 200)}`)
  assert.equal(await evaluate('document.querySelector("#quit").hidden'), true, 'the desktop app closes with its window, not a Quit button')
  const shot = await cdp('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join('dist', `smoke-${process.platform}.png`), Buffer.from(shot.data, 'base64'))

  const page = await (await fetch(base)).text()
  const token = page.match(/window\.token = '([0-9a-f]{32})'/)?.[1]
  assert.ok(token, 'the page carries no session token')
  const api = async (method, path, body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'x-blocus': token, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
    const text = await response.text()
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${text}`)
    return text ? JSON.parse(text) : null
  }
  assert.equal((await api('GET', '/api/etat')).root, null, 'a new install must not know a data folder')
  assert.equal((await fetch(`${base}/api/etat`)).status, 403, 'the API must refuse requests without the token')
  await api('POST', '/api/dossier', { path: folder })
  assert.ok(!(await api('GET', '/api/donnees'))?.courses?.length, 'a new data folder must hold no course')
  const course = { code: 'TEST101', title: 'Cours d’essai', exams: [{ date: '2030-01-15', time: '09:00' }], tasks: [], links: [], pages: [], files: [], notes: '' }
  await api('PUT', '/api/donnees', { courses: [course], settings: {} })
  assert.equal(JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8')).courses[0].code, 'TEST101', 'the save did not reach the data folder')

  // The window picks up the folder, opens a course PDF in a window of its own, and saves an edit made just before quitting.
  mkdirSync(join(folder, 'TEST101'))
  writeFileSync(join(folder, 'TEST101', 'cours.pdf'), '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
  await cdp('Page.reload')
  for (let i = 0; i < 40 && !(await evaluate('document.body.innerText') ?? '').includes('TEST101'); i++) await wait(500)
  await evaluate(`window.open('/api/fichier?code=TEST101&path=cours.pdf&t=' + window.token + '#page=1', '_blank'); true`)
  let pdf = null
  for (let i = 0; i < 40 && !pdf; i++) {
    const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then(response => response.json(), () => [])
    pdf = targets.find(item => item.type === 'page' && item.url.includes('/api/fichier'))
    if (!pdf) await wait(500)
  }
  assert.ok(pdf, 'a course PDF did not open in a window')
  await fetch(`http://127.0.0.1:${debugPort}/json/close/${pdf.id}`)
  await evaluate(`location.hash = '#/reglages'; new Promise(done => setTimeout(done, 500)).then(() => {
    const input = [...document.querySelectorAll('label')].find(label => label.firstChild?.textContent === 'Titre').querySelector('input')
    input.value = 'Fermé tout de suite'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })`)
  socket.close()

  await api('POST', '/api/quitter', {})
  const code = await Promise.race([exited, wait(30_000).then(() => 'timeout')])
  assert.equal(code, 0, 'Quit did not close the app')
  assert.equal(JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8')).settings.title, 'Fermé tout de suite', 'an edit made just before quitting was lost')
  console.log('Smoke test OK')
} finally {
  if (app.exitCode === null) app.kill()
  // Chromium may still hold files for a moment after the app exits.
  await wait(1000)
  try { rmSync(home, { recursive: true, force: true }) } catch {}
}

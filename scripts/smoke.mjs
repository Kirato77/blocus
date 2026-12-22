// End-to-end check of a built executable, as a new user would run it:
//   node scripts/smoke.mjs dist/blocus-linux-x64
//   node scripts/smoke.mjs wine dist/blocus-windows-x64.exe   (Windows build under Wine)
// Empty config and data folders, no browser opened: self-tests, blank first launch, a save that lands on disk, Quit.
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const [given, ...args] = process.argv.slice(2)
if (!given) throw new Error('Usage: node scripts/smoke.mjs <executable> | wine <executable.exe>')
// A relative path to the executable is made absolute: Windows does not search the current folder for it.
const command = existsSync(given) ? resolve(given) : given
const wine = command === 'wine'
const home = mkdtempSync(join(tmpdir(), 'blocus-smoke-'))
const folder = join(home, 'Mes révisions')
execFileSync(process.execPath, ['-e', `require('fs').mkdirSync(${JSON.stringify(folder)})`])
const port = String(47700 + Math.floor(Math.random() * 200))
const env = { ...process.env, BLOCUS_PORT: port, BLOCUS_NO_BROWSER: '1', XDG_CONFIG_HOME: join(home, 'config'), XDG_DATA_HOME: join(home, 'data') }
if (process.platform === 'win32') Object.assign(env, { APPDATA: join(home, 'config'), LOCALAPPDATA: join(home, 'data') })
// Under Wine the program sees Windows paths: the host's / is drive Z:.
const asSeen = path => wine ? `Z:${path.replaceAll('/', '\\')}` : path

try {
  execFileSync(command, [...args, '--test'], { env, stdio: 'inherit', timeout: 120_000 })

  const app = spawn(command, args, { env, stdio: ['ignore', 'inherit', 'inherit'] })
  const exited = new Promise(done => app.once('exit', code => done(code)))
  const base = `http://127.0.0.1:${port}`
  let who = null
  for (let i = 0; i < 120 && !who; i++) {
    who = await fetch(`${base}/api/qui`).then(response => response.json(), () => null)
    if (!who) await new Promise(done => setTimeout(done, 500))
  }
  assert.deepEqual(who, { app: 'blocus' }, 'the app did not answer')

  const page = await (await fetch(base)).text()
  const token = page.match(/window\.token = '([0-9a-f]{32})'/)?.[1]
  assert.ok(token, 'the page carries no session token')
  assert.ok(!page.includes('preset.js'), 'the page still loads a preset')
  const api = async (method, path, body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'x-blocus': token, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
    const text = await response.text()
    assert.ok(response.ok, `${method} ${path}: ${response.status} ${text}`)
    return text ? JSON.parse(text) : null
  }

  assert.equal((await api('GET', '/api/etat')).root, null, 'a new install must not know a data folder')
  assert.equal((await fetch(`${base}/api/etat`)).status, 403, 'the API must refuse requests without the token')
  await api('POST', '/api/dossier', { path: asSeen(folder) })
  const blank = await api('GET', '/api/donnees')
  assert.ok(!blank?.courses?.length, 'a new data folder must hold no course')
  const course = { code: 'TEST101', title: 'Cours d’essai', exams: [{ date: '2030-01-15', time: '09:00' }], tasks: [], links: [], pages: [], files: [], notes: '' }
  await api('PUT', '/api/donnees', { courses: [course], settings: {} }, blank?.rev !== undefined ? { 'x-blocus-rev': String(blank.rev) } : {})
  const saved = JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8'))
  assert.equal(saved.courses[0].code, 'TEST101', 'the save did not reach the data folder')

  await api('POST', '/api/quitter', {})
  const code = await Promise.race([exited, new Promise(done => setTimeout(() => done('timeout'), 15_000))])
  assert.equal(code, 0, 'Quit did not stop the app')
  console.log('Smoke test OK')
} finally {
  // A container run as root may leave files this user cannot remove: the temp folder is cleaned later then.
  try { if (existsSync(home)) rmSync(home, { recursive: true, force: true }) } catch {}
}

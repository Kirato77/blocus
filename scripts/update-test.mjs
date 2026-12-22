// Update checks.
//   node scripts/update-test.mjs                          signatures: what the app accepts and refuses (part of npm test)
//   node scripts/update-test.mjs <app> <next build dir>   end to end, as a student's copy updates itself:
//     Linux:   xvfb-run -a node scripts/update-test.mjs old/blocus-linux-x64.AppImage dist-next
//     Windows: node scripts/update-test.mjs "%LOCALAPPDATA%\Programs\blocus\Blocus.exe" dist-next
// The next build (same app, higher version) is served from this machine and signed with a throwaway key. A list signed by
// another key must not download anything; a well-signed one downloads, installs when the app quits (after the last edit
// is saved), and the app then starts in the new version.
import { execFileSync, spawn } from 'node:child_process'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { load } from 'js-yaml'
import { signedBy } from '../app/update.mjs'
import { signUpdate } from './sign-update.mjs'

const wait = ms => new Promise(done => setTimeout(done, ms))
const keys = () => generateKeyPairSync('ed25519')
const listName = process.platform === 'win32' ? 'latest.yml' : 'latest-linux.yml'

const [given, nextDir] = process.argv.slice(2)
if (!given) {
  const dir = mkdtempSync(join(tmpdir(), 'blocus-sign-'))
  const list = join(dir, 'latest-linux.yml')
  writeFileSync(join(dir, 'blocus.AppImage'), 'new version')
  const sha512 = createHash('sha512').update('new version').digest('base64')
  writeFileSync(list, `version: 9.9.9\nfiles:\n  - url: blocus.AppImage\n    sha512: ${sha512}\n    size: 11\npath: blocus.AppImage\nsha512: ${sha512}\n`)
  const trusted = keys()
  assert.throws(() => signUpdate(list, keys().privateKey, trusted.publicKey), /not the one the app trusts/)
  writeFileSync(list, readFileSync(list, 'utf8').replace(/signature: .*\n/, ''))
  signUpdate(list, trusted.privateKey, trusted.publicKey)
  assert.throws(() => signUpdate(list, trusted.privateKey, trusted.publicKey), /already signed/)
  const info = load(readFileSync(list, 'utf8'))
  assert.ok(signedBy(info, trusted.publicKey))
  assert.ok(!signedBy(info, keys().publicKey), 'another key')
  assert.ok(!signedBy({ ...info, version: '99.0.0' }, trusted.publicKey), 'a changed version')
  assert.ok(!signedBy({ ...info, files: [{ ...info.files[0], sha512: createHash('sha512').update('other bytes').digest('base64') }] }, trusted.publicKey), 'a changed file')
  assert.ok(!signedBy({ ...info, files: [...info.files, { url: 'more.exe', sha512 }] }, trusted.publicKey), 'an added file')
  assert.ok(!signedBy({ ...info, signature: undefined }, trusted.publicKey), 'no signature')
  assert.ok(!signedBy({ ...info, signature: 'abc' }, trusted.publicKey), 'a broken signature')
  writeFileSync(join(dir, 'blocus.AppImage'), 'other bytes')
  writeFileSync(list, readFileSync(list, 'utf8').replace(/signature: .*\n/, ''))
  assert.throws(() => signUpdate(list, trusted.privateKey, trusted.publicKey), /does not match/)
  rmSync(dir, { recursive: true, force: true })
  console.log('Update signature checks OK')
  process.exit(0)
}

const command = resolve(given)
const home = mkdtempSync(join(tmpdir(), 'blocus-update-'))
const next = load(readFileSync(join(nextDir, listName), 'utf8'))
const file = next.files[0].url

// The feed: the next build's list and file, the list signed by whichever key the phase needs.
const feed = join(home, 'feed')
mkdirSync(feed)
copyFileSync(join(nextDir, file), join(feed, file))
const trusted = keys()
const sign = pair => {
  copyFileSync(join(nextDir, listName), join(feed, listName))
  signUpdate(join(feed, listName), pair.privateKey, pair.publicKey)
}
const served = []
const server = createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1))
  served.push(name)
  assert.equal(request.headers['x-user-staging-id'], 'blocus', 'the app sent an id unique to this copy')
  if (![listName, file].includes(name)) return response.writeHead(404).end()
  response.writeHead(200)
  createReadStream(join(feed, name)).pipe(response)
}).listen(0, '127.0.0.1')
await new Promise(done => server.once('listening', done))
const feedUrl = `http://127.0.0.1:${server.address().port}/`

const cache = process.platform === 'win32' ? process.env.LOCALAPPDATA : join(home, 'cache')
const downloaded = join(cache, 'blocus-updater', 'pending', 'update-info.json')
rmSync(join(cache, 'blocus-updater'), { recursive: true, force: true })

let runs = 0
async function start(updates) {
  const port = 47700 + Math.floor(Math.random() * 200)
  const env = { ...process.env, BLOCUS_PORT: String(port), BLOCUS_CONFIG_DIR: join(home, `config-${++runs}`), XDG_DATA_HOME: join(home, 'data'),
    XDG_CACHE_HOME: join(home, 'cache'), BLOCUS_UPDATE_URL: updates ? feedUrl : '', BLOCUS_UPDATE_KEY: trusted.publicKey.export({ type: 'spki', format: 'pem' }) }
  const debugPort = port + 300
  const app = spawn(command, [`--remote-debugging-port=${debugPort}`], { env, stdio: ['ignore', 'inherit', 'inherit'] })
  const exited = new Promise(done => app.once('exit', code => done(code)))
  const base = `http://127.0.0.1:${port}`
  let who = null
  for (let i = 0; i < 120 && !who; i++) {
    who = await fetch(`${base}/api/qui`).then(response => response.json(), () => null)
    if (!who) await wait(500)
  }
  assert.equal(who?.app, 'blocus', 'the app did not start')
  const token = (await (await fetch(base)).text()).match(/window\.token = '([0-9a-f]{32})'/)?.[1]
  const api = (method, path, body) => fetch(base + path, { method, headers: { 'x-blocus': token, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const quit = async () => {
    await api('POST', '/api/quitter', {})
    assert.equal(await Promise.race([exited, wait(60_000).then(() => 'timeout')]), 0, 'the app did not quit')
  }
  return { version: who.version, api, quit, debugPort, base, kill: () => app.exitCode === null && app.kill() }
}

let app = null
try {
  // 1. A list signed by another key: nothing is downloaded.
  sign(keys())
  app = await start(true)
  const before = app.version
  assert.notEqual(before, next.version)
  for (let i = 0; i < 60 && !served.includes(listName); i++) await wait(500)
  assert.ok(served.includes(listName), 'the app never asked for the update list')
  await wait(5000)
  assert.ok(!served.includes(file) && !existsSync(downloaded), 'an update signed by another key was downloaded')
  await app.quit()

  // 2. A well-signed list: download, then install when the app quits, after the last edit is saved.
  sign(trusted)
  served.length = 0
  app = await start(true)
  for (let i = 0; i < 360 && !existsSync(downloaded); i++) await wait(500)
  assert.ok(existsSync(downloaded), 'the signed update was not downloaded')
  const folder = join(home, 'Mes révisions')
  mkdirSync(folder)
  assert.ok((await app.api('POST', '/api/dossier', { path: folder })).ok)
  assert.ok((await app.api('PUT', '/api/donnees', { courses: [], settings: {} })).ok)
  const targets = await fetch(`http://127.0.0.1:${app.debugPort}/json/list`).then(response => response.json())
  const page = targets.find(item => item.type === 'page' && item.url.startsWith(app.base))
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  socket.send(JSON.stringify({ id: 1, method: 'Page.reload' }))
  await wait(3000)
  socket.send(JSON.stringify({ id: 2, method: 'Runtime.evaluate', params: { expression: `location.hash = '#/reglages'; new Promise(done => setTimeout(done, 800)).then(() => {
    const input = [...document.querySelectorAll('label')].find(label => label.firstChild?.textContent === 'Titre').querySelector('input')
    input.value = 'Avant la mise à jour'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })`, awaitPromise: true } }))
  await wait(1500)
  socket.close()
  await app.quit()
  assert.equal(JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8')).settings.title, 'Avant la mise à jour', 'an edit made just before the update was lost')

  // Windows installs in the background once the app is gone: wait for the installer to come and go.
  if (process.platform === 'win32') {
    const installing = () => execFileSync('tasklist', ['/FI', `IMAGENAME eq ${file}`], { encoding: 'utf8' }).includes(file)
    for (let i = 0; i < 30 && !installing(); i++) await wait(1000)
    for (let i = 0; i < 180 && installing(); i++) await wait(1000)
    await wait(3000)
  }

  // 3. The app now starts in the new version.
  app = await start(false)
  assert.equal(app.version, next.version, `still ${app.version} after the update`)
  await app.quit()
  console.log(`Update test OK: ${before} → ${next.version}`)
} finally {
  app?.kill()
  server.close()
  await wait(1000)
  try { rmSync(home, { recursive: true, force: true }) } catch {}
}

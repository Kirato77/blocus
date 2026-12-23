// Update checks.
//   node scripts/update-test.mjs                          signatures: what the app accepts and refuses (part of npm test)
//   node scripts/update-test.mjs <app> <next build dir>   end to end, as a student's copy updates itself:
//     Linux:   xvfb-run -a node scripts/update-test.mjs old/blocus-linux-x64.AppImage dist-next
//     Windows: node scripts/update-test.mjs "%LOCALAPPDATA%\Programs\blocus\Blocus.exe" dist-next
//     macOS:   node scripts/update-test.mjs /Applications/Blocus.app/Contents/MacOS/Blocus dist-next
//   node scripts/update-test.mjs <app> <https address>    the same from a published release, with the key the app ships with
//   node scripts/update-test.mjs <app> latest             the same from the address the app uses by itself
// The next build (same app, higher version) is served from this machine and signed with a throwaway key. A list signed by
// another key must not download anything; a well-signed one downloads, installs when the app quits (after the last edit
// is saved), and the app then starts in the new version with the data folder as it was. On macOS, where the app cannot
// install an update, a well-signed list must show the notice in the page, and nothing is downloaded.
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { load } from 'js-yaml'
import { signedBy } from '../app/update.mjs'
import { startApp, until, wait } from './app.mjs'
import { signUpdate } from './sign-update.mjs'

const keys = () => generateKeyPairSync('ed25519')
const listName = { win32: 'latest.yml', darwin: 'latest-mac.yml' }[process.platform] ?? 'latest-linux.yml'

const [given, source] = process.argv.slice(2)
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
  assert.ok(!signedBy({ ...info, packages: { x64: { path: 'more.7z', sha512 } } }, trusted.publicKey), 'a package outside the signature')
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
const mac = process.platform === 'darwin'
const published = source === 'latest' || source.startsWith('https://')

// A local feed: the next build's list and file, the list signed by whichever key the phase needs.
const feed = join(home, 'feed')
const trusted = keys()
const served = []
let server = null
let feedUrl = source === 'latest' ? 'https://github.com/Kirato77/blocus/releases/latest/download' : source
const next = load(published ? await (await fetch(`${feedUrl}/${listName}`)).text() : readFileSync(join(source, listName), 'utf8'))
const file = next.files[0].url
const sign = pair => {
  copyFileSync(join(source, listName), join(feed, listName))
  signUpdate(join(feed, listName), pair.privateKey, pair.publicKey)
}
if (!published) {
  mkdirSync(feed)
  copyFileSync(join(source, file), join(feed, file))
  server = createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1))
    served.push(name)
    assert.equal(request.headers['x-user-staging-id'], 'blocus', 'the app sent an id unique to this copy')
    if (![listName, file].includes(name)) return response.writeHead(404).end()
    response.writeHead(200)
    createReadStream(join(feed, name)).pipe(response)
  }).listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  feedUrl = `http://127.0.0.1:${server.address().port}/`
}

const cache = process.platform === 'win32' ? process.env.LOCALAPPDATA : join(home, 'cache')
const downloaded = join(cache, 'blocus-updater', 'pending', 'update-info.json')
rmSync(join(cache, 'blocus-updater'), { recursive: true, force: true })

let runs = 0
// The same settings from one run to the next (`fresh`: none), as on a student's computer.
const start = (updates, fresh = false) => startApp(command, { BLOCUS_CONFIG_DIR: join(home, fresh ? `config-${++runs}` : 'config'), XDG_DATA_HOME: join(home, 'data'), XDG_CACHE_HOME: join(home, 'cache'),
  ...(!updates ? { BLOCUS_UPDATE_URL: '' } : source === 'latest' ? {} : { BLOCUS_UPDATE_URL: feedUrl }),
  ...(!published && { BLOCUS_UPDATE_KEY: trusted.publicKey.export({ type: 'spki', format: 'pem' }) }) })

const folder = join(home, 'Mes révisions')
const contents = () => Object.fromEntries(readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name)).sort().map(path => [path, createHash('sha256').update(readFileSync(path)).digest('hex')]))
const planner = { version: 2, settings: { title: 'Session', daysOff: ['2030-01-01'] }, courses: [{
  code: 'TEST101', title: 'Cours d’essai', hue: 12, exams: [{ date: '2030-01-15', time: '09:00–12:00', kind: 'Écrit', place: 'Aula' }], skip: false,
  material: 'Tout', rules: '', method: '', notes: 'Mes notes', links: [{ label: 'Site', url: 'https://example.org', group: 'Liens' }], pages: [], files: [], ignored: [],
  tasks: [{ text: 'Relire', date: '2030-01-02', done: true }],
  academy: { concepts: [{ id: 'a', chapter: 'Un', title: 'Notion', summary: 'S', intuition: '', formal: 'F', example: '', pitfalls: '', questions: [{ q: 'Q', a: 'R' }], sources: [{ path: 'cours.txt', page: 2, label: '' }] }], exercises: [] },
  academyState: { a: { status: 'compris', interval: 2, next: '2030-01-04', seen: '2030-01-02', first: '2030-01-02' } }, planned: { '2030-01-02': 3 } }] }

let app = null
try {
  if (!published) {
    // 1. A list signed by another key: nothing is downloaded, nothing is announced.
    sign(keys())
    app = await start(true, true)
    assert.notEqual(app.version, next.version)
    assert.ok(await until(() => served.includes(listName)), 'the app never asked for the update list')
    await wait(5000)
    assert.ok(!served.includes(file) && !existsSync(downloaded), 'an update signed by another key was downloaded')
    if (mac) assert.equal(await app.evaluate(`document.querySelector('#update-note').hidden`), true, 'an update signed by another key was announced')
    await app.quit()
    sign(trusted)
    served.length = 0
  }

  // 2. A well-signed list: download, then install when the app quits, after the last edit is saved.
  app = await start(true)
  const before = app.version
  assert.notEqual(before, next.version)
  mkdirSync(join(folder, 'TEST101'), { recursive: true })
  writeFileSync(join(folder, 'TEST101', 'cours.txt'), 'Un fichier du cours')
  await app.api('POST', '/api/dossier', { path: folder })
  await app.api('PUT', '/api/donnees', planner)
  await app.reload('TEST101')
  if (mac) {
    // The notice also survives a reload of the page.
    const note = await until(() => app.evaluate(`document.querySelector('#update-note').hidden ? '' : document.querySelector('#update-note').innerHTML`))
    assert.ok(note?.includes(`Blocus ${next.version} est disponible`) && note.includes('https://github.com/Kirato77/blocus/releases/latest'), 'the new version was not announced')
  } else assert.ok(await until(() => existsSync(downloaded), 180), 'the signed update was not downloaded')
  await app.typeTitle('Avant la mise à jour')
  await app.quit()
  const saved = JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8'))
  assert.equal(saved.settings.title, 'Avant la mise à jour', 'an edit made just before the update was lost')
  // A version can add fields of its own: what was there is what must not change.
  assert.deepEqual(saved.courses.map((course, index) => Object.fromEntries(Object.keys(planner.courses[index]).map(key => [key, course[key]]))), planner.courses, 'the planner changed')
  const data = contents()

  // Windows installs in the background once the app is gone: wait for the installer to come and go.
  if (process.platform === 'win32') {
    const installing = () => execFileSync('tasklist', ['/FI', `IMAGENAME eq ${file}`], { encoding: 'utf8' }).includes(file)
    await until(installing, 30)
    await until(() => !installing(), 180)
    await wait(3000)
  }

  // 3. The app now starts in the new version (macOS: still in the old one), and the data folder is as it was.
  app = await start(false)
  assert.equal(app.version, mac ? before : next.version, 'wrong version after the update')
  assert.ok(await until(async () => (await app.evaluate('document.body.innerText'))?.includes('Avant la mise à jour')), 'the updated app does not show the planner')
  await app.quit()
  assert.deepEqual(contents(), data, 'the data folder changed')
  assert.ok(!mac || !served.includes(file), 'macOS cannot install an update: nothing should be downloaded')
  console.log(mac ? `Update notice OK: ${before} announces ${next.version}` : `Update test OK: ${before} → ${next.version}`)
} finally {
  app?.kill()
  server?.close()
  await wait(1000)
  try { rmSync(home, { recursive: true, force: true }) } catch {}
}

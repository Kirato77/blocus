// Finding and downloading a course's files, for real: app/server.mjs, a browser, and three made-up sites with a login
// (a site where students share documents, a Moodle, a teacher's page).
//   node scripts/sites-test.mjs                         (Linux, with openssl and Chrome or Chromium)
//   node scripts/sites-test.mjs <app executable> [arguments]   the app without any Chrome: its own login window (Linux, macOS)
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, fileKey, withoutYear } from '../app/sites.mjs'
import { startApp } from './app.mjs'
import { pdf, recent, startSites } from './fake-sites.mjs'

// ---------- Rules that need no browser ----------

const now = new Date('2030-02-01')
for (const [title, about, exam, year] of [
  ['Examen janvier 2029', '', true, 2029],
  ['Examen 2028-2029 (corrigé)', '', true, 2029],
  ['Synthèse complète', '#résumé 2029', false, null],
  ['Énoncé 2e session', '#examen déposé en 2029', true, null],
  ['Tentamen januari 2027', '', true, 2027],
  ['Exámenes 2026', '', true, 2026],
  ['Final Exam_2028.pdf', '', true, 2028],
  ['Exemples du cours ELEC2010', '', false, null],
  ['Examen 2099', '', true, null],
]) assert.deepEqual(describe(title, about, now), { exam, year }, title)
for (const [code, short] of [['ABCD123-202627', 'ABCD123'], ['ABCD123_2627', 'ABCD123'], ['ABCD123 2026-2027', 'ABCD123'], ['ABCD123-2026', 'ABCD123'],
  ['ABCD123', 'ABCD123'], ['ABC-D-123', 'ABC-D-123'], ['ABCDE-2145', 'ABCDE-2145'], ['ABCDE-2026', 'ABCDE-2026']]) assert.equal(withoutYear(code), short, code)
assert.notEqual(fileKey('https://h/telecharger.php?id=1'), fileKey('https://h/telecharger.php?id=2'))
assert.equal(fileKey('https://h/a.pdf?v=1'), fileKey('https://h/a.pdf?v=2'))

const [command, ...args] = process.argv.slice(2)
if (process.platform !== 'linux' && !command) {
  console.log('Sites test OK (rules only: the rest runs on Linux)')
  process.exit(0)
}

const home = mkdtempSync(join(tmpdir(), 'blocus-sites-'))
const folder = join(home, 'revisions')
const sites = await startSites({ folder: home, code: 'TESTH101' })
const shared = `https://localhost:${sites.port}`
const school = `https://127.0.0.1:${sites.port}`

// ---------- Blocus ----------

mkdirSync(join(folder, 'TESTH101', '03 - Examens'), { recursive: true })
writeFileSync(join(folder, 'TESTH101', '03 - Examens', 'déjà là.pdf'), pdf('3'))
mkdirSync(join(home, 'config'))
writeFileSync(join(home, 'config', 'config.json'), JSON.stringify({ root: folder }))
const course = { code: 'TESTH101', title: 'Essai', pages: [], files: [], ignored: [] }
writeFileSync(join(folder, 'blocus.json'), JSON.stringify({ version: 2, rev: 0, settings: {}, courses: [course] }))
const env = { BLOCUS_CONFIG_DIR: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'), BLOCUS_UPDATE_URL: '', NODE_EXTRA_CA_CERTS: sites.certificate }

async function startServer() {
  const chrome = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'].find(name => { try { return execFileSync('which', [name], { stdio: 'pipe' }) } catch { return false } })
  assert.ok(chrome, 'Chrome or Chromium is needed')
  writeFileSync(join(home, 'chrome'), `#!/bin/sh\nexec ${chrome} --headless=new --no-sandbox --ignore-certificate-errors "$@"\n`, { mode: 0o755 })
  const port = 47000 + Math.floor(Math.random() * 500)
  const base = `http://127.0.0.1:${port}`
  const server = spawn(process.execPath, [resolve(import.meta.dirname, '..', 'app', 'server.mjs')], { stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ...env, BLOCUS_PORT: port, BLOCUS_NO_BROWSER: '1', CHROME: join(home, 'chrome') } })
  let page
  for (let attempt = 0; !page && attempt < 50; attempt++) page = await fetch(base).then(answer => answer.text(), () => new Promise(done => setTimeout(done, 200)))
  const token = page.match(/token\s*=\s*['"](\w+)['"]/)[1]
  const api = async (method, path, body, headers) => {
    const answer = await fetch(base + path, { method, headers: { 'x-blocus': token, 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
    if (!answer.ok) throw new Error(`${answer.status} ${await answer.text()}`)
    return answer.json()
  }
  return { api, kill: () => server.kill() }
}

let blocus
try {
  blocus = command ? await startApp(command, { ...env, CHROME: join(home, 'none') }, [...args, '--ignore-certificate-errors']) : await startServer()
  const { api } = blocus
  const set = async (change, sites = []) => api('PUT', '/api/donnees', { version: 2, settings: { sites }, courses: [{ ...course, ...change }] }, { 'x-blocus-rev': String((await api('GET', '/api/donnees')).rev) })
  const search = () => api('POST', '/api/chercher', { code: 'TESTH101' })
  const brief = files => files.map(({ title, path, exam, year, login }) => [title, path, exam, year, login])

  // A teacher's page is read without opening any window, even with a login link somewhere on it.
  await set({ pages: [`${school}/prof/`] })
  let result = await search()
  assert.deepEqual([brief(result.found), result.errors], [[['notes.pdf', 'Site du cours/notes.pdf', undefined, undefined, undefined]], []])
  assert.ok(!sites.requests.includes('/my/'))

  // Offline, or a site that is down: said in plain words.
  await set({ pages: ['https://127.0.0.1:1/'], files: [{ path: 'a.pdf', url: 'https://127.0.0.1:1/a.pdf' }] })
  assert.match((await search()).errors[0], /Le site ne répond pas/)
  await assert.rejects(api('POST', '/api/telecharger', { code: 'TESTH101', path: 'a.pdf' }), /Le site ne répond pas/)

  // One address for all the courses: the student is asked to log in, then the course is found by its code.
  await set({}, [shared])
  result = await search()
  assert.equal(result.found.length, 0)
  assert.match(result.errors[0], /Connecte-toi sur localhost/)
  sites.login()
  result = await search()
  assert.deepEqual(result.errors, [])
  const expected = [
    [`Examen janvier ${recent}`, `03 - Examens/Examen janvier ${recent}.pdf`, true, recent, true],
    ['Examen juin 2012', '03 - Examens/Examen juin 2012.pdf', true, 2012, true],
    ['Énoncé seconde session', '03 - Examens/Énoncé seconde session.pdf', true, null, true],
    [`Synthèse ${recent}`, `Documents partagés/Synthèse ${recent}.docx`, false, recent, true],
  ]
  assert.deepEqual(brief(result.found), expected)

  // The same page given as the course's own address; a course the site does not know.
  await set({ pages: [`${shared}/cours/testh-101`] })
  assert.deepEqual(brief((await search()).found), expected)
  await set({ code: 'TESTH101-202627' }, [shared])
  assert.equal((await api('POST', '/api/chercher', { code: 'TESTH101-202627' })).found.length, 4)
  await set({ code: 'INCONNU9' }, [shared])
  assert.match((await api('POST', '/api/chercher', { code: 'INCONNU9' })).errors[0], /pas de page trouvée pour INCONNU9/)

  // The files come through the student's session, and are not proposed again.
  const files = result.found.map(({ title, path, url, source, login }) => ({ title, path, url, source, login }))
  await set({ files }, [shared])
  const answers = []
  for (const file of files) answers.push(await api('POST', '/api/telecharger', { code: 'TESTH101', path: file.path }))
  // The third one is on disk under another name.
  assert.deepEqual(answers, [{ state: 'saved' }, { state: 'saved' }, { state: 'kept', path: '03 - Examens/déjà là.pdf' }, { state: 'saved' }])
  assert.equal(readFileSync(join(folder, 'TESTH101', files[0].path), 'utf8'), pdf('1'))
  assert.equal(readFileSync(join(folder, 'TESTH101', files[3].path), 'utf8'), 'PK synthese')
  assert.deepEqual((await search()).found, [])
  // A file already in the folder under the same title is not taken for the new one.
  await set({}, [shared])
  assert.equal((await search()).found[0].path, `03 - Examens/Examen janvier ${recent} (2).pdf`)

  // Moodle.
  assert.deepEqual(await api('POST', '/api/mes-cours', { url: school }), [{ name: 'Arbres & graphes', short: 'ARBRES', url: `${school}/course/view.php?id=5` }])
  await set({ pages: [`${school}/course/view.php?id=5`] })
  result = await search()
  assert.deepEqual([brief(result.found), result.errors], [[
    ['Slides 1', 'Semaine 1/slides 1.pdf', undefined, undefined, undefined],
    ['tp1.pdf', 'Semaine 1_Exercices_S1/tp1.pdf', undefined, undefined, undefined],
  ], []])
  await set({ files: result.found })
  assert.equal((await api('POST', '/api/telecharger', { code: 'TESTH101', path: 'Semaine 1/slides 1.pdf' })).state, 'saved')
  console.log('Sites test OK')
} finally {
  blocus?.kill()
  sites.close()
  await new Promise(done => setTimeout(done, 1000))
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}

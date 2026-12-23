// End-to-end check of the packaged app, as a new student would run it:
//   node scripts/smoke.mjs dist/blocus-linux-x64.AppImage      (Linux: under xvfb-run on a machine without a screen)
//   node scripts/smoke.mjs "%LOCALAPPDATA%\Programs\blocus\Blocus.exe"   (Windows, after installing)
//   node scripts/smoke.mjs /Applications/Blocus.app/Contents/MacOS/Blocus   (macOS, after copying it from the .dmg)
// Empty settings and data folders: the window must show the first-launch screen, a save must land on disk,
// and Quit must close the app with every change written. Leaves a screenshot of the window in dist/.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { startApp, until, wait } from './app.mjs'

const [given, ...args] = process.argv.slice(2)
if (!given) throw new Error('Usage: node scripts/smoke.mjs <app executable> [arguments]')
const command = existsSync(given) ? resolve(given) : given
const home = mkdtempSync(join(tmpdir(), 'blocus-smoke-'))
const folder = join(home, 'Mes révisions')
mkdirSync(folder)
const mac = process.platform === 'darwin'
// Settings cut short by a crash must not keep the app from starting.
mkdirSync(join(home, 'config'))
writeFileSync(join(home, 'config', 'fenetre.json'), '')
writeFileSync(join(home, 'config', 'config.json'), '')
// No update check: the run must not depend on what GitHub serves today (scripts/update-test.mjs covers updates).
const env = { BLOCUS_CONFIG_DIR: join(home, 'config'), XDG_DATA_HOME: join(home, 'data'), BLOCUS_UPDATE_URL: '',
  // What the Finder gives an app: no Homebrew folder.
  ...(mac && { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }) }

let app = null
try {
  app = await startApp(command, env, args)
  const { api, evaluate, cdp, base } = app
  const screen = await until(async () => { const text = await evaluate('document.querySelector("#view")?.innerText'); return text?.includes('Bienvenue dans Blocus') && text })
  assert.ok(screen?.includes('Choisir mon dossier Blocus'), 'the window does not show the first-launch screen')
  assert.equal(await evaluate('document.querySelector("#quit").hidden'), true, 'the desktop app closes with its window, not a Quit button')
  assert.match(await evaluate('navigator.language'), /^fr/, 'date fields must follow French, not the system')
  mkdirSync('dist', { recursive: true })
  const shot = await cdp('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join('dist', `smoke-${process.platform}.png`), Buffer.from(shot.data, 'base64'))

  assert.equal((await fetch(base)).status, 403, 'only the window may get the page and its token')
  assert.equal((await fetch(`${base}/api/etat`)).status, 403, 'the API must refuse requests without the token')
  assert.equal((await api('GET', '/api/etat')).root, null, 'a new install must not know a data folder')
  if (mac && process.env.CI) assert.equal((await api('GET', '/api/ia')).pdf, true, 'pdftotext from Homebrew was not found')

  // The folder, typed and confirmed with Enter.
  const press = async key => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }) }
  await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Indiquer le chemin à la main').click()`)
  await cdp('Input.insertText', { text: folder })
  await press('Enter')
  assert.ok(await until(async () => (await evaluate('document.body.innerText'))?.includes('Commencer avec un planning vide')), 'Enter did not accept the folder')
  assert.ok(!(await api('GET', '/api/donnees'))?.courses?.length, 'a new data folder must hold no course')
  const course = { code: 'TEST101', title: 'Cours d’essai', exams: [{ date: '2030-01-15', time: '09:00' }], tasks: [], links: [], pages: [], files: [], notes: '' }
  await api('PUT', '/api/donnees', { courses: [course], settings: {} })
  assert.equal(JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8')).courses[0].code, 'TEST101', 'the save did not reach the data folder')
  await app.reload('TEST101')

  // Another empty folder takes the planner with it; then back to the first one.
  const other = join(home, 'Autre dossier')
  mkdirSync(other)
  const move = path => evaluate(`chooseRoot({ typed: true }); document.querySelector('dialog input').value = ${JSON.stringify(path)}; document.querySelector('dialog .primary').click()`)
  await move(other)
  assert.ok(await until(() => existsSync(join(other, 'blocus.json')), 10), 'the new folder did not receive the planner')
  await move(folder)
  assert.ok(await until(async () => (await api('GET', '/api/etat')).root === folder, 10))

  // A redraw (here, an answer that arrives) must not take the keyboard away from what is being typed.
  await app.reload('TEST101')
  await evaluate(`location.hash = '#/cours/TEST101'; new Promise(done => setTimeout(done, 500))`)
  assert.equal(await evaluate(`document.querySelector('#notes').focus(); render(); document.activeElement.id`), 'notes', 'a redraw lost the keyboard focus')

  // The course's files follow its code. A PDF opens in a window of its own.
  mkdirSync(join(folder, 'TEST101'))
  writeFileSync(join(folder, 'TEST101', 'cours.pdf'), '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
  await api('POST', '/api/renommer', { from: 'TEST101', to: 'TEST102' })
  assert.ok(existsSync(join(folder, 'TEST102', 'cours.pdf')) && !existsSync(join(folder, 'TEST101')), 'the files did not follow the new code')
  await evaluate(`window.open('/api/fichier?code=TEST102&path=cours.pdf&t=' + window.token + '#page=1', '_blank'); true`)
  const pdf = await until(async () => (await app.targets()).find(item => item.type === 'page' && item.url.includes('/api/fichier')))
  assert.ok(pdf, 'a course PDF did not open in a window')

  // A sheet shows a picture of the course's folder; a missing one, or one outside that folder, leaves its caption.
  mkdirSync(join(folder, 'TEST102', '.schemas'))
  writeFileSync(join(folder, 'TEST102', '.schemas', 'a.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>')
  const sheet = { id: 'schema', title: 'Fiche illustrée', summary: 'Texte.\n\n![Légende `X[1]`](.schemas/a.svg)\n\n![Absente](b.png)\n\n![Dehors](../TEST102/.schemas/../../a.svg)' }
  await evaluate(`Object.assign(data.courses[0], { code: 'TEST102', academy: normalizeAcademy({ concepts: [${JSON.stringify(sheet)}] }) }); location.hash = '#/academy/TEST102/notion/schema'; true`)
  const figures = await until(() => evaluate(`(() => { const all = [...document.querySelectorAll('figure')].map(item => [item.querySelector('img')?.naturalWidth ?? null, item.innerText.trim()]); return all.length && all.every(([width]) => width !== 0) && all })()`), 10)
  assert.deepEqual(figures, [[40, 'Légende X[1]'], [null, 'Absente'], [null, 'Dehors']])

  // A picture added from the sheet's form: the file lands in the course's folder, the text gets a paragraph of its own at
  // the cursor, and it is still there after a reload. A second one with the same name replaces nothing.
  await api('PUT', '/api/donnees', { ...await api('GET', '/api/donnees'), courses: [{ ...course, code: 'TEST102', academy: { concepts: [{ id: 'ajout', title: 'Fiche à illustrer', summary: 'Avant.Après.' }], exercises: [] } }] },
    { 'x-blocus-rev': String((await api('GET', '/api/donnees')).rev) })
  await app.reload('TEST102')
  await evaluate(`location.hash = '#/academy/TEST102/notion/ajout'; new Promise(done => setTimeout(done, 500))`)
  const click = label => evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === ${JSON.stringify(label)}).click(); true`)
  await click('Modifier')
  const summary = `document.querySelector('.picture-field textarea')`
  const add = async (color, caption, position) => {
    await evaluate(`(async () => {
      const canvas = document.createElement('canvas')
      Object.assign(canvas, { width: 3000, height: 300 })
      const context = canvas.getContext('2d')
      context.fillStyle = '${color}'
      context.fillRect(0, 0, 3000, 300)
      const files = new DataTransfer()
      files.items.add(new File([await new Promise(done => canvas.toBlob(done))], 'Schéma (1).png', { type: 'image/png' }))
      ${summary}.focus()
      ${summary}.setSelectionRange(${position}, ${position})
      const input = document.querySelector('.picture-field input[type=file]')
      input.files = files.files
      input.dispatchEvent(new Event('change'))
    })()`)
    assert.ok(await until(() => evaluate(`Boolean(document.querySelector('dialog img')?.naturalWidth)`), 10), `the chosen picture is not shown: ${await evaluate('document.querySelector("dialog")?.innerText')}`)
    await cdp('Input.insertText', { text: caption })
    await press('Enter')
    assert.ok(await until(() => evaluate(`!document.querySelector('dialog') && ${summary}.value.includes(${JSON.stringify(caption)})`), 10), 'the picture did not reach the text')
  }
  await add('red', 'Le schéma', 6)
  assert.equal(await evaluate(`${summary}.value`), 'Avant.\n\n![Le schéma](Images/Schéma 1.png)\n\nAprès.')
  await add('blue', 'Le second', 0)
  await evaluate(`(() => { const files = new DataTransfer(); files.items.add(new File(['pas une image'], 'faux.png', { type: 'image/png' })); ${summary}.dispatchEvent(new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true })) })()`)
  assert.ok(await until(async () => (await evaluate(`document.querySelector('dialog')?.innerText`))?.includes('ne peut pas être lue'), 10), 'a file that is no picture was accepted')
  await evaluate(`document.querySelector('dialog').close(); true`)
  await click('Terminé')
  await until(async () => (await evaluate(`document.querySelector('#save-state').textContent`)) === 'Enregistré', 10)
  await app.reload('Fiche à illustrer')
  const added = await until(() => evaluate(`(() => { const all = [...document.querySelectorAll('figure')].map(item => [item.querySelector('img')?.naturalWidth, item.innerText.trim()]); return all.length === 2 && all.every(([width]) => width) && all })()`), 10)
  assert.deepEqual(added, [[2400, 'Le second'], [2400, 'Le schéma']], 'the pictures added are not shown after a reload')
  assert.ok(existsSync(join(folder, 'TEST102', 'Images', 'Schéma 1.png')) && existsSync(join(folder, 'TEST102', 'Images', 'Schéma 1-2.png')))

  // The calendar keeps what each past day asked for and what was done, whatever is added later; a day without Blocus counts too.
  const past = await evaluate(`(() => {
    const course = data.courses[0], kept = structuredClone(course), sheet = id => ({ id, title: id, chapter: 'A' })
    const days = [-3, -2, -1].map(count => addDays(today(), count))
    const state = date => ({ status: 'compris', interval: 2, next: addDays(today(), 1), seen: date, first: date })
    Object.assign(course, { exams: [{ date: addDays(today(), 3) }], planned: {}, academyState: { a: state(days[0]), b: state(days[2]) }, academy: normalizeAcademy({ concepts: ['a', 'b'].map(sheet) }) })
    data = normalize(data)
    ui.view = 'calendar'
    ui.monthsBack = 1
    render()
    data.courses[0].academy.concepts.push(...['c', 'd', 'e', 'f'].map(sheet))
    mark(data.courses[0], 'a', true)
    mark(data.courses[0], 'c', true)
    render()
    const labels = [...days, today()].map(date => document.querySelector('[data-key="day-' + date + '"]').getAttribute('aria-label'))
    const result = { labels, studied: studiedOn(data.courses[0], today()), reviewed: reviewedOn(data.courses[0], today()) }
    data.courses[0] = kept
    ui.monthsBack = 0
    return result
  })()`)
  for (const [index, wanted] of ['1 fiche sur 2', '0 fiche sur 1', '1 fiche sur 1', '1 fiche sur '].entries()) assert.ok(past.labels[index].includes(wanted), `the calendar does not tell « ${wanted} »: ${JSON.stringify(past)}`)
  assert.deepEqual([past.studied, past.reviewed], [['c'], ['a']], 'a review counts as a new sheet, or is lost')

  // The full export carries the pictures; imported where they are missing, they come back. « Partager mon programme » has none.
  const exported = await evaluate(`(async () => { data.courses[0].planned = { '2001-02-03': 4 }; let saved; saveFile = (name, type, content) => { saved = content }; await exportAll(); const all = saved; shareProgram(); return [all, saved] })()`)
  assert.ok(exported[0].includes('"images"') && !exported[1].includes('Images/'), 'pictures must be in the export and not in the shared programme')
  assert.ok(exported[0].includes('2001-02-03') && !exported[1].includes('2001-02-03'), 'the day-by-day record must be in the export and not in the shared programme')
  rmSync(join(folder, 'TEST102', 'Images'), { recursive: true })
  await evaluate(`(() => { const files = new DataTransfer(); files.items.add(new File([${JSON.stringify(exported[0])}], 'export.json')); const input = document.querySelector('#import-file'); input.files = files.files; input.dispatchEvent(new Event('change')) })()`)
  assert.ok(await until(() => evaluate(`Boolean(document.querySelector('dialog .danger'))`), 10), 'the import did not ask first')
  await evaluate(`document.querySelector('dialog .danger').click(); true`)
  assert.ok(await until(() => existsSync(join(folder, 'TEST102', 'Images', 'Schéma 1-2.png')), 10), 'the import did not bring the pictures back')
  await until(async () => (await evaluate(`document.querySelector('#save-state').textContent`)) === 'Enregistré', 10)

  // The login browser starts and answers (in CI, where one is installed): the platform does not exist, so the login fails.
  if (process.env.CI) {
    const answer = await app.request('POST', '/api/mes-cours', { url: 'https://moodle.invalid' })
    assert.equal(answer.status, 401, `the login browser did not start: ${answer.status} ${await answer.text()}`)
  }

  // The course window is still open and the last edit not saved yet. On macOS, quit as Cmd+Q and the Dock do.
  await app.typeTitle('Fermé tout de suite')
  await app.quit(mac ? () => execFileSync('osascript', ['-e', 'tell application id "io.github.kirato77.blocus" to quit']) : undefined)
  assert.equal(JSON.parse(readFileSync(join(folder, 'blocus.json'), 'utf8')).settings.title, 'Fermé tout de suite', 'an edit made just before quitting was lost')
  console.log('Smoke test OK')
} finally {
  app?.kill()
  // Chromium may still hold files for a moment after the app exits.
  await wait(1000)
  try { rmSync(home, { recursive: true, force: true }) } catch {}
}

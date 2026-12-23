// End-to-end check of the APK a student installs, on a running emulator:
//   node tests/android.mjs <app.apk>
// The page is driven through the WebView's DevTools (open on emulator images, whatever the app says), the phone
// through adb. Screenshots go to tests/ecrans/.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { recent, startSites } from '../../scripts/fake-sites.mjs'
import { desktopExport, exercises, slides } from './fixtures.mjs'

const [apk] = process.argv.slice(2)
if (!apk) throw new Error('Usage: node tests/android.mjs <app.apk>')
const id = 'io.github.kirato77.blocus'
const screens = join(import.meta.dirname, 'ecrans')
mkdirSync(screens, { recursive: true })
const wait = ms => new Promise(done => setTimeout(done, ms))
async function until(check, message, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; ;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error(message)
    await wait(300)
  }
}
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', maxBuffer: 64 << 20 })
const shell = (...args) => adb('shell', ...args)
const back = () => shell('input', 'keyevent', 'KEYCODE_BACK')
// Where a button outside the page is. Only good for a moment: a keyboard or an animation moves it.
const boxOf = label => shell('rm -f /sdcard/ecran.xml; uiautomator dump /sdcard/ecran.xml > /dev/null 2>&1; cat /sdcard/ecran.xml 2> /dev/null || true')
  .match(new RegExp(`text="${label}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'))?.slice(1).map(Number)
// Taps it until its window has gone.
const tap = (label, open) => {
  let tapped = false
  return until(() => {
    if (tapped && !open()) return true
    const box = open() && boxOf(label)
    if (!box) return false
    shell('input', 'tap', String((box[0] + box[2]) / 2), String((box[1] + box[3]) / 2))
    tapped = true
  }, `« ${label} » did nothing`, 60)
}
const shot = async name => { await wait(700); writeFileSync(join(screens, `android-${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 })) }
const onTop = () => shell('dumpsys', 'activity', 'activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/)?.[0] ?? ''

let page = null
async function launch(tries = 3) {
  shell('am', 'start', '-W', '-n', `${id}/.MainActivity`)
  const pid = await until(() => spawnSync('adb', ['shell', 'pidof', id], { encoding: 'utf8' }).stdout.trim(), 'the app did not start')
  await until(() => shell('cat', '/proc/net/unix').includes(`webview_devtools_remote_${pid}`), 'the WebView cannot be driven')
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
  const target = await until(async () => (await fetch('http://127.0.0.1:9333/json/list').then(response => response.json(), () => [])).find(item => item.url.startsWith('https://localhost')), 'no page in the app')
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  const pending = new Map()
  let count = 0
  socket.onmessage = event => { const message = JSON.parse(event.data); pending.get(message.id)?.(message) }
  // Without this, a question asked to a page that has gone is never answered, and Node stops without a word.
  let gone = false
  socket.onclose = () => { gone = true; for (const done of pending.values()) done({ error: { message: 'the WebView hung up' } }) }
  const cdp = (method, params = {}) => new Promise(done => { if (gone) return done({ error: { message: 'the WebView hung up' } }); pending.set(++count, done); socket.send(JSON.stringify({ id: count, method, params })) })
  page = {
    cdp,
    async evaluate(expression) {
      const { result, error } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
      if (error || result.exceptionDetails) throw new Error(`${expression.slice(0, 200)}\n${error?.message ?? result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`)
      return result.result.value
    },
  }
  try {
    await until(() => page.evaluate('document.readyState === "complete" && document.querySelector("#view")?.childElementCount > 0'), 'the page stayed empty')
  } catch (error) {
    // The very first start of a WebView on a new emulator can replace its page.
    if (!gone || tries < 2) throw error
    await launch(tries - 1)
  }
}
const kill = () => shell('am', 'force-stop', id)
const text = () => page.evaluate('document.body.innerText')
const sees = (wanted, seconds) => until(async () => (await text()).toLowerCase().includes(wanted.toLowerCase()), `« ${wanted} » is not on the screen`, seconds)
// A button can be away for a moment, while the page works.
const click = (label, within = 'document') => until(() => page.evaluate(`(() => {
  const all = [...${within}.querySelectorAll('button, a, summary')].filter(item => item.checkVisibility())
  const found = all.find(item => item.textContent.trim() === ${JSON.stringify(label)}) ?? all.find(item => item.textContent.includes(${JSON.stringify(label)}))
  if (!found) return false
  found.scrollIntoView({ block: 'center' }); found.click(); return true })()`), `no button « ${label} »`, 10)
const fill = (selector, value) => page.evaluate(`(() => { const field = document.querySelector(${JSON.stringify(selector)}); field.focus(); field.value = ${JSON.stringify(value)}; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })) })()`)
const give = (selector, name, content) => page.evaluate(`(() => { const files = new DataTransfer(); files.items.add(new File([Uint8Array.from(atob('${Buffer.from(content).toString('base64')}'), letter => letter.charCodeAt(0))], ${JSON.stringify(name)})); const input = document.querySelector(${JSON.stringify(selector)}); input.files = files.files; input.dispatchEvent(new Event('change')) })()`)
const goTo = async (hash, wanted) => { await page.evaluate(`location.hash = ${JSON.stringify(hash)}; true`); await sees(wanted) }
const saved = () => until(() => page.evaluate('!dirty() && document.querySelector("#save-state").textContent === "Enregistré"'), 'nothing says that it is saved')
const files = () => shell('find', `/data/data/${id}/files/blocus`, '-type', 'f')
const step = name => console.log(`• ${name}`)
// What another app does with « Partager » → Blocus: a file of the phone, with the right to read it. Not from root, which cannot give that right.
function shareWithBlocus(name, type, content) {
  const local = join(mkdtempSync(join(tmpdir(), 'blocus-partage-')), name)
  writeFileSync(local, content)
  adb('push', local, `/sdcard/Download/${name}`)
  shell('content', 'call', '--method', 'scan_file', '--uri', 'content://media', '--arg', `/storage/emulated/0/Download/${name}`)
  const row = shell('content query --uri content://media/external/file --projection _id:_display_name').split('\n').findLast(line => line.includes(`_display_name=${name}`))
  const uri = `content://media/external/file/${row.match(/_id=(\d+)/)[1]}`
  shell(`su shell am start --grant-read-uri-permission -a android.intent.action.SEND -d ${uri} -t ${type} --eu android.intent.extra.STREAM ${uri} -n ${id}/.MainActivity`)
}
const lastDialog = '[...document.querySelectorAll("dialog")].at(-1)'

// A stand-in for api.anthropic.com on this machine, reached by the WebView through a rule of its command line.
const asked = []
const certificates = mkdtempSync(join(tmpdir(), 'blocus-certificat-'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=api.anthropic.com', '-addext', 'subjectAltName=DNS:api.anthropic.com', '-keyout', join(certificates, 'key.pem'), '-out', join(certificates, 'cert.pem')], { stdio: 'ignore' })
const fake = createServer({ key: readFileSync(join(certificates, 'key.pem')), cert: readFileSync(join(certificates, 'cert.pem')) }, async (request, response) => {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, x-api-key, anthropic-version, content-type, anthropic-dangerous-direct-browser-access' }
  if (request.method === 'OPTIONS') return response.writeHead(200, cors).end()
  // GitHub, asked for the latest version.
  if (request.method === 'GET') return response.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify({ tag_name: 'v99.0.0', assets: [{ name: 'blocus-android.apk' }] }))
  let body = ''
  for await (const chunk of request) body += chunk
  asked.push({ headers: request.headers, body: JSON.parse(body) })
  response.writeHead(200, { ...cors, 'content-type': 'text/event-stream' })
  const send = event => response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)
  send({ type: 'message_start', message: { id: 'msg_essai' } })
  for (const piece of ['Un arbre de ', '6 sommets possède **5 arêtes** ', '[p. 2].']) { send({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } }); await wait(400) }
  send({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })
  send({ type: 'message_stop' })
  response.end()
})

try {
  // A new emulator can drop the connection just after its start, and does so when it changes user.
  await until(() => {
    spawnSync('adb', ['root'])
    return spawnSync('adb', ['wait-for-device', 'shell', 'id', '-u'], { encoding: 'utf8', timeout: 20_000 }).stdout.trim() === '0'
  }, 'the emulator does not answer as root', 120)
  shell('cmd', 'uimode', 'night', 'no')
  spawnSync('adb', ['uninstall', id])
  shell('rm', '-f', '/data/local/tmp/webview-command-line')
  adb('install', '-r', apk)
  assert.ok(!/android\.permission\.(CAMERA|READ|WRITE|RECORD|ACCESS_FINE)/.test(shell('dumpsys', 'package', id).split('install permissions')[0]), 'the app asks for a permission it does not need')

  step('blank start')
  await launch()
  await sees('Bienvenue dans Blocus')
  await shot('01-accueil')
  await click('Commencer avec un planning vide')
  await sees('Général')

  step('a course, a sheet and a picture')
  await click('Cours', 'document.querySelector("#views")')
  await click('+ Ajouter un cours')
  await fill('[data-key="edit-code"]', 'TEST101')
  await click('Terminé')
  await goTo('#/academy/TEST101/ajouter', 'À la main')
  await click('+ Une notion')
  await sees('Modifier la notion')
  await fill('[data-key="sheet-title"]', 'Notion du téléphone')
  await fill('.picture-field textarea', 'Une phrase.')
  await page.evaluate(`(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 3200, height: 1800 })
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff'; context.fillRect(0, 0, 3200, 1800)
    context.strokeStyle = '#a3392a'; context.lineWidth = 24; context.strokeRect(300, 300, 2600, 1200)
    const files = new DataTransfer()
    files.items.add(new File([await new Promise(done => canvas.toBlob(done))], 'IMG (1).png', { type: 'image/png' }))
    const input = document.querySelector('.picture-field input[type=file]')
    input.files = files.files
    input.dispatchEvent(new Event('change')) })()`)
  await until(() => page.evaluate('document.querySelector("dialog img")?.naturalWidth === 2400'), 'the picture was not prepared')
  await page.evaluate('document.querySelector("dialog input").value = "Un rectangle"; true')
  await shot('02-ajout-image')
  await click('Ajouter', 'document.querySelector("dialog")')
  await until(() => page.evaluate('/^Une phrase\\.\\n\\n!\\[Un rectangle\\]\\(Images\\/IMG 1 [0-9a-f]{6}\\.png\\)$/.test(document.querySelector(".picture-field textarea").value)'), 'the picture is not in the text')

  step('the keyboard')
  // A real touch: only that brings the keyboard up.
  await page.evaluate('document.activeElement.blur(); document.querySelector(\'[data-key="sheet-title"]\').scrollIntoView({ block: "center" }); true')
  const [wide, high] = shell('wm', 'size').match(/(\d+)x(\d+)/).slice(1).map(Number)
  // The added picture has put the cursor back in the text: a keyboard may still be leaving, and the page growing again.
  const measure = () => page.evaluate('(() => { const box = document.querySelector(\'[data-key="sheet-title"]\').getBoundingClientRect(); return { x: (box.x + box.width / 2) / innerWidth, y: box.y + box.height / 2, scale: devicePixelRatio, tall: innerHeight } })()')
  const spot = await until(async () => {
    const before = await measure()
    await wait(500)
    const now = await measure()
    return JSON.stringify(before) === JSON.stringify(now) && now.tall * now.scale > high * 0.75 && now
  }, 'the page never came to rest')
  shell('input', 'tap', String(Math.round(spot.x * wide)), String(Math.round(spot.y * spot.scale + Math.max(0, high - spot.tall * spot.scale) / 2)))
  await until(() => page.evaluate('document.documentElement.classList.contains("keyboard")'), 'the page did not make room for the keyboard')
  await shot('03-clavier')
  assert.ok(await page.evaluate('(() => { const box = document.activeElement.getBoundingClientRect(); return box.top >= 0 && box.bottom <= visualViewport.height })()'), 'the keyboard covers the field')
  back()
  await until(() => page.evaluate('!document.documentElement.classList.contains("keyboard")'), 'the menu did not come back')

  step('closed at once, nothing is lost')
  // Typed on the phone, then straight to the home screen: the usual delayed save has no time to run.
  shell('input keyevent KEYCODE_MOVE_END; input text Garde; input keyevent KEYCODE_HOME')
  const left = Date.now()
  // Without coming back to the app: it must save by itself, in the background.
  await until(() => shell('cat', `/data/data/${id}/files/blocus/blocus.json`).includes('Notion du téléphoneGarde'), 'the app left the screen without saving', 10)
  console.log(`  saved ${Date.now() - left} ms after leaving`)
  kill()
  await launch()
  await goTo('#/cours/TEST101', 'TEST101')
  await click('Fiches · ')
  await sees('Notion du téléphoneGarde')
  await click('Commencer')
  await until(() => page.evaluate('document.querySelector("figure img")?.naturalWidth === 2400'), 'the picture is not shown after a restart')
  await sees('Un rectangle')
  await shot('04-fiche')
  assert.match(files(), /TEST101\/Images\/IMG 1 [0-9a-f]{6}\.png/)

  step('picture in full, and the back button')
  await page.evaluate('document.querySelector("figure a").click(); true')
  await sees('Fermer')
  await shot('05-image')
  back()
  await until(() => page.evaluate('!document.querySelector("dialog")'), 'back did not close the picture')
  const before = await page.evaluate('location.hash')
  back()
  await until(async () => await page.evaluate('location.hash') !== before, 'back did not go back')

  step('the export of a computer')
  await click('Réglages', 'document.querySelector("#views")')
  await give('#import-file', 'blocus-2026-12-22.json', desktopExport())
  await sees('Que faire de ce fichier ?')
  await click('Tout remplacer', 'document.querySelector("dialog")')
  await sees('Prochain examen : ESSAI1')
  await saved()
  await shot('06-aujourdhui')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Un arbre à cinq sommets')
  await until(() => page.evaluate('document.querySelector("figure img")?.naturalWidth > 0'), 'the imported picture is not shown')
  await sees('Compris')
  // The font of the formulas comes with the app: Android's own shows empty boxes for ₁ or ⟨.
  assert.ok(await page.evaluate(`Promise.all(['STIX Two Math', 'Blocus petites lettres', 'Blocus indices'].map(name => document.fonts.load('16px "' + name + '"'))).then(all => all.every(([face]) => face?.status === 'loaded'))`), 'a font of the formulas is missing')
  await shot('07-import')
  assert.match(files(), /\.blocus-sauvegardes\/blocus-/)

  step('a PDF of the course, at the cited page')
  await goTo('#/cours/ESSAI1', 'Ajouter un fichier')
  await give('.section-head input[type=file]', 'arbres.pdf', slides())
  await until(() => /ESSAI1\/Chapitre 1\/arbres\.pdf/.test(files()), 'the file did not go where the sheet cites it')
  await shot('08-cours')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Dans le cours')
  await page.evaluate('document.querySelector(".sources a").click(); true')
  await until(() => page.evaluate('Boolean(document.querySelector(\'.viewer .page[data-page="2"][data-drawn]\'))'), 'page 2 is not drawn')
  await sees('2 / 3')
  await shot('09-pdf')
  back()

  step('an exercise for the handwriting app')
  await goTo('#/cours/ESSAI1', 'Ajouter un fichier')
  await give('.section-head input[type=file]', 'exercices.pdf', exercises())
  await until(() => /ESSAI1\/Chapitre 1\/exercices\.pdf/.test(files()), 'the exercises did not go where the sheet cites them')
  await goTo('#/academy/ESSAI1/exo/tp', 'Faire au stylet')
  await click('Faire au stylet')
  await sees('Ajuster le cadre')
  await shot('09-stylet')
  // With a finger: the lower edge goes down.
  await click('Ajuster le cadre')
  await until(() => page.evaluate('document.querySelector(".cut-frame.current")?.offsetWidth > 0'), 'no frame on the page')
  const frame = () => page.evaluate('(() => { const { left, right, bottom, height } = document.querySelector(".cut-frame.current").getBoundingClientRect(); return { x: (left + right) / 2, y: bottom, height } })()')
  const held = await frame()
  for (const [type, down] of [['touchStart', 0], ['touchMove', 20], ['touchMove', 40]]) await page.cdp('Input.dispatchTouchEvent', { type, touchPoints: [{ x: held.x, y: held.y + down }] })
  await page.cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.ok(Math.abs((await frame()).height - held.height - 40) < 2, 'the frame did not follow the finger')
  await shot('09-stylet-cadre')
  await click('Valider')
  await until(() => page.evaluate('data.courses[0].academy.exercises.find(item => item.id === "tp").cuts?.length === 1'), 'the frame was not kept')
  await until(() => page.evaluate('document.querySelector(".pen-picture canvas")?.width > 1000'), 'the picture was not drawn again')
  // The app to write in, among those of this phone: its settings stand in for one.
  await click('Copier et ouvrir mon app')
  await sees('Dans quelle app écris-tu ?')
  await page.evaluate('(() => { const list = document.querySelector(\'select[aria-label="App"]\'); if (list.options.length < 3) throw new Error("few apps: " + list.options.length); list.value = "com.android.settings"; if (!list.value) throw new Error("app not listed") })()')
  await click('Choisir', '[...document.querySelectorAll("dialog")].at(-1)')
  await until(() => onTop().includes('com.android.settings'), 'the chosen app did not open')
  const [copied] = shell('ls', `/data/data/${id}/cache/stylet`).trim().split('\n')
  assert.match(execFileSync('adb', ['exec-out', 'cat', `/data/data/${id}/cache/stylet/${copied}`], { encoding: 'latin1', maxBuffer: 64 << 20 }), /^.PNG/, 'the copied file is no picture')
  back()
  await until(() => onTop().includes(id), 'Blocus did not come back')
  await sees('Énoncé copié')
  // Pasted for real, through the system's clipboard.
  await page.evaluate(`(() => {
    const field = document.createElement('textarea')
    document.querySelector('dialog').append(field)
    field.addEventListener('paste', event => { window.pasted = [...event.clipboardData.items].map(item => item.type).join() })
    field.focus() })()`)
  assert.equal(await until(() => { shell('input', 'keyevent', 'KEYCODE_PASTE'); return page.evaluate('window.pasted') }, 'nothing was pasted'), 'image/png')
  await page.evaluate('document.querySelector("dialog").close(); true')

  step('a series of exercises in one PDF')
  await goTo('#/academy/ESSAI1', 'Exercices au stylet')
  await click('Exercices au stylet')
  await page.evaluate(`(() => { const list = document.querySelector('dialog select'); list.value = [...list.options].find(option => option.text.startsWith('Tous les')).value; list.dispatchEvent(new Event('change')) })()`)
  await click('Créer le PDF')
  await sees('PDF prêt : 2 énoncés, 2 pages. 1 avec le texte de la fiche.')
  await shot('09-stylet-serie')
  await click('Enregistrer sur l’appareil')
  await tap('SAVE', () => /documentsui/i.test(onTop()))
  await sees('PDF enregistré.')
  assert.match(shell('cat /sdcard/Download/ESSAI1*.pdf /sdcard/Documents/ESSAI1*.pdf 2> /dev/null | head -c 8 || true'), /^%PDF-1/, 'the saved file is no PDF')
  await page.evaluate('document.querySelector("dialog").close(); true')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')

  step('the AI without a key: the share sheet')
  await click('Expliquer avec l’IA')
  await sees('Envoyer à mon IA')
  assert.equal(await page.evaluate('document.querySelector("dialog input[type=checkbox]").checked'), true, 'the course file is not offered')
  await shot('10-ia-sans-cle')
  await click('Envoyer à mon IA')
  await sees('Quelle est ton app d’IA ?')
  await click('Choisir', lastDialog)
  await until(() => /ChooserActivity|intentresolver/i.test(onTop()), 'the share sheet did not open')
  await wait(4000)
  await shot('11-partage')
  back()
  await until(() => onTop().includes(id), 'Blocus did not come back')
  back()

  step('the chosen AI app, in one press')
  // Gmail stands in for it: it takes a text with a PDF.
  await page.evaluate(`mobile.ai.app = { id: 'com.google.android.gm', label: 'Gmail' }; render(); true`)
  await click('Expliquer avec l’IA')
  await until(() => onTop().includes('com.google.android.gm'), 'the AI app did not open')
  assert.match(shell('dumpsys', 'activity', 'activities'), /act=android\.intent\.action\.SEND typ=application\/pdf[^\n]*pkg=com\.google\.android\.gm[^\n]*clip=/, 'the course file did not go along')
  shell('am', 'force-stop', 'com.google.android.gm')
  shell('am', 'start', '-n', `${id}/.MainActivity`)
  // On a tablet, Android takes a moment to give Blocus the whole screen back.
  await wait(3000)
  await click('Gmail : nouvelle conversation')
  await sees('Gmail : même conversation')
  await page.evaluate(`mobile.ai.app = { id: 'com.android.settings', label: 'Réglages' }; true`)
  // On a tablet, Android closes the split screen of an app that was killed (above) late, at times over the one just opened.
  const again = async () => {
    await click('Expliquer avec l’IA')
    await until(() => onTop().includes('com.android.settings'), 'not opened').catch(() => {})
    await wait(2000)
    return onTop().includes('com.android.settings')
  }
  assert.ok(await again() || await again(), 'the open conversation did not come back')
  back()
  await until(() => onTop().includes(id), 'Blocus did not come back')
  await until(() => page.evaluate('document.hasFocus()'), 'Blocus has no focus')
  assert.match(await page.evaluate('mobile.pasteText()'), /Un arbre/, 'the question was not copied')
  await page.evaluate(`mobile.ai.app = { id: '', label: 'aucune' }; mobile.ai.follow = false; render(); true`)

  step('a handwritten copy, shared by the notes app')
  await page.evaluate(`localStorage.setItem('blocus-dernier-exercice', JSON.stringify({ code: 'ESSAI1', ids: ['tp'] })); true`)
  shareWithBlocus('copie.pdf', 'application/pdf', exercises())
  await sees('1 fichier reçu')
  await click('Corriger ma copie', 'document.querySelector("dialog")')
  await sees('Ton verdict')
  assert.match(await page.evaluate('document.querySelector(\'select[aria-label="Exercice"]\').selectedOptions[0].text'), /^TP 1/, 'the exercise sent last is not the one proposed')
  await shot('11-correction')
  await click('Faire corriger par mon IA')
  await click('Envoyer à mon IA')
  await until(() => /ChooserActivity|intentresolver/i.test(onTop()), 'the copy was not shared')
  const sent = execFileSync('adb', ['exec-out', 'cat', `/data/data/${id}/cache/partage/ma-copie.pdf`], { encoding: 'latin1', maxBuffer: 64 << 20 })
  assert.equal(sent.match(/\/Type\/Page\//g)?.length, 2, 'the PDF must hold the statement, then the copy')
  back()
  await until(() => onTop().includes(id), 'Blocus did not come back')
  await page.evaluate(`${lastDialog}.close(); true`)
  await until(() => page.evaluate('document.hasFocus()'), 'Blocus has no focus')
  await page.evaluate(`mobile.copyText('Première erreur : un sommet oublié.')`)
  await click('Coller la réponse')
  await until(() => page.evaluate('document.querySelector("dialog textarea").value.includes("sommet oublié")'), 'the answer was not pasted')
  await click('À refaire', 'document.querySelector("dialog")')
  await saved()
  await goTo('#/academy/ESSAI1/erreurs', 'un sommet oublié')

  step('what other apps share, Blocus closed')
  kill()
  shareWithBlocus('copie.png', 'image/png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }))
  await launch()
  await sees('Ton verdict')
  await page.evaluate('document.querySelector("dialog").close(); true')
  // Taken once: a restart does not show it again.
  kill()
  await launch()
  assert.equal(await page.evaluate('document.querySelector("dialog")'), null, 'a shared file came back')
  shareWithBlocus('fiches.json', 'application/json', JSON.stringify({ concepts: [{ id: 'cycle', title: 'Cycle partagé', summary: 'Un chemin fermé.' }], exercises: [] }))
  await until(() => page.evaluate(`data.courses[0].academy.concepts.some(item => item.title === 'Cycle partagé')`), 'the shared sheets were not added')
  // The computer's planner, with work done there meanwhile: both stay.
  const other = JSON.parse(desktopExport())
  other.data.courses[0].academyState.ex = { status: 'compris', interval: 2, next: '2099-01-02', seen: '2026-01-03', first: '2026-01-03' }
  shareWithBlocus('blocus-pc.json', 'application/json', JSON.stringify(other))
  await sees('Que faire de ce fichier ?')
  await shot('11-fusion')
  await click('Fusionner', 'document.querySelector("dialog")')
  await sees('Réunis :')
  await saved()
  assert.deepEqual(await page.evaluate(`(() => { const [course] = data.courses; return [Object.keys(course.academyState).sort().join(), course.errors.length, course.academy.concepts.length] })()`), ['arbre,ex,tp', 1, 2], 'the merge lost something')

  step('sheets from the course files, by the AI app')
  await goTo('#/cours/ESSAI1', 'Ajouter un fichier')
  await give('.section-head input[type=file]', 'resume.txt', Buffer.from('Un arbre est un graphe connexe sans cycle. '.repeat(4)))
  await until(() => files().includes('resume.txt'), 'the text file was not added')
  await goTo('#/academy/ESSAI1/ajouter', 'Préparer le cours avec l’IA')
  await until(() => page.evaluate(`(() => { const box = [...document.querySelectorAll('.check-list label')].find(item => item.textContent.includes('arbres.pdf'))?.querySelector('input'); box?.click(); return Boolean(box) })()`), 'the course file is not in the list')
  await click('Envoyer à mon IA (1 fichier)')
  await sees('Joindre les fichiers du cours')
  assert.match(await page.evaluate('document.querySelector("dialog textarea").value'), /Fichiers joints[^\n]*Chapitre 1\/arbres\.pdf/)
  await page.evaluate('document.querySelector("dialog").close(); true')
  await page.evaluate(`mobile.copyText('Voici :\\n\`\`\`json\\n{"concepts": [{"title": "Forêt collée", "summary": "Sans cycle."}], "exercises": []}\\n\`\`\`')`)
  await click('Coller la réponse')
  await until(() => page.evaluate(`data.courses[0].academy.concepts.some(item => item.title === 'Forêt collée')`), 'the pasted sheets were not added')
  // The next file waits on the same page, and an answer without any sheet moves on just the same.
  await click('Envoyer à mon IA (resume.txt)')
  await sees('Joindre les fichiers du cours')
  const next = await page.evaluate(`JSON.parse(localStorage.getItem('blocus-fichiers-demandes')).files[0].path`)
  assert.match(next, /resume\.txt$/)
  await page.evaluate('document.querySelector("dialog").close(); true')
  await page.evaluate(`mobile.copyText('{"concepts": [], "exercises": []}')`)
  await click('Coller la réponse')
  await until(() => page.evaluate(`Boolean(data.courses[0].noSheet[${JSON.stringify(next)}]?.length)`), 'an empty answer was refused')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')

  step('a diagram cut out of the slides')
  await click('Modifier')
  await sees('Prendre une photo')
  await click('Découper dans un PDF du cours')
  await until(() => page.evaluate(`document.querySelector('.cut-frame.current')?.offsetWidth > 0`), 'no frame on the page')
  await shot('12-decoupe')
  await click('Valider')
  await until(() => page.evaluate(`document.querySelector('dialog img')?.naturalWidth > 0`), 'the piece of the page is not shown')
  await click('Ajouter', 'document.querySelector("dialog")')
  await until(() => page.evaluate(`/\\(Images\\/arbres [0-9a-f]{6}\\.png\\)/.test(document.querySelector('.picture-field textarea').value)`), 'the diagram is not in the sheet')

  step('the camera')
  await click('Prendre une photo')
  await until(() => /camera/i.test(onTop()), 'the camera did not open')
  await wait(4000)
  await shot('12-camera')
  shell('am', 'force-stop', onTop().match(/([\w.]+)\/[\w.]+/)?.[1] ?? 'none')
  await launch()

  step('a key the real service refuses')
  const key = `sk-ant-essai-${'0'.repeat(32)}`
  await goTo('#/reglages', 'Intelligence artificielle')
  assert.ok(!(await text()).includes('ne peut pas être lue'), 'no key yet, but an error about it')
  await fill('input[type="password"]', key)
  await click('Enregistrer la clé')
  await sees('Clé enregistrée sur cet appareil.')
  await page.evaluate('document.querySelector(\'input[type="password"]\') === null && document.querySelectorAll("h2")[1].scrollIntoView(); true')
  await shot('13-cle')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')
  // The emulator's network, not the app, may fail for a moment.
  for (let attempt = 1; ; attempt++) {
    await click('Expliquer avec l’IA')
    const answer = await until(() => page.evaluate('document.querySelector(".ai-msg.error")?.textContent ?? ""'), 'no answer about the key', 40)
    if (answer.includes('Clé API refusée')) break
    console.log(`  attempt ${attempt}: ${answer}`)
    if (attempt === 4) throw new Error('the service never answered')
    await page.evaluate('document.querySelector(\'[aria-label="Fermer la réponse"]\').click(); true')
    await wait(5000)
  }
  await shot('14-cle-refusee')

  step('an answer in the page, from a stand-in')
  await new Promise(done => fake.listen(8443, done))
  const sites = await startSites({ folder: certificates, code: 'ESSAI1', port: 8444 })
  kill()
  shell(`echo '_ --ignore-certificate-errors --host-resolver-rules="MAP api.anthropic.com:443 10.0.2.2:8443, MAP api.github.com:443 10.0.2.2:8443, MAP partage.example:443 10.0.2.2:8444, MAP ecole.example:443 10.0.2.2:8444"' > /data/local/tmp/webview-command-line; chmod 644 /data/local/tmp/webview-command-line`)
  await launch()
  await sees('Blocus 99.0.0 est disponible')
  await page.evaluate('document.querySelector("#update-note .icon-btn").click(); true')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Expliquer avec l’IA')
  await click('Expliquer avec l’IA')
  await sees('Un arbre de')
  assert.ok(await page.evaluate('Boolean(document.querySelector(".ai-msg.pending"))'), 'the answer did not come piece by piece')
  await until(() => page.evaluate('Boolean(document.querySelector(".ai-msg.answer:not(.pending) a.cite"))'), 'the answer has no link to the page')
  await page.evaluate('document.querySelector(".ai-panel").scrollIntoView(); true')
  await shot('15-reponse')
  assert.equal(asked.length, 1)
  assert.equal(asked[0].headers['x-api-key'], key, 'the key was not kept over a restart')
  assert.equal(asked[0].body.model, 'claude-sonnet-5-6')
  assert.ok(!('tools' in asked[0].body))
  assert.match(asked[0].body.messages[0].content, /<cours fichier="Chapitre 1\/arbres\.pdf">[\s\S]*\[page 2\][\s\S]*6 sommets/, 'the slides\' text did not go along')

  step('past exams, from a site with a login')
  sites.byEmail = true
  await goTo('#/reglages', 'Anciens examens et documents partagés')
  await page.evaluate(`[...document.querySelectorAll('section')].find(item => item.textContent.startsWith('Anciens examens')).querySelector('.btn').click(); true`)
  await fill('input[placeholder="https://…"]', 'https://partage.example')
  await saved()
  await goTo('#/cours/ESSAI1', 'Tout télécharger')
  await click('Tout télécharger')
  // The native bar over the site: its button is not in the page.
  // uiautomator lists the bar even while the page covers it: the order of the views tells which one is in front.
  const siteInFront = () => { const views = shell('dumpsys', 'activity', id); return views.indexOf('SitePanel{') > views.indexOf('CapacitorWebView{') }
  // Only a text comes back.
  const inSite = script => page.evaluate(`window.capacitorExports.registerPlugin('Natif').evaluate({ script: ${JSON.stringify(script)} }).then(answer => answer?.value ?? null)`)
  // A page with a login by email is the one to log in on: its link to the school's login is not followed.
  await until(() => siteInFront() && boxOf('Terminé'), 'the login page did not come up')
  assert.equal(await inSite('location.pathname'), '/', 'the login by email was skipped')
  back()
  await sees('Connecte-toi sur partage.example')
  // Without one, straight to the school's login.
  sites.byEmail = false
  await inSite('location.reload()')
  await until(async () => await inSite('document.readyState === "complete" && !document.querySelector("input") ? "ready" : ""'), 'the page was not loaded again')
  await click('Tout télécharger')
  await until(() => siteInFront() && boxOf('Terminé'), 'the login page did not come up')
  assert.equal(await inSite('location.pathname'), '/login/ecole', 'the page shown is not the one to log in on')
  await shot('16-connexion')
  back()
  await sees('Connecte-toi sur partage.example')
  await click('Tout télécharger')
  await until(siteInFront, 'the login page did not come up again')
  sites.login()
  await tap('Terminé', siteInFront)
  await sees('1 nouveau fichier trouvé en ligne')
  await sees('Examens plus anciens ou sans année dans le titre · 2')
  await shot('17-examens')
  // The one of 2012 is already on the phone under another name.
  await page.evaluate(`window.blocusMobile.addFiles(data.courses[0], [new File(['%PDF-1.4 2'], 'deja.pdf')]).then(() => {
    [...document.querySelectorAll('.check-list label')].find(item => item.textContent.includes('juin 2012')).querySelector('input').click(); return true })`)
  await click('Ajouter la sélection et télécharger')
  await until(() => page.evaluate(`data.courses[0].files.some(file => file.title === 'Examen juin 2012' && file.path === 'deja.pdf')`), 'the exam already there was not recognised')
  await until(() => files().includes(`ESSAI1/Anciens examens/Examen janvier ${recent}.pdf`), 'the exam was not downloaded')
  assert.equal(shell('cat', `'/data/data/${id}/files/blocus/ESSAI1/Anciens examens/Examen janvier ${recent}.pdf'`), '%PDF-1.4 1')

  step('Moodle, with its own login')
  await goTo('#/reglages', 'Importer mes cours depuis Moodle')
  await fill('input[name="platform"]', 'https://ecole.example')
  await click('Lister mes cours')
  await sees('Arbres & graphes')
  await click('Ajouter la sélection')
  await sees('Tout télécharger')
  await click('Tout télécharger')
  await sees('2 nouveaux fichiers trouvés en ligne')
  await click('Ajouter la sélection et télécharger')
  await until(() => files().includes('ARBRES/Semaine 1/slides 1.pdf') && files().includes('ARBRES/Semaine 1_Exercices_S1/tp1.pdf'), 'the Moodle files were not downloaded')

  step('the key is nowhere in clear')
  assert.equal(spawnSync('adb', ['shell', `grep -rl ${key} /data/data/${id} /sdcard/Android/data/${id} 2>/dev/null`], { encoding: 'utf8' }).stdout.trim(), '', 'the key is written in clear')
  assert.ok(!adb('logcat', '-d').includes(key), 'the key is in the log')
  await goTo('#/reglages', 'Supprimer la clé')
  await click('Supprimer la clé')
  await sees('Enregistrer la clé')

  step('export')
  await click('Exporter')
  await until(() => /ChooserActivity|intentresolver/i.test(onTop()), 'the export was not shared')
  await wait(3000)
  const [exported] = shell('ls', `/data/data/${id}/cache/partage`).trim().split('\n')
  const content = JSON.parse(shell('cat', `/data/data/${id}/cache/partage/${exported}`))
  assert.ok(content.images.ESSAI1['schemas/arbre.svg'] && content.data.courses[0].academyState.arbre.status === 'compris', 'the export is incomplete')
  await shot('18-export')
  back()

  step('dark, lying down, big text')
  shell('cmd', 'uimode', 'night', 'yes')
  await until(() => page.evaluate('matchMedia("(prefers-color-scheme: dark)").matches'), 'the page did not turn dark')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Arbre')
  await page.evaluate('scrollTo(0, 0); true')
  await shot('19-sombre')
  await goTo('#/calendrier', 'Lun.')
  await shot('20-calendrier')
  shell('settings', 'put', 'system', 'accelerometer_rotation', '0')
  shell('settings', 'put', 'system', 'user_rotation', '1')
  await wait(1500)
  await shot('21-paysage')
  shell('settings', 'put', 'system', 'user_rotation', '0')
  await until(() => page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'the page is wider than the screen')
  shell('cmd', 'uimode', 'night', 'no')

  // The screen of an 11-inch tablet: upright, on its side, then two halves of it. The app stays open all along.
  for (const [name, size, columns] of [['debout', '1600x2560', 1], ['couchee', '2560x1600', 2], ['demi-largeur', '1270x1600', 1], ['demi-hauteur', '1600x1270', 1]]) {
    step(`tablet: ${name}`)
    shell('wm', 'size', size)
    shell('wm', 'density', '340')
    const width = Math.round(Number(size.split('x')[0]) / (340 / 160))
    await until(() => page.evaluate(`Math.abs(innerWidth - ${width}) < 4`), 'the page did not take the new size')
    for (const [hash, wanted] of [['#/aujourdhui', 'Prochain examen'], ['#/calendrier', 'Lun.'], ['#/cours/ESSAI1', 'Tout télécharger'], ['#/reglages', 'Général'], ['#/academy/ESSAI1/notion/arbre', 'Un arbre à cinq sommets']]) {
      await goTo(hash, wanted)
      await until(() => page.evaluate('document.documentElement.scrollWidth <= innerWidth'), `${hash} is wider than the screen`)
      // Half the height of a tablet is not a keyboard: the menu stays.
      await until(() => page.evaluate('document.querySelector("#views").checkVisibility()'), `no menu on ${hash}`)
      if (hash.startsWith('#/cours')) await shot(`22-tablette-${name}-cours`)
    }
    assert.equal(await page.evaluate('document.querySelector(".nav-toggle") ? 1 : 2'), columns, 'the list of sheets did not follow the size')
    await page.evaluate('scrollTo(0, 0); true')
    await shot(`22-tablette-${name}-fiche`)
    await page.evaluate('document.querySelector(".sources a").click(); true')
    await until(() => page.evaluate('Boolean(document.querySelector(\'.viewer .page[data-page="2"][data-drawn]\'))'), 'page 2 is not drawn')
    await until(() => page.evaluate('document.querySelector(\'.viewer .page[data-page="2"]\').offsetHeight <= innerHeight'), 'a slide is taller than the screen')
    await shot(`22-tablette-${name}-pdf`)
    await click('Fermer')
  }
  // One press puts the other app beside Blocus. On a tablet only: Android did not do it on a phone told to be as large as one.
  shell('wm', 'size', '2560x1600')
  await goTo('#/academy/ESSAI1/notion/arbre', 'Un arbre à cinq sommets')
  const [short] = shell('wm', 'size').match(/Physical size: (\d+)x(\d+)/).slice(1).map(Number).sort((a, b) => a - b)
  if (short / (Number(shell('wm', 'density').match(/Physical density: (\d+)/)[1]) / 160) >= 600) {
    await page.evaluate(`mobile.ai.app = { id: 'com.android.settings', label: 'Réglages' }; mobile.ai.open()`)
    await until(() => page.evaluate('innerWidth < 700'), 'the AI app did not open beside Blocus')
    await shot('23-cote-a-cote')
    shell('am', 'force-stop', 'com.android.settings')
    await until(() => page.evaluate('innerWidth > 1000'), 'Blocus did not get the whole screen back')
  } else console.log('  this is a phone: the split screen is not checked')
  shell('wm', 'size', '1600x2560')
  await page.evaluate(`mobile.ai.app = { id: '', label: 'aucune' }; render(); true`)
  // Turned while a question is being typed: the list opens beside the sheet, the text stays.
  await fill('.ai-form input', 'Une question à moitié écrite')
  shell('wm', 'size', '2560x1600')
  await until(() => page.evaluate('!document.querySelector(".nav-toggle")'), 'the list of sheets did not open')
  assert.equal(await page.evaluate('document.querySelector(".ai-form input").value'), 'Une question à moitié écrite', 'turning the tablet loses what was typed')
  shell('wm', 'size', '1600x2560')
  await until(() => page.evaluate('Boolean(document.querySelector(".nav-toggle"))'), 'the list of sheets did not fold')
  // Turned while a slide is open: the same one stays in sight.
  await page.evaluate('document.querySelector(".sources a").click(); true')
  await sees('2 / 3')
  shell('wm', 'size', '2560x1600')
  await wait(2000)
  assert.ok((await text()).includes('2 / 3'), 'another page came up')
  await until(() => page.evaluate('(() => { const canvas = document.querySelector(\'.viewer .page[data-page="2"] canvas\'); return canvas && Math.abs(canvas.width / canvas.clientWidth - devicePixelRatio) < 0.2 })()'), 'the slide was not drawn again for its new size')
  await click('Fermer')

  step('kept the same as the computer')
  await goTo('#/reglages', 'Associer à mon ordinateur')
  await click('Associer à mon ordinateur')
  await sees('J’attends ton ordinateur')
  adb('forward', 'tcp:47636', 'tcp:47636')
  const computer = spawn(process.execPath, [join(import.meta.dirname, 'computer.mjs'), 'Du téléphone'], { stdio: ['ignore', 'pipe', 'inherit'] })
  let printed = ''
  computer.stdout.on('data', chunk => { process.stdout.write(chunk); printed += chunk })
  const finished = new Promise(done => computer.on('exit', done))
  await sees('Est-ce le même nombre')
  await shot('24-nombre')
  await until(() => printed.includes('number '), 'the computer shows no number')
  assert.equal(await page.evaluate('document.querySelector(".pair-code").textContent'), printed.match(/number (.+)/)[1], 'the two numbers differ')
  await click('Oui, le même')
  await until(() => page.evaluate(`mobile.present('DUPC', 'Cours 1/leçon.txt')`), 'the computer’s file did not come', 60)
  await goTo('#/academy/DUPC/notion/du-pc', 'Fiche du PC')
  await until(() => page.evaluate('document.querySelector("figure img")?.naturalWidth > 0'), 'the picture of the computer’s sheet is not shown')
  await page.evaluate(`update(() => findCourse('DUPC').tasks.push({ text: 'Du téléphone', date: '', done: false })); true`)
  assert.equal(await finished, 0, 'the computer did not get what was done here')
  await until(() => page.evaluate('!dirty() && document.querySelector("#save-state").textContent === "Synchronisé"'), 'nothing says that the computer has it all')
  await shot('24-synchronise')
  console.log('Android test OK')
} catch (error) {
  await shot('echec').catch(() => {})
  console.error(await text().catch(() => ''))
  console.error(shell('logcat', '-d', '-t', '150'))
  throw error
} finally {
  shell('wm', 'size', 'reset')
  shell('wm', 'density', 'reset')
  fake.close()
  fake.closeAllConnections()
}
process.exit(0)

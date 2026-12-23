// Blocus: serves the planner on 127.0.0.1, keeps the student's data and course files in one folder,
// and downloads platform files with the student's own logins.
// Usage: npm ci, then node app/server.mjs [--test]   (Node 22+; Chrome, Chromium, Edge or Brave for platform logins)
// The desktop app (app/desktop.mjs) runs this same server behind its own window.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, constants, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { connect, createServer as createTcpServer, isIP } from 'node:net'
import { homedir, networkInterfaces, tmpdir } from 'node:os'
import { basename, delimiter, dirname, extname, isAbsolute, join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { aiLimits, pageSizes, withExtracts } from './course-text.mjs'
import { enrolledCourses, fileKey, findFiles } from './sites.mjs'

// The executable carries the page; from the sources it sits next to this file.
const readPage = () => readFile(join(dirname(fileURLToPath(import.meta.url)), 'index.html'), 'utf8')
// A fixed port keeps the same page origin (and so the browser's storage) from one run to the next.
const port = Number(process.env.BLOCUS_PORT) || 47635
const host = `127.0.0.1:${port}`
const pageUrl = `http://${host}/`
const token = randomBytes(16).toString('hex')
// Its own folder (not « blocus »), so this app starts blank even next to an older copy of the planner.
// The desktop app sets BLOCUS_CONFIG_DIR to its own folder, where the window keeps its storage too.
const macSupport = join(homedir(), 'Library', 'Application Support')
const configDir = process.env.BLOCUS_CONFIG_DIR ?? (process.platform === 'win32'
  ? join(process.env.APPDATA ?? homedir(), 'blocus-app')
  : join(process.platform === 'darwin' ? macSupport : process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'blocus-app'))
const configPath = join(configDir, 'config.json')
// Logins to the platforms live in a browser profile of their own, never in the everyday browser.
const loginProfile = process.platform === 'win32'
  ? join(process.env.LOCALAPPDATA ?? homedir(), 'blocus', 'navigateur')
  : join(process.platform === 'darwin' ? macSupport : process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'blocus', 'navigateur')
// Only document-like files are ever written: a platform page must not be able to drop an executable.
const allowedExtensions = new Set(['.pdf', '.zip', '.ipynb', '.txt', '.md', '.py', '.csv', '.tex', '.json', '.svg', '.png', '.jpg',
  '.jpeg', '.gif', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.odp', '.ods', '.mp3', '.mp4', '.c', '.java', '.sql'])
const contentTypes = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.py': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8', '.tex': 'text/plain; charset=utf-8', '.ipynb': 'text/plain; charset=utf-8',
  '.json': 'text/plain; charset=utf-8', '.c': 'text/plain; charset=utf-8', '.java': 'text/plain; charset=utf-8', '.sql': 'text/plain; charset=utf-8' }
const signatures = { '.pdf': '%PDF-', '.zip': 'PK' }
// What a sheet can show, recognised by its content too: the name alone proves nothing.
const pictureTypes = { '.png': /^\x89PNG\r\n\x1a\n/, '.jpg': /^\xff\xd8\xff/, '.jpeg': /^\xff\xd8\xff/, '.gif': /^GIF8[79]a/, '.svg': /<svg[\s>]/i }
const pictureLimit = 12e6

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
class LoginError extends HttpError {
  constructor(message) { super(401, message) }
}

// ---------- Files and folders ----------

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw error
  }
}

// On Windows an antivirus or a sync tool (OneDrive, Dropbox…) can hold a file for a moment.
export async function patiently(action, pause = 50) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action()
    } catch (error) {
      if (attempt === 9 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
      await new Promise(done => setTimeout(done, attempt * pause))
    }
  }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true })
  // Flushed before it takes the old file's place: a power cut must not leave an empty blocus.json.
  await patiently(() => writeFile(path + '.tmp', JSON.stringify(value, null, 1), { flush: true }))
  await patiently(() => rename(path + '.tmp', path))
}

// Turns an untrusted name (from a platform, a manifest or an import) into one safe path segment.
export function safeName(name) {
  let clean = String(name ?? '').normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '')
  // Windows refuses these names whatever the extension, and the folder may be synced to a Windows PC.
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(clean)) clean = `_${clean}`
  const extension = extname(clean).length > 20 ? '' : extname(clean)
  let stem = clean.slice(0, Math.min(150, clean.length) - extension.length)
  // Linux allows 255 bytes, and a letter outside the Latin alphabet takes up to four.
  while (Buffer.byteLength(stem + extension) > 240) stem = stem.slice(0, -1)
  return stem.replace(/[\ud800-\udbff]$/, '') + extension || 'fichier'
}

// Where a manifest file is written: every segment sanitized, and the result must stay under base.
export function writeTarget(base, relativePath) {
  const path = resolve(base, ...String(relativePath).split('/').filter(Boolean).map(safeName))
  if (!path.startsWith(base + sep)) throw new HttpError(403, 'Chemin refusé')
  if (!allowedExtensions.has(extname(path).toLowerCase())) throw new HttpError(415, `Type de fichier refusé (${extname(path) || 'sans extension'})`)
  return path
}

// Where an existing local file is read: names are kept as they are on disk, but the path must stay under base.
export function readTarget(base, relativePath) {
  const path = resolve(base, String(relativePath))
  if (!path.startsWith(base + sep)) throw new HttpError(403, 'Chemin refusé')
  return path
}

// Damaged settings only cost choosing the folder again; they must not keep Blocus from starting.
let config = await readJson(configPath, {}).catch(() => null) ?? {}
const { version } = await readJson(fileURLToPath(new URL('../package.json', import.meta.url)), {})

async function rootFolder() {
  if (!config.root) return null
  return (await stat(config.root).then(info => info.isDirectory(), () => false)) ? config.root : null
}

async function requireRoot() {
  const root = await rootFolder()
  if (!root) throw new HttpError(409, 'Choisis d’abord ton dossier Blocus dans les réglages.')
  return root
}

const courseFolder = (root, code) => join(root, safeName(code))

async function readData(root) {
  const data = await readJson(join(root, 'blocus.json'), null).catch(error => {
    if (error instanceof SyntaxError) throw new HttpError(500, 'blocus.json est abîmé et n’a pas été touché. Remplace-le par la copie la plus récente du dossier .blocus-sauvegardes, puis relance Blocus.')
    if (['EPERM', 'EACCES'].includes(error.code)) throw new HttpError(500, `Ton système empêche Blocus de lire ${root}. Autorise-le dans les réglages de ton ordinateur, puis relance Blocus.`)
    throw error
  })
  return data && { ...data, rev: data.rev ?? 0 }
}

// A save must start from the version it replaces, so a tab left open cannot overwrite newer data.
export function revisionError(stored, header) {
  if (!stored) return null
  if (header == null) return new HttpError(428, 'Cette page est trop ancienne : recharge-la (F5) pour enregistrer.')
  if (header !== String(stored.rev ?? 0)) return new HttpError(412, 'Blocus a été modifié ailleurs (autre onglet ou autre PC) : recharge la page.')
  return null
}

// Hourly copies, the 30 newest kept: any bad save can be undone by hand. `now`: everything is about to be replaced.
async function backup(root, now) {
  const folder = join(root, '.blocus-sauvegardes')
  const names = (await readdir(folder).catch(() => [])).filter(name => /^blocus-.*\.json$/.test(name)).sort()
  const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replaceAll(':', '-')
  const newest = names.at(-1)
  if (!now && newest && (await stat(join(folder, newest))).mtimeMs > Date.now() - 3600_000) return
  await mkdir(folder, { recursive: true })
  // Not copyFile: on Windows and macOS the copy keeps the original's date, which made its age (above) wrong.
  if (!await readFile(join(root, 'blocus.json')).then(content => writeFile(join(folder, `blocus-${stamp}.json`), content)).then(() => true, () => false)) return
  for (const name of [...names, `blocus-${stamp}.json`].slice(0, -30)) await rm(join(folder, name), { force: true })
}

async function writeData(root, data, header, replacing = false) {
  const stored = await readData(root)
  const conflict = revisionError(stored, header)
  if (conflict) throw conflict
  if (stored) await backup(root, replacing)
  const rev = (stored?.rev ?? 0) + 1
  await writeJson(join(root, 'blocus.json'), { ...data, rev })
  return rev
}

// Writes a picture in the course's folder and returns the path it got: never over another file, and the same picture only once.
export async function savePicture(folder, path, content) {
  const wanted = writeTarget(folder, path)
  const type = extname(wanted)
  if (!pictureTypes[type.toLowerCase()]?.test(content.subarray(0, type.toLowerCase() === '.svg' ? 65536 : 16).toString('latin1'))) {
    throw new HttpError(415, 'Image refusée : il faut un fichier PNG, JPEG, GIF ou SVG.')
  }
  const same = file => readFile(file).then(existing => existing.equals(content), () => false)
  // An imported sheet may point to a hidden folder, whose name writeTarget changes.
  if (await same(readTarget(folder, path))) return path
  // Back from another device, where that folder lost its dot: the picture is still in the hidden one.
  if (/^\w/.test(path) && await same(readTarget(folder, `.${path}`))) return `.${path}`
  // Parentheses would end the picture's path in a sheet's text.
  const base = join(folder, wanted.slice(folder.length + 1, -type.length).replace(/[()[\]]/g, '_'))
  await mkdir(dirname(wanted), { recursive: true })
  for (let n = 1; ; n++) {
    const target = `${base}${n > 1 ? `-${n}` : ''}${type}`
    const written = await writeFile(target, content, { flag: 'wx' }).then(() => true, error => { if (error.code !== 'EEXIST') throw error })
    if (written || await same(target)) return target.slice(folder.length + 1).split(sep).join('/')
  }
}

async function listFiles(folder, prefix = '') {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  const files = []
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name.endsWith('.part')) continue
    const path = prefix + entry.name
    if (entry.isDirectory()) files.push(...await listFiles(join(folder, entry.name), path + '/'))
    else if (entry.isFile()) {
      // Gone since the folder was read (a sync tool at work): the others still count.
      const info = await stat(join(folder, entry.name)).catch(() => null)
      if (info) files.push({ path, size: info.size })
    }
  }
  return files
}

// Set by the desktop app (app/desktop.mjs): its native folder window, and how to quit.
// `private`: the page, which holds the session token, is only served to the app's own window (it sends the token first).
// `loginCall`: runs a DevTools command in a login window of the app, for those who have no Chrome.
export const desktop = { chooseFolder: null, quit: () => process.exit(0), private: false, loginCall: null }
export const stopAI = () => aiJob?.kill('SIGTERM')

// ---------- Login browser ----------

function transport(input, output) {
  let buffer = ''
  let id = 0
  const pending = new Map()
  const failAll = error => {
    for (const call of pending.values()) { clearTimeout(call.timer); call.reject(error) }
    pending.clear()
  }
  input.setEncoding('utf8')
  input.on('data', chunk => {
    buffer += chunk
    const messages = buffer.split('\0')
    buffer = messages.pop()
    for (const payload of messages) {
      const message = JSON.parse(payload)
      const call = pending.get(message.id)
      if (!call) continue
      pending.delete(message.id)
      clearTimeout(call.timer)
      if (message.error) call.reject(new Error(message.error.message))
      else call.resolve(message.result)
    }
  })
  const closed = () => failAll(new HttpError(503, 'La fenêtre de connexion s’est fermée : réessaie pour la rouvrir.'))
  input.on('error', closed)
  input.on('close', closed)
  output.on('error', closed)
  return (method, params = {}, sessionId, timeout = 90_000) => new Promise((resolve, reject) => {
    const callId = ++id
    const timer = setTimeout(() => {
      pending.delete(callId)
      reject(new HttpError(503, 'La fenêtre de connexion ne répond plus : réessaie.'))
    }, timeout)
    pending.set(callId, { resolve, reject, timer })
    output.write(JSON.stringify({ id: callId, method, params, sessionId }) + '\0')
  })
}

function browserCommands() {
  if (process.env.CHROME) return [process.env.CHROME]
  const env = process.env
  const windows = [
    [env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'],
    [env['PROGRAMFILES(X86)'], 'Google/Chrome/Application/chrome.exe'],
    [env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'],
    [env['PROGRAMFILES(X86)'], 'Microsoft/Edge/Application/msedge.exe'],
    [env.PROGRAMFILES, 'Microsoft/Edge/Application/msedge.exe'],
    [env.PROGRAMFILES, 'BraveSoftware/Brave-Browser/Application/brave.exe'],
  ].filter(([base]) => base).map(([base, path]) => join(base, path))
  return {
    linux: ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser', 'brave-browser', 'brave', 'microsoft-edge-stable'],
    darwin: ['/Applications', join(homedir(), 'Applications')].flatMap(folder =>
      ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].map(name => `${folder}/${name}.app/Contents/MacOS/${name}`)),
    win32: windows,
  }[process.platform] ?? []
}

let browser = null

// The login browser starts only when a platform needs it, with its own profile so logins stay out of the everyday browser.
// Two requests at once share one start.
let starting = null
const loginBrowser = startUrl => browser ?? (starting ??= startBrowser(startUrl).finally(() => { starting = null }))

async function startBrowser(startUrl) {
  for (const candidate of browserCommands()) {
    const command = isAbsolute(candidate) ? candidate : await findCommand(candidate)
    if (!command) continue
    // A snap browser (Ubuntu's Chromium) may not write to hidden folders of the home folder: its profile goes in its own.
    const profile = command.startsWith('/snap/bin/') ? join(homedir(), 'snap', basename(command), 'common', 'blocus-navigateur') : loginProfile
    await mkdir(profile, { recursive: true, mode: 0o700 })
    const child = spawn(command, ['--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, startUrl],
      { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] })
    let errors = ''
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000) })
    const started = await new Promise(done => {
      child.once('spawn', () => done(true))
      child.once('error', () => done(false))
    })
    if (!started) continue
    const startedAt = Date.now()
    const session = { call: transport(child.stdio[4], child.stdio[3]), attached: new Map(), opened: new Set([new URL(startUrl).hostname]) }
    child.once('exit', () => {
      if (browser === session) browser = null
      if (Date.now() - startedAt < 10_000) console.error(`Le navigateur de connexion s’est arrêté au démarrage (${command}) :\n${errors}`)
    })
    // A browser can start and then die at once (sandbox, profile refused): only one that answers is kept, else try the next.
    const ready = await Promise.race([session.call('Browser.getVersion').then(() => true, () => false), new Promise(done => child.once('exit', () => done(false)))])
    if (!ready) { child.kill(); continue }
    browser = session
    return session
  }
  if (!desktop.loginCall) throw new HttpError(503, 'Il faut Chrome, Chromium, Edge ou Brave pour se connecter aux plateformes (ou CHROME=/chemin/vers/le/navigateur).')
  await desktop.loginCall('Target.createTarget', { url: startUrl })
  return browser = { call: desktop.loginCall, attached: new Map(), opened: new Set([new URL(startUrl).hostname]) }
}

const loginRequest = hostname => new LoginError(`Connecte-toi sur ${hostname} dans la fenêtre ouverte par Blocus, puis réessaie.`)

// The student's tab on that site, opened at this address if there is none yet.
async function platformTab(startUrl) {
  const session = await loginBrowser(startUrl)
  const { hostname, origin } = new URL(startUrl)
  let target
  for (let attempt = 0; !target; attempt++) {
    const { targetInfos } = await session.call('Target.getTargets')
    target = targetInfos.find(info => info.type === 'page' && URL.canParse(info.url) && new URL(info.url).hostname === hostname)
    if (target) break
    // On a Mac the browser keeps running once its windows are closed: with no page left, open one again.
    if (!session.opened.has(hostname) || !targetInfos.some(info => info.type === 'page')) {
      session.opened.add(hostname)
      await session.call('Target.createTarget', { url: startUrl })
    }
    // Sent to a login page on another site, or still loading.
    if (attempt === 16) throw loginRequest(hostname)
    await new Promise(done => setTimeout(done, 500))
  }
  session.opened.delete(hostname)
  if (!session.attached.has(target.targetId)) {
    const { sessionId } = await session.call('Target.attachToTarget', { targetId: target.targetId, flatten: true })
    const { frameTree } = await session.call('Page.getFrameTree', {}, sessionId)
    session.attached.set(target.targetId, { sessionId, frameId: frameTree.frame.id })
  }
  return { call: session.call, origin, ...session.attached.get(target.targetId) }
}

async function inTab(tab, source, ...args) {
  // A tab that just opened is still on about:blank, and one sent to the login page is on another origin.
  for (let attempt = 0; ; attempt++) {
    // Between two pages there is nothing to ask yet: Chrome answers with an error.
    const { result } = await tab.call('Runtime.evaluate', { expression: 'document.readyState === "complete" && location.origin', returnByValue: true }, tab.sessionId)
      .catch(error => { if (/execution context/i.test(error.message)) return { result: {} }; throw error })
    if (result.value === tab.origin) break
    if (attempt === 40) throw loginRequest(new URL(tab.origin).hostname)
    await new Promise(done => setTimeout(done, 500))
  }
  const { result, exceptionDetails } = await tab.call('Runtime.evaluate', {
    expression: `(${source})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
  }, tab.sessionId)
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'Erreur dans la page de la plateforme')
  if (result.value?.login) throw loginRequest(new URL(tab.origin).hostname)
  return result.value
}

// fetch() says « fetch failed » or « terminated » whatever the reason.
const unreachable = error => { throw error instanceof HttpError ? error : new HttpError(502, 'Le site ne répond pas. Vérifie ta connexion internet, puis réessaie.') }

// What app/sites.mjs needs from a computer.
const web = {
  safeName, allowed: allowedExtensions,
  read: async href => {
    const response = await fetch(href, { signal: AbortSignal.timeout(30_000) }).catch(unreachable)
    return { status: response.status, url: response.url, html: await response.text().catch(unreachable) }
  },
  open: async href => {
    const tab = await platformTab(href)
    return (action, ...args) => inTab(tab, action, ...args)
  },
}

// A file behind a login goes through the logged-in tab: Moodle's, and those found there (`login`). Others are fetched directly.
const needsLogin = url => /\/pluginfile\.php\/|\/mod\/[a-z]+\/view\.php|\/webservice\//.test(url.pathname)

async function* platformBytes(url, page) {
  const tab = await platformTab(page)
  const { resource } = await tab.call('Network.loadNetworkResource', {
    frameId: tab.frameId, url: url.href, options: { disableCache: false, includeCredentials: true },
    // Answers once the whole file is there: a recorded lecture on a slow connection takes a while.
  }, tab.sessionId, 1800_000)
  const type = Object.entries(resource.headers ?? {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1]
  const usable = resource.stream && resource.success && !type?.includes('text/html')
  if (resource.stream && !usable) await tab.call('IO.close', { handle: resource.stream }, tab.sessionId)
  if (resource.httpStatusCode === 404) throw new HttpError(404, 'Fichier introuvable : il a peut-être été remplacé sur la plateforme.')
  if (!usable) throw new LoginError(`Connecte-toi sur ${url.hostname} dans la fenêtre ouverte par Blocus (et vérifie ton inscription au cours), puis réessaie.`)
  try {
    for (;;) {
      const part = await tab.call('IO.read', { handle: resource.stream, size: 262144 }, tab.sessionId)
      if (part.data) yield Buffer.from(part.data, part.base64Encoded ? 'base64' : 'utf8')
      if (part.eof) break
    }
  } finally {
    await tab.call('IO.close', { handle: resource.stream }, tab.sessionId).catch(() => {})
  }
}

async function* publicBytes(url) {
  // A big file takes the time it takes: only a silence is an error.
  const silence = new AbortController()
  const timer = setTimeout(() => silence.abort(), 60_000)
  try {
    const response = await fetch(url, { signal: silence.signal })
    if (!response.ok) throw new HttpError(response.status === 404 ? 404 : 502, `Réponse HTTP ${response.status}`)
    if (response.headers.get('content-type')?.includes('text/html')) throw new HttpError(502, 'Le lien ouvre une page au lieu du fichier')
    for await (const chunk of response.body) {
      timer.refresh()
      yield Buffer.from(chunk)
    }
  } catch (error) {
    unreachable(error)
  } finally {
    clearTimeout(timer)
  }
}

async function* bytes(file) {
  if (file.text) {
    yield Buffer.from(file.text, 'utf8')
    return
  }
  const candidates = [file.url]
  // A Moodle file re-uploaded by the teacher gets a new address; its activity link always points to the latest one.
  const source = URL.canParse(file.source) ? new URL(file.source) : null
  if (source?.pathname.endsWith('/mod/resource/view.php') && !file.url?.includes('redirect=1')) {
    source.searchParams.set('redirect', '1')
    candidates.push(source.href)
  }
  for (const [index, candidate] of candidates.entries()) {
    if (!URL.canParse(candidate)) continue
    const url = new URL(candidate)
    if (url.protocol !== 'https:') throw new HttpError(400, 'Lien de téléchargement non HTTPS')
    try {
      const page = needsLogin(url) ? `${url.origin}/my/` : file.login && (source?.origin === url.origin ? source.href : url.origin)
      yield* page ? platformBytes(url, page) : publicBytes(url)
      return
    } catch (error) {
      if (error.status !== 404 || index === candidates.length - 1) throw error
    }
  }
  throw new HttpError(422, 'Pas de lien direct : ouvre la source.')
}

async function sameFile(folder, wanted) {
  const content = await readFile(wanted)
  for (const { path, size } of await listFiles(folder)) {
    if (size === content.length && content.equals(await readFile(join(folder, path)))) return path
  }
}

async function saveFile(root, code, file) {
  const target = writeTarget(courseFolder(root, code), file.path)
  const existing = await stat(target).catch(() => null)
  if (existing?.size) return { state: 'kept' }
  await mkdir(dirname(target), { recursive: true })
  const part = target + '.part'
  const chunks = bytes(file)
  try {
    const first = await chunks.next()
    if (first.done || !first.value.length) throw new HttpError(502, 'Fichier vide')
    const signature = signatures[extname(target).toLowerCase()]
    if (signature && !first.value.subarray(0, signature.length).equals(Buffer.from(signature))) {
      throw new HttpError(502, `Le fichier reçu n’est pas un ${extname(target).slice(1).toUpperCase()}`)
    }
    await pipeline(Readable.from((async function* () { yield first.value; yield* chunks })()), createWriteStream(part))
    // Students often share what the course already gave, under another name: the copy at hand is enough.
    const twin = file.login && await sameFile(courseFolder(root, code), part)
    if (twin) {
      await rm(part)
      return { state: 'kept', path: twin }
    }
    await patiently(() => rename(part, target))
    return { state: 'saved' }
  } catch (error) {
    await chunks.return?.()
    await rm(part, { force: true })
    throw error
  }
}

// ---------- HTTP server ----------

async function readBytes(request, limit) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'Requête trop grosse')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function readBody(request, limit = 20e6) {
  const content = await readBytes(request, limit)
  try {
    return JSON.parse(content.toString('utf8'))
  } catch {
    throw new HttpError(400, 'JSON invalide')
  }
}

async function courseOf(root, code) {
  const data = await readData(root)
  const course = data?.courses?.find(item => item.code === code)
  if (!course) throw new HttpError(404, 'Cours inconnu : enregistre d’abord tes changements.')
  return course
}

const json = (response, value) => response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(value))

const routes = {
  'GET /api/etat': async () => ({ root: await rootFolder() }),
  // The page's « Quitter »: a launch from the file manager has no terminal to close.
  'POST /api/quitter': async () => {
    setTimeout(desktop.quit, 300)
    return { ok: true }
  },
  'GET /api/ia': aiStatus,
  'GET /api/donnees': async () => readData(await requireRoot()),
  'PUT /api/donnees': async request => {
    const data = await readBody(request)
    if (!data || typeof data !== 'object' || !Array.isArray(data.courses)) throw new HttpError(400, 'Données invalides')
    // Limit: two saves landing in the same instant could both pass the check; one browser tab saves one at a time.
    return { ok: true, rev: await writeData(await requireRoot(), data, request.headers['x-blocus-rev'], request.headers['x-blocus-remplace'] === '1') }
  },
  'POST /api/dossier': async request => {
    const { path } = await readBody(request)
    let chosen = path
    if (!chosen) {
      if (!desktop.chooseFolder) throw new HttpError(501, 'Indique le chemin complet du dossier.')
      chosen = await desktop.chooseFolder(await rootFolder() ?? homedir())
      if (!chosen) return { cancelled: true }
    }
    chosen = resolve(String(chosen))
    if (!await stat(chosen).then(info => info.isDirectory(), () => false)) throw new HttpError(400, 'Ce dossier n’existe pas.')
    config = { ...config, root: chosen }
    await writeJson(configPath, config)
    return { root: chosen }
  },
  'GET /api/fichiers': async (request, url) => {
    const root = await requireRoot()
    return listFiles(courseFolder(root, url.searchParams.get('code') ?? ''))
  },
  // The body is the picture itself.
  'POST /api/image': async (request, url) => {
    const folder = courseFolder(await requireRoot(), url.searchParams.get('code') ?? '')
    return { path: await savePicture(folder, url.searchParams.get('path') ?? '', await readBytes(request, pictureLimit)) }
  },
  // A course file from the student's other device. Never over a file that is there.
  'POST /api/ranger': async (request, url) => {
    const path = url.searchParams.get('path') ?? ''
    // Under the same name as there, whatever this app would have called it: the sheets give it.
    const target = readTarget(courseFolder(await requireRoot(), url.searchParams.get('code') ?? ''), path)
    if (!allowedExtensions.has(extname(target).toLowerCase()) || (process.platform === 'win32' && /[<>:"|?*]/.test(path))) throw new HttpError(415, 'Type ou nom de fichier refusé')
    const content = await readBytes(request, 101e6)
    await mkdir(dirname(target), { recursive: true })
    // In two steps: a copy cut short must not pass for the file.
    const part = `${target}.part`
    try {
      await writeFile(part, content)
      await access(target).then(() => {}, () => rename(part, target))
    } finally { await rm(part, { force: true }) }
    return { ok: true }
  },
  'POST /api/presents': async request => {
    const { code, paths } = await readBody(request)
    const folder = courseFolder(await requireRoot(), code)
    const there = []
    for (const path of Array.isArray(paths) ? paths : []) if (await Promise.resolve().then(() => stat(readTarget(folder, path))).then(info => info.isFile(), () => false)) there.push(path)
    return { paths: there }
  },
  'GET /api/voisins': async (request, url) => ({ addresses: await (url.searchParams.has('seul') ? neighboursNow : neighbours)() }),
  'POST /api/telecharger': async request => {
    const { code, path } = await readBody(request)
    const root = await requireRoot()
    const file = (await courseOf(root, code)).files?.find(item => item.path === path)
    if (!file) throw new HttpError(404, 'Fichier inconnu')
    return saveFile(root, code, file)
  },
  // Opens the course folder, or the folder of one file, so the student can drag it into an AI chat.
  'POST /api/montrer': async request => {
    const { code, path } = await readBody(request)
    const folder = courseFolder(await requireRoot(), code ?? '')
    const target = path ? readTarget(folder, path) : folder
    if (!await stat(target).catch(() => null)) throw new HttpError(404, path ? 'Fichier absent' : 'Aucun fichier téléchargé pour ce cours.')
    // Limit: on Linux the folder opens without the file selected (no portable way to select it).
    const [command, args] = process.platform === 'win32' ? ['explorer', path ? [`/select,${target}`] : [target]]
      : process.platform === 'darwin' ? ['open', path ? ['-R', target] : [target]]
        : ['xdg-open', [path ? dirname(target) : target]]
    spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
    return { ok: true }
  },
  // A course's folder carries its code: it follows when the code changes, unless the new name is already taken.
  'POST /api/renommer': async request => {
    const { from, to } = await readBody(request)
    const root = await requireRoot()
    const [source, target] = [courseFolder(root, from), courseFolder(root, to)]
    const [old, taken] = await Promise.all([source, target].map(path => stat(path).catch(() => null)))
    if (!old || source === target) return { ok: true }
    // Same folder under both names: only the case changes, on a disk that ignores it.
    if (taken && taken.ino !== old.ino) throw new HttpError(409, `Le dossier ${basename(target)} existe déjà : les fichiers du cours restent dans ${basename(source)}.`)
    await rename(source, target)
    return { ok: true }
  },
  // How long each page of these files is, for the page to cut what the AI cannot take at once.
  'POST /api/longueurs': async request => {
    const { code, paths } = await readBody(request)
    const files = []
    for (const path of (Array.isArray(paths) ? paths : []).slice(0, 200)) files.push({ path, sizes: await pageSizes(String(path), extractsOf(String(code ?? ''))) })
    return { files }
  },
  'POST /api/chercher': async request => {
    const { code } = await readBody(request)
    const root = await requireRoot()
    const local = (await listFiles(courseFolder(root, code))).map(file => file.path)
    return findFiles(await courseOf(root, code), web, { sites: (await readData(root)).settings?.sites, local })
  },
  'POST /api/mes-cours': async request => {
    const { url } = await readBody(request)
    if (!URL.canParse(url) || new URL(url).protocol !== 'https:') throw new HttpError(400, 'Adresse de plateforme invalide')
    const origin = new URL(url).origin
    const result = await enrolledCourses(web, origin)
    if (result.error) throw new HttpError(502, result.error)
    return result.courses
  },
}

// The course file a /api/fichier address points to, checked like any read.
export const localFile = async url => readTarget(courseFolder(await requireRoot(), url.searchParams.get('code') ?? ''), url.searchParams.get('path') ?? '')
// Shown by the browser itself (PDF, picture, text); anything else is a download.
export const viewable = url => Boolean(contentTypes[extname(url.searchParams.get('path') ?? '').toLowerCase()])

async function sendLocal(url, response) {
  const path = await localFile(url)
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) throw new HttpError(404, 'Fichier absent : lance « Tout télécharger » sur ce cours.')
  const extension = extname(path).toLowerCase()
  response.writeHead(200, {
    'content-type': contentTypes[extension] ?? 'application/octet-stream', 'content-length': info.size, 'x-content-type-options': 'nosniff',
    // An SVG can carry script: keep it from running on the planning's origin. Unknown types are downloaded, never rendered.
    ...(extension === '.svg' && { 'content-security-policy': 'sandbox' }),
    ...(!contentTypes[extension] && { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(path.split(sep).pop())}` }),
  })
  await pipeline(createReadStream(path), response)
}

// ---------- AI through the student's own AI command line ----------
// Course files and shared sheets are untrusted text: the CLI runs with no tools, no MCP and no user config, in an
// empty folder, so a planted instruction can only change the words of an answer. The prompt goes on stdin.
export const aiTools = {
  claude: {
    label: 'Claude', command: 'claude', models: ['sonnet', 'opus', 'haiku'],
    args: ({ system, model }) => ['-p', '--safe-mode', '--tools', '', '--strict-mcp-config', '--no-session-persistence',
      '--output-format', 'stream-json', '--include-partial-messages', '--verbose', '--system-prompt', system, ...(model ? ['--model', model] : [])],
    input: ({ prompt }) => prompt,
    read(event, state) {
      if (event.type === 'stream_event' && event.event?.delta?.type === 'text_delta') { state.streamed = true; return { text: event.event.delta.text } }
      // Without partial messages, the whole answer comes at once.
      if (event.type === 'assistant' && !state.streamed) return { text: (event.message?.content ?? []).filter(part => part.type === 'text').map(part => part.text).join('') }
      if (event.type === 'result' && event.is_error) return { error: String(event.result || event.subtype || 'Claude a renvoyé une erreur.') }
      return null
    },
  },
  codex: {
    label: 'Codex', command: 'codex', models: [],
    // A read-only sandbox still lets a shell read the whole disk: the course text is untrusted, so every tool goes
    // (checked with codex-cli 0.179: it can no longer read a file or search the web). An unknown flag fails closed.
    args: ({ model }) => ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules',
      ...['shell_tool', 'code_mode_host', 'apps', 'browser_use', 'browser_use_external', 'in_app_browser', 'computer_use', 'image_generation',
        'plugins', 'multi_agent', 'goals', 'hooks'].flatMap(feature => ['--disable', feature]), '-c', 'web_search="disabled"',
      '--color', 'never', '--json', ...(model ? ['-m', model] : []), '-'],
    // codex exec has no system prompt option: the rules lead the input.
    input: ({ system, prompt }) => `${system}\n\n---\n\n${prompt}`,
    read(event) {
      // Commentary (« Je vais lire… ») is the agent talking to itself, not the answer.
      if (event.type === 'item.completed' && event.item?.type === 'agent_message' && event.item.phase !== 'commentary') return { text: event.item.text }
      if (event.type === 'turn.failed' || event.type === 'error') return { error: String(event.error?.message ?? event.message ?? 'Codex a renvoyé une erreur.') }
      return null
    },
  },
}

// A launch from the file manager may not get the shell's PATH (never on a Mac): also look where the usual installers
// put these tools, Homebrew and MacPorts included.
const toolFolders = () => [...new Set([...(process.env.PATH ?? '').split(delimiter).filter(Boolean), join(homedir(), '.local', 'bin'),
  ...(process.platform === 'win32' ? [] : [join(homedir(), '.npm-global', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin', '/usr/bin'])])]
// The npm versions of claude and codex start with « env node »: they need those folders too, and the one they are in.
const toolEnv = command => ({ ...process.env, PATH: [dirname(command), ...toolFolders()].join(delimiter) })

async function findCommand(name) {
  // On Windows only .exe is accepted: a .cmd shim would need a shell, which this route never uses.
  const extensions = process.platform === 'win32' ? ['.exe'] : ['']
  for (const folder of toolFolders()) {
    for (const extension of extensions) {
      const path = join(folder, name + extension)
      if (await access(path, constants.X_OK).then(() => true, () => false)) return path
    }
  }
  return null
}

let aiJob = null

// PDF.js: the same reader as on the phones, nothing to install.
let pdfjs = null
const openPdf = async data => {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.min.mjs').then(module => {
    module.GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs')
    return module
  })
  return (await pdfjs).getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise
}
// `read` refuses a path out of the course's folder; a file that is not there only gives no text.
const extractsOf = (code, root = requireRoot) => ({ openPdf, Refusal: HttpError, read: async path => {
  const target = readTarget(courseFolder(await root(), code), path)
  return readFile(target).catch(() => null)
} })

async function aiStatus() {
  const tools = []
  for (const [id, tool] of Object.entries(aiTools)) if (await findCommand(tool.command)) tools.push({ id, label: tool.label, models: tool.models })
  return { tools }
}

// Streams the answer as JSON lines: {text} pieces, then {done} or {error}.
async function askAI(request, response) {
  const body = await readBody(request, aiLimits.prompt * 4)
  const tool = aiTools[body.tool]
  if (!tool) throw new HttpError(400, 'Outil d’IA inconnu')
  const command = await findCommand(tool.command)
  if (!command) throw new HttpError(404, `${tool.label} n’est pas installé sur ce PC.`)
  const model = typeof body.model === 'string' && /^[\w.:-]{0,60}$/.test(body.model) ? body.model : ''
  const system = String(body.system ?? '').slice(0, 8000)
  if (!String(body.prompt ?? '').trim()) throw new HttpError(400, 'Question vide')
  if (aiJob) throw new HttpError(409, 'Une réponse de l’IA est déjà en cours : attends-la ou arrête-la.')
  // Taken before the files are read, so that a second question cannot slip in meanwhile.
  aiJob = { kill() {} }
  try {
    await answer({ body, tool, command, model, system, response })
  } finally {
    aiJob = null
  }
}

async function answer({ body, tool, command, model, system, response }) {
  const { prompt, notice } = await withExtracts(body, extractsOf(String(body.code ?? '')))
  const folder = await mkdtemp(join(tmpdir(), 'blocus-ia-'))
  // Stopped while the files were being read: « close » has already fired, nothing would stop the AI any more.
  if (response.destroyed) return rm(folder, { recursive: true, force: true })
  const child = spawn(command, tool.args({ system, model }), { cwd: folder, env: toolEnv(command), stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  aiJob = child
  response.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  const send = value => { if (!response.writableEnded) response.write(JSON.stringify(value) + '\n') }
  if (notice) send({ notice })
  let failed = null
  let stderr = ''
  const timer = setTimeout(() => { failed = 'L’IA a mis trop de temps à répondre.'; child.kill('SIGTERM') }, body.long ? aiLimits.long : aiLimits.quick)
  // The tab closed or the student pressed Stop: nothing should keep running.
  response.on('close', () => { if (child.exitCode === null) child.kill('SIGTERM') })
  child.stdin.on('error', () => {})
  child.stdin.end(tool.input({ system, prompt }))
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2000) })
  const state = {}
  const lines = createInterface({ input: child.stdout })
  lines.on('line', line => {
    let event
    try { event = JSON.parse(line) } catch { return }
    const piece = tool.read(event, state)
    if (piece?.text) send({ text: piece.text })
    if (piece?.error) failed = piece.error
  })
  const code = await new Promise(done => {
    child.once('error', error => { failed = error.message; done(-1) })
    child.once('close', done)
  })
  clearTimeout(timer)
  rm(folder, { recursive: true, force: true }).catch(() => {})
  if (!failed && code !== 0) failed = stderr.trim().split('\n').at(-1) || `${tool.label} s’est arrêté (code ${code}).`
  send(failed ? { error: failed } : { done: true })
  response.end()
}

// Only the page's own scripts run: whatever an imported planner holds, it stays text.
const pagePolicy = html => ["default-src 'none'",
  `script-src ${[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`).join(' ')}`,
  "style-src 'unsafe-inline'", "img-src 'self' data: blob:", "connect-src 'self'", "form-action 'none'", "base-uri 'none'", "frame-ancestors 'none'"].join('; ')

// ---------- The student's phone or tablet, on the same network ----------

// The computer calls and the other device answers, so that no firewall of the computer has to be opened. The page seals the
// messages (« Another device » in index.html): what goes through here cannot be read, and nothing of this server can be
// reached from the network. A message: its length on 4 bytes, then its bytes; one question and one answer per connection.
const devicePort = 47636
const deviceLimit = 32e6

export function callDevice(address, message) {
  return new Promise((done, fail) => {
    const socket = connect({ host: address, port: devicePort })
    const chunks = []
    let size = 0
    const gone = text => { socket.destroy(); fail(new HttpError(504, text)) }
    // Short to find out that nobody is there, then long enough to merge a large planner.
    socket.setTimeout(2500, () => gone('L’autre appareil ne répond pas.'))
    socket.once('connect', () => {
      socket.setTimeout(60_000)
      const length = Buffer.alloc(4)
      length.writeUInt32BE(message.length)
      socket.write(length)
      socket.write(message)
    })
    socket.on('data', chunk => {
      chunks.push(chunk)
      size += chunk.length
      if (size > deviceLimit) gone('Réponse trop grosse')
    })
    // Refused: the device is awake at that address, but nothing listens there.
    socket.once('error', error => { socket.destroy(); fail(new HttpError(error.code === 'ECONNREFUSED' ? 503 : 504, 'L’autre appareil ne répond pas.')) })
    socket.once('close', () => {
      const answer = Buffer.concat(chunks)
      if (answer.length < 4 || answer.length !== 4 + answer.readUInt32BE(0)) return fail(new HttpError(502, 'L’autre appareil a refusé.'))
      done(answer.subarray(4))
    })
  })
}

// This computer's addresses on its local networks.
function ownAddresses() {
  const virtual = /^(docker|br-|veth|virbr|vmnet|vboxnet|tailscale|zt|wg|tun|tap|utun|bridge|llw|awdl)|vethernet|virtualbox|vmware/i
  return Object.entries(networkInterfaces()).filter(([name]) => !virtual.test(name)).flatMap(([, addresses]) => addresses)
    .filter(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')).map(item => item.address)
}
// Those of its neighbours that listen on Blocus's port: when the student asks, and by itself when a paired device is no longer
// where it was (`neighboursNow`).
export async function neighbours() {
  const mine = ownAddresses()
  const candidates = [...new Set(mine.map(address => address.replace(/\d+$/, '')))].slice(0, 4)
    .flatMap(network => Array.from({ length: 254 }, (_, index) => network + (index + 1))).filter(address => !mine.includes(address))
  const found = []
  const next = async () => {
    for (let address; (address = candidates.shift());) {
      const open = await new Promise(done => {
        const socket = connect({ host: address, port: devicePort })
        const end = value => { socket.destroy(); done(value) }
        // Longer than the second that a system waits before it sends a lost packet again.
        socket.setTimeout(1500, () => end(false))
        socket.once('connect', () => end(true))
        socket.once('error', () => end(false))
      })
      if (open) found.push(address)
    }
  }
  await Promise.all(Array.from({ length: 254 }, next))
  return found
}

// The last look around. On the same network, the next one waits a minute (the other device joins a little later), then twice
// as long each time, up to an hour: a campus network does not like a computer that knocks at every door again and again.
let around = { from: '', at: 0, wait: 0, found: [] }
function neighboursNow() {
  const from = ownAddresses().join()
  const same = around.from === from
  if (!same || Date.now() - around.at > around.wait) around = { from, at: Date.now(), wait: same ? Math.min(around.wait * 2, 3600_000) : 60_000, found: neighbours() }
  return around.found
}

const server = createServer(async (request, response) => {
  const text = { 'content-type': 'text/plain; charset=utf-8' }
  try {
    // The Host check blocks DNS rebinding; the token keeps other pages and programs out of the API.
    if (request.headers.host !== host) throw new HttpError(403, 'Hôte refusé')
    const url = new URL(request.url, pageUrl)
    if (request.method === 'GET' && url.pathname === '/') {
      if (desktop.private && request.headers['x-blocus'] !== token) throw new HttpError(403, 'Blocus s’utilise dans sa propre fenêtre.')
      const html = (await readPage()).replaceAll('\r\n', '\n').replace('</head>', `<script>window.token = '${token}'</script>\n</head>`)
      return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': pagePolicy(html) }).end(html)
    }
    // The page carries its own icon; browsers still ask for this one.
    if (url.pathname === '/favicon.ico') return response.writeHead(204).end()
    // Lets a second launch check that the program on this port is Blocus before sending the student there.
    if (request.method === 'GET' && url.pathname === '/api/qui') return json(response, { app: 'blocus', version })
    if ((request.headers['x-blocus'] ?? url.searchParams.get('t')) !== token) throw new HttpError(403, 'Session expirée : recharge la page.')
    if (request.method === 'GET' && url.pathname === '/api/fichier') return await sendLocal(url, response)
    if (request.method === 'POST' && url.pathname === '/api/ia') return await askAI(request, response)
    if (request.method === 'POST' && url.pathname === '/api/appareil') {
      const address = url.searchParams.get('adresse') ?? ''
      if (!isIP(address)) throw new HttpError(400, 'Adresse refusée : il faut des chiffres, comme 192.168.1.20.')
      const answer = await callDevice(address, await readBytes(request, deviceLimit))
      return response.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }).end(answer)
    }
    const route = routes[`${request.method} ${url.pathname}`]
    if (!route) throw new HttpError(404, 'Introuvable')
    json(response, await route(request, url))
  } catch (error) {
    if (response.headersSent) return response.destroy()
    if (!(error instanceof HttpError)) console.error(error)
    response.writeHead(error.status ?? 500, text).end(error.message)
  }
})

function openInDefaultBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]]
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => console.log(`Ouvre ${url} dans ton navigateur.`)).unref()
}

// Run directly (node app/server.mjs): tests or the browser version. Imported by app/desktop.mjs: nothing starts here.
const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain && process.argv[2] === '--test') {
  const { default: assert } = await import('node:assert/strict')
  const base = resolve(tmpdir(), 'blocus-base')
  assert.equal(writeTarget(base, '01 - Cours/a.pdf'), join(base, '01 - Cours', 'a.pdf'))
  assert.equal(writeTarget(base, '../../x.pdf'), join(base, 'fichier', 'fichier', 'x.pdf'))
  assert.throws(() => writeTarget(base, 'a/../../evil.exe'), /refusé/)
  assert.throws(() => writeTarget(base, 'notes.html'), /refusé/)
  assert.throws(() => readTarget(base, '../../etc/passwd'), /refusé/)
  assert.equal(safeName('C:\\evil/..'), 'C__evil_')
  assert.equal(safeName('CON.txt'), '_CON.txt')
  assert.equal(safeName('console.txt'), 'console.txt')
  assert.equal(safeName(`${'é'.repeat(100)}.pdf`), `${'é'.repeat(100)}.pdf`)
  assert.equal(safeName(`${'a'.repeat(300)}.pdf`), `${'a'.repeat(146)}.pdf`)
  for (const letter of ['é', '課', '📚']) assert.ok(Buffer.byteLength(safeName(`${letter.repeat(300)}.pdf`)) <= 240 && safeName(`${letter.repeat(300)}.pdf`).isWellFormed(), letter)
  assert.ok(safeName(`a.${'b'.repeat(400)}`).length <= 150)
  let refusals = 2
  assert.equal(await patiently(async () => { if (refusals--) throw Object.assign(new Error('held'), { code: 'EBUSY' }); return 'saved' }, 1), 'saved')
  await assert.rejects(patiently(async () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }) }, 1), /full/)
  assert.equal(fileKey('https://moodle.example.org/mod/resource/view.php?id=12&redirect=1'), 'moodle.example.org/resource/12')
  assert.equal(fileKey('https://h/pluginfile.php/1/mod_folder/content/0/comple%CC%81te%CC%81.pdf?forcedownload=1'), 'h/pluginfile.php/1/mod_folder/content/complété.pdf')
  assert.equal(fileKey('https://h/pluginfile.php/1/mod_folder/content/7/a/b.pdf'), fileKey('https://h/pluginfile.php/1/mod_folder/content/0/a/b.pdf'))
  // A launch from a desktop icon may come with a short PATH: the usual install folders are searched too.
  const fakeHome = await mkdtemp(join(tmpdir(), 'blocus-home-'))
  const fakeTool = join(fakeHome, '.local', 'bin', `blocus-fake-tool${process.platform === 'win32' ? '.exe' : ''}`)
  await mkdir(dirname(fakeTool), { recursive: true })
  await writeFile(fakeTool, '', { mode: 0o755 })
  const homeVariables = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE }
  process.env.HOME = process.env.USERPROFILE = fakeHome
  assert.equal(await findCommand('blocus-fake-tool'), fakeTool)
  for (const [name, value] of Object.entries(homeVariables)) value === undefined ? delete process.env[name] : process.env[name] = value
  await rm(fakeHome, { recursive: true, force: true })
  assert.equal(revisionError(null, undefined), null)
  assert.equal(revisionError({ rev: 4 }, '4'), null)
  assert.equal(revisionError({ rev: 0 }, '0'), null)
  assert.equal(revisionError({ rev: 4 }, '3')?.status, 412)
  assert.equal(revisionError({ rev: 4 }, undefined)?.status, 428)
  // The copy promised before everything is replaced holds the last save, even right after another copy.
  const saves = await mkdtemp(join(tmpdir(), 'blocus-saves-'))
  const copies = async () => Promise.all((await readdir(join(saves, '.blocus-sauvegardes')).catch(() => [])).sort().map(async name =>
    JSON.parse(await readFile(join(saves, '.blocus-sauvegardes', name), 'utf8')).title))
  await writeData(saves, { title: 'un' })
  await utimes(join(saves, 'blocus.json'), 0, 0)
  await writeData(saves, { title: 'deux' }, '1')
  await new Promise(done => setTimeout(done, 1100))
  await writeData(saves, { title: 'trois' }, '2')
  assert.deepEqual(await copies(), ['un'], 'one copy an hour, never overwritten by the next save')
  await writeData(saves, { title: 'vide' }, '3', true)
  assert.deepEqual(await copies(), ['un', 'trois'])
  await writeFile(join(saves, 'blocus.json'), '{"rev":')
  await assert.rejects(writeData(saves, { title: 'x' }, '4'), /abîmé/)
  assert.equal(await readFile(join(saves, 'blocus.json'), 'utf8'), '{"rev":', 'a damaged file must stay as it is')
  await rm(saves, { recursive: true, force: true })
  const pictures = await mkdtemp(join(tmpdir(), 'blocus-images (1)-'))
  const png = Buffer.from('\x89PNG\r\n\x1a\n un', 'latin1')
  const other = Buffer.from('\x89PNG\r\n\x1a\n deux', 'latin1')
  assert.equal(await savePicture(pictures, 'Images/a.png', png), 'Images/a.png')
  assert.equal(await savePicture(pictures, 'Images/a.png', png), 'Images/a.png', 'the same picture is kept once')
  assert.equal(await savePicture(pictures, 'Images/a.png', other), 'Images/a-2.png', 'another picture must not replace it')
  assert.deepEqual(await readFile(join(pictures, 'Images', 'a.png')), png)
  assert.equal(await savePicture(pictures, '.schemas/IMG (1)[x].svg', Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>')), 'schemas/IMG _1__x_.svg')
  await mkdir(join(pictures, '.cachées'))
  await writeFile(join(pictures, '.cachées', 'b.png'), png)
  assert.equal(await savePicture(pictures, 'cachées/b.png', png), '.cachées/b.png', 'a picture that comes back is not kept twice')
  assert.equal(await savePicture(pictures, 'cachées/b.png', other), 'cachées/b.png')
  await assert.rejects(savePicture(pictures, 'a.png', Buffer.from('<html>')), /refusée/)
  await assert.rejects(savePicture(pictures, 'a.pdf', Buffer.from('%PDF-')), /refusée/)
  await assert.rejects(savePicture(pictures, 'a.html', png), /refusé/)
  await assert.rejects(savePicture(pictures, '../../a.png', png), /Chemin refusé/)
  await rm(pictures, { recursive: true, force: true })
  const claudeState = {}
  assert.deepEqual(aiTools.claude.read({ type: 'stream_event', event: { delta: { type: 'text_delta', text: 'Bon' } } }, claudeState), { text: 'Bon' })
  assert.equal(aiTools.claude.read({ type: 'assistant', message: { content: [{ type: 'text', text: 'Bon' }] } }, claudeState), null)
  assert.deepEqual(aiTools.claude.read({ type: 'assistant', message: { content: [{ type: 'text', text: 'Tout' }] } }, {}), { text: 'Tout' })
  assert.match(aiTools.claude.read({ type: 'result', is_error: true, result: 'Not logged in' }, {}).error, /logged/)
  assert.deepEqual(aiTools.codex.read({ type: 'item.completed', item: { type: 'agent_message', text: 'Oui' } }), { text: 'Oui' })
  assert.equal(aiTools.codex.read({ type: 'item.completed', item: { type: 'agent_message', text: 'Je vais lire', phase: 'commentary' } }), null)
  assert.ok(aiTools.claude.args({ system: 'S', model: 'sonnet' }).includes('--safe-mode'))
  assert.ok(aiTools.codex.args({}).join(' ').includes('--disable shell_tool') && aiTools.codex.args({}).join(' ').includes('web_search="disabled"'))
  assert.ok(aiTools.claude.args({ system: 'S' }).join(' ').includes('--tools  --strict-mcp-config'))
  const sample = await mkdtemp(join(tmpdir(), 'blocus-test-'))
  await mkdir(join(sample, 'T1'), { recursive: true })
  await writeFile(join(sample, 'T1', 'a.txt'), 'Un graphe relie des sommets par des arêtes. '.repeat(4))
  await writeFile(join(sample, 'T1', 'b.txt'), '  \n ')
  const ask = (sources, strict) => withExtracts({ prompt: 'Q', sources, strict }, extractsOf('T1', () => sample))
  assert.deepEqual(await ask([]), { prompt: 'Q', notice: '' })
  assert.match((await ask([{ path: 'a.txt' }, { path: 'b.txt' }, { path: 'absent.txt' }])).prompt, /<cours fichier="a.txt">\nUn graphe/)
  await assert.rejects(ask([{ path: 'a.txt' }, { path: 'b.txt' }, { path: 'absent.txt' }], true), /lisible dans b\.txt, absent\.txt/)
  await assert.rejects(ask([{ path: '../../a.txt' }]), /Chemin refusé/)
  assert.match((await ask(Array.from({ length: 41 }, () => ({ path: 'a.txt' })))).notice, /une partie des pages/)
  await writeFile(join(sample, 'T1', 'long.txt'), '[page 1]\n' + 'x'.repeat(90_000) + '\n[page 2]\n' + 'y'.repeat(90_000))
  assert.match((await ask([{ path: 'long.txt' }])).notice, /« long\.txt » que jusqu’à la page 2/)
  await assert.rejects(ask([{ path: 'long.txt' }], true), /Trop de texte/)
  // A PDF: the cited page and its neighbours, or every page.
  const { slides } = await import('../mobile/tests/fixtures.mjs')
  await writeFile(join(sample, 'T1', 'slides.pdf'), slides())
  const cited = (await ask([{ path: 'slides.pdf', page: 1 }], true)).prompt
  assert.match(cited, /\[page 1\]\n[^[]*5 sommets[^[]*\[page 2\]\n[^[]*6 sommets/)
  assert.ok(!cited.includes('[page 3]'))
  assert.match((await ask([{ path: 'slides.pdf' }], true)).prompt, /\[page 3\]\n[^[]*7 sommets/)
  // Some pages only, and how long each one is.
  const some = (await ask([{ path: 'slides.pdf', from: 2, to: 3 }], true)).prompt
  assert.ok(!some.includes('[page 1]') && some.includes('[page 2]') && some.includes('[page 3]'))
  const sizes = await pageSizes('slides.pdf', extractsOf('T1', () => sample))
  assert.ok(sizes.length === 3 && sizes.every(size => size > 40))
  assert.deepEqual([(await pageSizes('a.txt', extractsOf('T1', () => sample))).length, await pageSizes('absent.pdf', extractsOf('T1', () => sample))], [1, []])
  await writeFile(join(sample, 'T1', 'faux.pdf'), 'Pas un PDF, mais une page assez longue pour passer pour du texte.')
  await assert.rejects(ask([{ path: 'faux.pdf' }], true), /lisible dans faux\.pdf/)
  await rm(sample, { recursive: true, force: true })
  // The other device: a long answer in pieces, one that is cut, a refusal, and nobody.
  const long = randomBytes(3_000_000)
  let behave = null
  const tablet = createTcpServer(socket => {
    const chunks = []
    socket.on('data', chunk => { chunks.push(chunk); const all = Buffer.concat(chunks); if (all.length > 4 && all.length === 4 + all.readUInt32BE(0)) behave(socket, all.subarray(4)) })
    socket.on('error', () => {})
  })
  await new Promise(done => tablet.listen(devicePort, '127.0.0.1', done))
  const framed = bytes => { const length = Buffer.alloc(4); length.writeUInt32BE(bytes.length); return Buffer.concat([length, bytes]) }
  behave = (socket, question) => { assert.deepEqual(question, long); socket.end(framed(Buffer.concat([question, Buffer.from('fin')]))) }
  assert.deepEqual(await callDevice('127.0.0.1', long), Buffer.concat([long, Buffer.from('fin')]))
  behave = socket => socket.end(framed(long).subarray(0, 1000))
  await assert.rejects(callDevice('127.0.0.1', Buffer.from('a')), error => error.status === 502)
  behave = socket => socket.end()
  await assert.rejects(callDevice('127.0.0.1', Buffer.from('a')), error => error.status === 502)
  await new Promise(done => tablet.close(done))
  await assert.rejects(callDevice('127.0.0.1', Buffer.from('a')), error => error.status === 503)
  assert.equal(neighboursNow(), neighboursNow(), 'the network is searched every time')
  console.log('Tests OK')
  process.exit(0)
}

// Resolves to true once listening, false when the port is already taken.
export const listen = () => new Promise((done, fail) => {
  server.once('listening', () => done(true))
  server.once('error', error => error.code === 'EADDRINUSE' ? done(false) : fail(error))
  server.listen(port, '127.0.0.1')
})
export const blocusRunning = () => fetch(`${pageUrl}api/qui`).then(response => response.json()).then(answer => answer?.app === 'blocus', () => false)
export { pageUrl, port, token }

if (isMain) {
  const openPage = !process.env.BLOCUS_NO_BROWSER
  if (!await listen()) {
    if (!await blocusRunning()) {
      console.error(`Le port ${port} est pris par un autre programme. Lance Blocus avec BLOCUS_PORT=un-autre-port.`)
      process.exit(1)
    }
    if (openPage) openInDefaultBrowser(pageUrl)
    console.log('Blocus tourne déjà : il s’ouvre dans ton navigateur.')
    setTimeout(() => process.exit(0), 500)
  } else {
    if (openPage) openInDefaultBrowser(pageUrl)
    console.log(`Blocus est ouvert dans ton navigateur : ${pageUrl}`)
    console.log('Laisse cette fenêtre ouverte pendant que tu révises. Pour arrêter : « Quitter » dans la page, ou Ctrl+C ici.')
  }
}

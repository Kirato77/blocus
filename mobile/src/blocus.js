// Blocus on a phone: answers the page's /api/* requests from the phone's own storage, as app/server.mjs does on a computer.
// Loaded before the page's script. Everything lives in the app's private folder: blocus/blocus.json, one folder per course.
(() => {
  const { registerPlugin, SystemBars } = window.capacitorExports
  const Filesystem = registerPlugin('Filesystem')
  const Share = registerPlugin('Share')
  const App = registerPlugin('App')
  // android/…/NatifPlugin.java and ios/…/NatifPlugin.swift: atomic writes, the API key, other apps' files, the student's sites.
  const Natif = registerPlugin('Natif')
  const network = window.fetch.bind(window)
  const ios = window.Capacitor.getPlatform() === 'ios'

  // The app's private folder on both systems; CACHE holds what is being shared.
  const PRIVATE = 'LIBRARY'
  const root = 'blocus'
  const saves = `${root}/.blocus-sauvegardes`

  class Failure extends Error {
    constructor(status, message) { super(message); this.status = status }
  }

  // ---------- Paths: same rules as safeName, writeTarget and readTarget in app/server.mjs (compared in test.mjs) ----------

  const allowedExtensions = new Set(['.pdf', '.zip', '.ipynb', '.txt', '.md', '.py', '.csv', '.tex', '.json', '.svg', '.png', '.jpg',
    '.jpeg', '.gif', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.odp', '.ods', '.mp3', '.mp4', '.c', '.java', '.sql'])
  const textExtensions = ['.txt', '.md', '.py', '.tex', '.csv', '.c', '.java', '.sql', '.ipynb', '.json']
  const extensionOf = name => name.split('/').pop().match(/.(\.[^.]*)$/)?.[1] ?? ''
  function safeName(name) {
    let clean = String(name ?? '').normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '')
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(clean)) clean = `_${clean}`
    const extension = extensionOf(clean).length > 20 ? '' : extensionOf(clean)
    let stem = clean.slice(0, Math.min(150, clean.length) - extension.length)
    while (new TextEncoder().encode(stem + extension).length > 240) stem = stem.slice(0, -1)
    return stem.replace(/[\ud800-\udbff]$/, '') + extension || 'fichier'
  }
  function writePath(path) {
    const clean = String(path).split('/').filter(Boolean).map(safeName).join('/')
    if (!clean) throw new Failure(403, 'Chemin refusé')
    if (!allowedExtensions.has(extensionOf(clean).toLowerCase())) throw new Failure(415, `Type de fichier refusé (${extensionOf(clean) || 'sans extension'})`)
    return clean
  }
  function readPath(path) {
    const parts = []
    for (const part of String(path).split('/')) {
      if (part === '..') { if (!parts.pop()) throw new Failure(403, 'Chemin refusé') }
      else if (part && part !== '.') parts.push(part)
    }
    if (!parts.length || String(path).startsWith('/')) throw new Failure(403, 'Chemin refusé')
    return parts.join('/')
  }
  const courseFolder = code => `${root}/${safeName(code)}`

  // ---------- Files ----------

  const info = (path, directory = PRIVATE) => Filesystem.stat({ path, directory }).catch(() => null)
  const readText = path => Filesystem.readFile({ path, directory: PRIVATE, encoding: 'utf8' }).then(({ data }) => data)
  const listFolder = path => Filesystem.readdir({ path, directory: PRIVATE }).then(({ files }) => files, () => [])
  // Set at the first request, before the page draws anything.
  let rootUri = null
  const uriOf = path => `${rootUri}/${path.slice(root.length + 1).split('/').map(encodeURIComponent).join('/')}`
  const urlOf = path => window.Capacitor.convertFileSrc(uriOf(path))
  const readBytes = async path => {
    const response = await network(urlOf(path))
    if (!response.ok) throw new Failure(404, 'Fichier absent de ton appareil.')
    return new Uint8Array(await response.arrayBuffer())
  }
  const base64 = blob => new Promise((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1))
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })
  // In pieces (a multiple of 3 bytes keeps base64 whole), under another name until it is complete.
  async function writeFile(path, blob, directory = PRIVATE) {
    const piece = 3 * 512 * 1024
    const part = `${path}.part`
    await Filesystem.writeFile({ path: part, directory, data: await base64(blob.slice(0, piece)), recursive: true })
    for (let start = piece; start < blob.size; start += piece) {
      await Filesystem.appendFile({ path: part, directory, data: await base64(blob.slice(start, start + piece)) })
    }
    await Filesystem.rename({ from: part, to: path, directory, toDirectory: directory })
  }

  // What blocus.json holds: null when there is none, undefined until it is read. This app is the only one to write it, and a
  // save made while the app leaves the screen must be a single call: the system can stop the page before a second one.
  let current
  const planner = `${root}/blocus.json`
  async function readData() {
    if (current === undefined) {
      const text = await info(planner) ? await readText(planner) : null
      try {
        current = text === null ? null : { text, data: JSON.parse(text) }
      } catch {
        throw new Failure(500, 'blocus.json est abîmé et n’a pas été touché. Restaure une copie de sauvegarde.')
      }
    }
    return current && { ...current.data, rev: current.data.rev ?? 0 }
  }
  async function replaceData(data) {
    const text = JSON.stringify(data, null, 1)
    await Natif.write({ path: planner, data: text })
    current = { text, data }
  }

  const backupNames = async () => (await listFolder(saves)).filter(file => /^blocus-.*\.json$/.test(file.name)).sort((a, b) => a.name < b.name ? -1 : 1)
  // Hourly copies, the 30 newest kept, as on a computer. `text`: what has just been replaced.
  let lastBackup = null
  async function backup(text, now) {
    if (!now && lastBackup > Date.now() - 3600_000) return
    const files = await backupNames()
    lastBackup = files.at(-1)?.mtime ?? 0
    if (!now && lastBackup > Date.now() - 3600_000) return
    const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replaceAll(':', '-')
    const name = `blocus-${stamp}.json`
    await Natif.write({ path: `${saves}/${name}`, data: text })
    lastBackup = Date.now()
    for (const old of [...files.map(file => file.name).filter(item => item !== name), name].slice(0, -30)) await Filesystem.deleteFile({ path: `${saves}/${old}`, directory: PRIVATE })
  }

  async function writeData(data, header, replacing) {
    const stored = await readData()
    if (stored && header == null) throw new Failure(428, 'Relance Blocus pour enregistrer.')
    if (stored && header !== String(stored.rev)) throw new Failure(412, 'Blocus a été modifié entre-temps : recharge la page.')
    const before = current?.text
    // Everything is about to be replaced: the copy the student was promised comes first, and must succeed.
    if (before && replacing) await backup(before, true)
    const rev = (stored?.rev ?? 0) + 1
    await replaceData({ ...data, rev })
    // A copy that fails (storage full) must not make a good save look failed.
    if (before && !replacing) await backup(before).catch(() => {})
    return rev
  }

  // Puts a copy back; what it replaces is copied first, even when damaged.
  async function restore(name) {
    const data = JSON.parse(await readText(`${saves}/${safeName(name)}`))
    const stored = await readData().catch(() => null)
    if (stored) await backup(current.text, true)
    else if (await info(planner)) await Natif.write({ path: `${saves}/abime.json`, data: await readText(planner) })
    await replaceData({ ...data, rev: Math.max(stored?.rev ?? 0, data.rev ?? 0) + 1 })
  }

  async function listFiles(folder, prefix = '') {
    const files = []
    for (const entry of await listFolder(folder)) {
      if (entry.name.startsWith('.') || entry.name.endsWith('.part')) continue
      if (entry.type === 'directory') files.push(...await listFiles(`${folder}/${entry.name}`, `${prefix}${entry.name}/`))
      else files.push({ path: prefix + entry.name, size: entry.size })
    }
    return files
  }

  const sameContent = async (file, blob) => {
    if ((await info(file))?.size !== blob.size) return false
    const [existing, content] = [await readBytes(file), new Uint8Array(await blob.arrayBuffer())]
    return existing.every((byte, index) => byte === content[index])
  }

  // Never over another file, and the same file only once. Returns the path it got.
  async function addFile(code, path, blob) {
    const folder = courseFolder(code)
    const same = file => sameContent(file, blob)
    const wanted = writePath(path)
    if (await same(`${folder}/${readPath(path)}`)) return path
    const extension = extensionOf(wanted)
    const base = wanted.slice(0, -extension.length)
    for (let n = 1; ; n++) {
      const name = `${base}${n > 1 ? `-${n}` : ''}${extension}`
      if (!await info(`${folder}/${name}`)) {
        await writeFile(`${folder}/${name}`, blob)
        return name
      }
      if (await same(`${folder}/${name}`)) return name
    }
  }

  const pictureTypes = { '.png': /^\x89PNG\r\n\x1a\n/, '.jpg': /^\xff\xd8\xff/, '.jpeg': /^\xff\xd8\xff/, '.gif': /^GIF8[79]a/, '.svg': /<svg[\s>]/i }
  async function savePicture(code, path, blob) {
    if (blob.size > 12e6) throw new Failure(413, 'Image trop lourde')
    const extension = extensionOf(writePath(path)).toLowerCase()
    const start = new Uint8Array(await blob.slice(0, extension === '.svg' ? 65536 : 16).arrayBuffer())
    if (!pictureTypes[extension]?.test(Array.from(start, byte => String.fromCharCode(byte)).join(''))) throw new Failure(415, 'Image refusée : il faut un fichier PNG, JPEG, GIF ou SVG.')
    return addFile(code, path.replace(/[()[\]]/g, '_'), blob)
  }

  // Files picked on the phone. One the course already lists, or that a sheet cites, goes where they expect it.
  // `choose(name, paths)`: asks which place is meant when several files of the course have this name.
  async function addFiles(course, files, choose = () => null) {
    const fold = text => text.normalize('NFC').toLowerCase()
    const expected = [...course.files, ...[...course.academy.concepts, ...course.academy.exercises].flatMap(item => item.sources)].map(file => file.path)
    const failures = []
    for (const file of files) {
      try {
        if (file.size > 100e6) throw new Failure(413, 'plus de 100 Mo')
        const known = [...new Set(expected.filter(path => fold(path.split('/').pop()) === fold(file.name)))]
        await addFile(course.code, (known.length > 1 ? await choose(file.name, known) : known[0]) ?? file.name, file)
      } catch (error) { failures.push(`${file.name} : ${error.message}`) }
    }
    return failures
  }

  // ---------- The student's sites: Moodle, shared documents, teachers' pages (app/sites.mjs) ----------

  // They open in a web view of their own, apart from this page and from its access to the phone. It stays behind the
  // page, and comes forward only for the student to log in.
  // iOS answers nothing at all when the script gives no text.
  const evaluate = script => Natif.evaluate({ script }).then(answer => answer?.value ?? null)
  const loginRequest = host => new Failure(401, `Connecte-toi sur ${host}, puis réessaie.`)

  // A page that never finishes loading must not hold back the next searches.
  const loadSite = url => {
    let timer
    const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('trop lent')), 45_000) })
    return Promise.race([Natif.site({ url }), late]).finally(() => clearTimeout(timer)).catch(error => { throw new Failure(502, `site inaccessible (${error.message})`) })
  }

  // Opens the site of this address, or stays on it, and returns run(fn, ...args): runs fn there and gives its value.
  async function openSite(href, limit = 90_000) {
    const { origin, host } = new URL(href)
    if (await evaluate('location.origin') !== origin) await loadSite(href)
    const attempt = async (action, args) => {
      // Sent to a login page on another site.
      if (await evaluate('location.origin') !== origin) return { login: true }
      const name = `blocus${crypto.randomUUID().replaceAll('-', '')}`
      await evaluate(`window.${name} = {}; (async () => (${action})(...${JSON.stringify(args)}))().then(value => { window.${name} = { done: true, value } }, error => { window.${name} = { done: true, error: String(error) } }); null`)
      for (const end = Date.now() + limit; ; await new Promise(done => setTimeout(done, 100))) {
        const answer = JSON.parse(await evaluate(`JSON.stringify(window.${name} ?? null)`) ?? 'null')
        if (!answer) throw new Failure(503, 'la page du site a changé pendant la lecture : réessaie.')
        if (!answer.done && Date.now() < end) continue
        await evaluate(`delete window.${name}; null`)
        if (!answer.done) throw new Failure(504, 'le site met trop de temps à répondre.')
        if (answer.error) throw new Failure(502, `erreur dans la page du site (${answer.error})`)
        return answer.value
      }
    }
    return async (action, ...args) => {
      const value = await attempt(action, args)
      if (!value?.login) return value
      // Straight to the login page, when this one only has a link to it. With a field for a password or a code by email, it is
      // one itself: the link would skip a way to log in, maybe the only one that works.
      const { loginLink } = await sites()
      const page = await evaluate(`document.querySelector('input[type=password], input[type=email]') ? null : [...document.querySelectorAll('a[href]')].find(link => link.protocol === 'https:' && ${loginLink}.test(link.getAttribute('href')))?.href ?? null`)
      if (page) await loadSite(page).catch(() => loadSite(href))
      await Natif.showSite({ host })
      if (await evaluate('location.origin') !== origin) await loadSite(href)
      const again = await attempt(action, args)
      if (again?.login) throw loginRequest(host)
      return again
    }
  }

  // What app/sites.mjs needs from a phone.
  const web = {
    safeName, allowed: allowedExtensions,
    // As a stranger sees it: without the student's cookies.
    async read(href) {
      await loadSite(href)
      const run = await openSite(await evaluate('location.href'))
      return run(async () => {
        const response = await fetch(location.href, { credentials: 'omit' }).catch(() => null)
        return response ? { status: response.status, url: response.url, html: await response.text() } : { status: 401, url: location.href, html: '' }
      })
    },
    open: openSite,
  }

  // One site at a time, since there is one web view; it is closed once nothing more is asked of it.
  let siteQueue = Promise.resolve()
  let idle = null
  const onSites = action => {
    const result = siteQueue.then(() => { clearTimeout(idle); return action() })
    siteQueue = result.catch(() => {}).then(() => { clearTimeout(idle); idle = setTimeout(() => Natif.closeSite(), 30_000) })
    return result
  }
  const sites = () => import(new URL('sites.js', document.baseURI))

  async function courseOf(code) {
    const data = await inTurn(readData)
    const course = data?.courses.find(item => item.code === code)
    if (!course) throw new Failure(404, 'Cours inconnu : enregistre d’abord tes changements.')
    return { course, settings: data.settings }
  }

  // Limit: a file that its site keeps on another address cannot be read from here, and is reported as such.
  async function siteBytes(href, page) {
    // A big file on a slow connection takes a while.
    const run = await openSite(page, 900_000)
    const { status, size } = await run(async href => {
      const response = await fetch(href, { credentials: 'include' }).catch(() => null)
      if (!response) return { status: 0 }
      if (response.headers.get('content-type')?.includes('text/html') || [401, 403].includes(response.status)) return { login: true }
      if (!response.ok) return { status: response.status }
      window.blocusFile = await response.blob()
      return { size: window.blocusFile.size }
    }, href)
    if (size === undefined) throw new Failure(status === 404 ? 404 : 502, status ? `réponse HTTP ${status}` : 'le site garde ce fichier ailleurs : ouvre-le dans ton navigateur, puis « Ajouter un fichier ».')
    if (size > 100e6) throw new Failure(413, 'plus de 100 Mo')
    const piece = 3 * 512 * 1024
    const parts = []
    for (let start = 0; start < size; start += piece) {
      const part = await run((start, end) => new Promise((done, fail) => {
        const reader = new FileReader()
        reader.onload = () => done(reader.result.slice(reader.result.indexOf(',') + 1))
        reader.onerror = () => fail(reader.error)
        reader.readAsDataURL(window.blocusFile.slice(start, end))
      }), start, start + piece)
      parts.push(Uint8Array.from(atob(part), letter => letter.charCodeAt(0)))
    }
    await evaluate('delete window.blocusFile; null')
    return new Blob(parts)
  }

  // Same order and same checks as saveFile in app/server.mjs.
  const signatures = { '.pdf': '%PDF-', '.zip': 'PK' }
  async function download(code, path) {
    const { course } = await courseOf(code)
    const file = course.files?.find(item => item.path === path)
    if (!file) throw new Failure(404, 'Fichier inconnu')
    const target = `${courseFolder(code)}/${writePath(path)}`
    if ((await info(target))?.size) return { state: 'kept' }
    let blob
    if (file.text) blob = new Blob([file.text])
    else {
      if (!URL.canParse(file.url)) throw new Failure(422, 'Pas de lien direct : ouvre la source.')
      const url = new URL(file.url)
      if (url.protocol !== 'https:') throw new Failure(400, 'Lien de téléchargement non HTTPS')
      const source = URL.canParse(file.source) && new URL(file.source).origin === url.origin ? new URL(file.source) : null
      const latest = source?.pathname.endsWith('/mod/resource/view.php') ? `${source.href.replace(/&redirect=1/, '')}&redirect=1` : null
      // Limit: the student is asked to log in even for a public file that became a page.
      const page = /\/(pluginfile|webservice|mod\/[a-z]+\/view)\b/.test(url.pathname) ? `${url.origin}/my/` : source?.href ?? url.origin
      blob = await siteBytes(url.href, page).catch(error => {
        if (error.status !== 404 || !latest || latest === url.href) throw error
        return siteBytes(latest, page)
      })
    }
    if (!blob.size) throw new Failure(502, 'Fichier vide')
    const signature = signatures[extensionOf(target).toLowerCase()]
    if (signature && await blob.slice(0, signature.length).text() !== signature) throw new Failure(502, `Le fichier reçu n’est pas un ${extensionOf(target).slice(1).toUpperCase()}`)
    if (file.login) {
      for (const { path: other, size } of await listFiles(courseFolder(code))) {
        if (size === blob.size && await sameContent(`${courseFolder(code)}/${other}`, blob)) return { state: 'kept', path: other }
      }
    }
    await writeFile(target, blob)
    return { state: 'saved' }
  }

  // ---------- Text of the course's files, for the AI ----------

  let pdfjs = null
  const openPdf = async data => {
    pdfjs ??= import(new URL('pdfjs/pdf.js', document.baseURI)).then(module => {
      module.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.js', document.baseURI).href
      return module
    }, error => { pdfjs = null; throw error })
    const folder = name => new URL(`pdfjs/${name}/`, document.baseURI).href
    return (await pdfjs).getDocument({ data, standardFontDataUrl: folder('standard_fonts'), wasmUrl: folder('wasm') }).promise
  }

  // Same rules as on a computer.
  const sharedText = () => import(new URL('course-text.js', document.baseURI))
  const extractsOf = code => ({ openPdf, Refusal: Failure, read: path => {
    const target = `${courseFolder(code)}/${readPath(path)}`
    return readBytes(target).catch(() => null)
  } })

  // ---------- AI with the student's own API key ----------
  // https://platform.claude.com/docs/en/api/messages : called straight from the page, which the API allows with the
  // « direct browser access » header. No tools are given: course files are untrusted text.

  const apiUrl = 'https://api.anthropic.com/v1/messages'
  const apiModels = { sonnet: 'claude-sonnet-5-6', opus: 'claude-opus-5-6', haiku: 'claude-haiku-5-5' }
  let hasKey = false
  let keyProblem = null
  let aiBusy = false

  // iOS answers nothing at all when there is no key.
  const readKey = async () => (await Natif.getKey())?.value ?? null
  const unsafe = error => new Failure(500, `Ton appareil n’a pas pu ranger la clé en lieu sûr (${ios ? 'trousseau iOS' : 'Android Keystore'} : ${error.message}). Elle n’est enregistrée nulle part.${ios ? ' Cela peut arriver dans LiveContainer.' : ''}`)
  async function saveKey(value) {
    const key = value.trim()
    if (!/^sk-ant-[\w-]{20,}$/.test(key)) throw new Failure(400, 'Une clé API Claude commence par « sk-ant- ».')
    try {
      await Natif.setKey({ value: key })
      if (await readKey() !== key) throw new Error('relecture impossible')
    } catch (error) {
      await Natif.removeKey().catch(() => {})
      hasKey = false
      throw unsafe(error)
    }
    hasKey = true
    keyProblem = null
  }
  async function removeKey() {
    await Natif.removeKey()
    hasKey = false
    keyProblem = null
  }

  async function aiStatus() {
    try { hasKey = Boolean(await readKey()) } catch (error) { hasKey = false; keyProblem = `La clé API ne peut pas être lue : ${error.message}` }
    return { tools: hasKey ? [{ id: 'claude', label: 'Claude', models: Object.keys(apiModels) }] : [] }
  }

  // https://platform.claude.com/docs/en/api/errors
  function apiError(status, error) {
    if (status === 401) return 'Clé API refusée. Vérifie-la dans Réglages → Intelligence artificielle (elle a peut-être été supprimée).'
    if (status === 402) return 'Plus de crédit API. Recharge ton compte sur platform.claude.com : ce crédit est séparé de ton abonnement Claude.'
    if (status === 403) return 'Ta clé API n’a pas le droit de faire cette demande.'
    if (status === 404) return 'Ce modèle n’est pas disponible avec ta clé : choisis-en un autre dans Réglages.'
    if (status === 413) return 'Demande trop longue pour l’IA : choisis moins de fichiers.'
    if (error?.details?.error_code === 'enforced_spend_limit_reached') return 'La limite de dépense mensuelle de ton compte API est atteinte.'
    if (status === 429) return 'Trop de demandes à la suite pour ta clé API : attends une minute, puis réessaie.'
    if (status >= 500) return 'Claude est saturé ou en panne : réessaie dans quelques minutes.'
    return `Claude a refusé la demande : ${error?.message ?? `erreur ${status}`}`
  }
  const streamStatus = { authentication_error: 401, billing_error: 402, permission_error: 403, not_found_error: 404, request_too_large: 413, rate_limit_error: 429, api_error: 500, timeout_error: 504, overloaded_error: 529 }
  const offline = 'Pas de réponse de Claude : vérifie ta connexion internet, puis réessaie.'

  // Same answer as POST /api/ia on a computer: JSON lines, {notice}, {text} pieces, then {done} or {error}.
  async function askAI(body, signal) {
    if (aiBusy) throw new Failure(409, 'Une réponse de l’IA est déjà en cours : attends-la ou arrête-la.')
    aiBusy = true
    const stop = new AbortController()
    let timer = null
    const end = () => { aiBusy = false; clearTimeout(timer) }
    try {
      const { aiLimits, withExtracts } = await sharedText()
      signal?.addEventListener('abort', () => stop.abort(signal.reason))
      timer = setTimeout(() => stop.abort(new Failure(504, 'L’IA a mis trop de temps à répondre.')), body.long ? aiLimits.long : aiLimits.quick)
      const key = await readKey().catch(error => { throw new Failure(500, `La clé API ne peut pas être lue : ${error.message}`) })
      if (!key) throw new Failure(401, 'Aucune clé API : ajoute-la dans Réglages → Intelligence artificielle.')
      const { prompt, notice } = await withExtracts(body, extractsOf(String(body.code ?? '')))
      const response = await network(apiUrl, {
        method: 'POST', signal: stop.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: apiModels[body.model] ?? apiModels.sonnet, max_tokens: body.long ? 64000 : 16000, stream: true, system: String(body.system ?? ''), messages: [{ role: 'user', content: prompt }] }),
      }).catch(error => { throw stop.signal.aborted ? stop.signal.reason ?? error : new Failure(502, offline) })
      if (!response.ok) throw new Failure(response.status, apiError(response.status, (await response.json().catch(() => null))?.error))
      return new Response(answerLines(response.body, { notice, stop, end }), { headers: { 'content-type': 'application/x-ndjson' } })
    } catch (error) {
      end()
      throw error
    }
  }

  function answerLines(source, { notice, stop, end }) {
    const encoder = new TextEncoder()
    return new ReadableStream({
      async start(output) {
        const send = value => output.enqueue(encoder.encode(JSON.stringify(value) + '\n'))
        const reader = source.pipeThrough(new TextDecoderStream()).getReader()
        try {
          if (notice) send({ notice })
          let buffer = ''
          for (let finished = false; !finished;) {
            const { value, done } = await reader.read()
            if (done) throw new Failure(502, offline)
            buffer += value
            for (let line = buffer.indexOf('\n'); line >= 0; line = buffer.indexOf('\n')) {
              const text = buffer.slice(0, line).trim()
              buffer = buffer.slice(line + 1)
              if (!text.startsWith('data:')) continue
              const event = JSON.parse(text.slice(5))
              if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') send({ text: event.delta.text })
              if (event.type === 'error') throw new Failure(502, apiError(streamStatus[event.error?.type] ?? 400, event.error))
              if (event.delta?.stop_reason === 'refusal') throw new Failure(422, 'Claude a refusé de répondre à cette demande.')
              if (event.delta?.stop_reason === 'max_tokens') send({ notice: 'Réponse coupée : elle était trop longue.' })
              if (event.type === 'message_stop') finished = true
            }
          }
          send({ done: true })
          output.close()
        } catch (error) {
          const reason = stop.signal.aborted ? stop.signal.reason : error
          if (reason?.name === 'AbortError') output.error(reason)
          else { send({ error: reason instanceof Failure ? reason.message : offline }); output.close() }
        } finally {
          reader.cancel().catch(() => {})
          end()
        }
      },
      cancel() { stop.abort(); end() },
    })
  }

  // ---------- The page's requests ----------

  // Saves, copies and moves one after the other.
  let queue = Promise.resolve()
  const inTurn = action => {
    const result = queue.then(action)
    queue = result.catch(() => {})
    return result
  }

  const routes = {
    'GET /api/etat': async () => {
      rootUri ??= (await Filesystem.getUri({ path: root, directory: PRIVATE })).uri.replace(/\/$/, '')
      return { root: 'Cet appareil' }
    },
    'GET /api/ia': aiStatus,
    'GET /api/donnees': () => inTurn(readData),
    'PUT /api/donnees': ({ body, headers }) => inTurn(async () => {
      const data = JSON.parse(body)
      if (!Array.isArray(data?.courses)) throw new Failure(400, 'Données invalides')
      return { ok: true, rev: await writeData(data, headers.get('x-blocus-rev'), headers.get('x-blocus-remplace') === '1') }
    }),
    'GET /api/fichiers': ({ query }) => listFiles(courseFolder(query.get('code') ?? '')),
    'POST /api/image': async ({ query, body }) => ({ path: await savePicture(query.get('code') ?? '', query.get('path') ?? '', body) }),
    'POST /api/ranger': async ({ query, body }) => {
      const [code, path] = [query.get('code') ?? '', query.get('path') ?? '']
      // Under the same name as there, whatever this app would have called it: the sheets give it.
      const target = `${courseFolder(code)}/${readPath(path)}`
      if (!allowedExtensions.has(extensionOf(target).toLowerCase())) throw new Failure(415, 'Type de fichier refusé')
      if (!await info(target)) await writeFile(target, body)
      return { ok: true }
    },
    'POST /api/presents': async ({ body }) => {
      const { code, paths } = JSON.parse(body)
      const there = []
      for (const path of paths) { try { if (await info(`${courseFolder(code)}/${readPath(path)}`)) there.push(path) } catch {} }
      return { paths: there }
    },
    'POST /api/renommer': ({ body }) => inTurn(async () => {
      const { from, to } = JSON.parse(body)
      const [source, target] = [courseFolder(from), courseFolder(to)]
      if (source === target || !await info(source)) return { ok: true }
      if (await info(target)) throw new Failure(409, `Le dossier ${safeName(to)} existe déjà : les fichiers du cours restent dans ${safeName(from)}.`)
      await Filesystem.rename({ from: source, to: target, directory: PRIVATE, toDirectory: PRIVATE })
      return { ok: true }
    }),
    'POST /api/longueurs': async ({ body }) => {
      const { code, paths } = JSON.parse(body)
      const { pageSizes } = await sharedText()
      const files = []
      for (const path of paths) files.push({ path, sizes: await pageSizes(path, extractsOf(code)) })
      return { files }
    },
    'POST /api/chercher': ({ body }) => onSites(async () => {
      const { code } = JSON.parse(body)
      const { course, settings } = await courseOf(code)
      const local = (await listFiles(courseFolder(code))).map(file => file.path)
      return (await sites()).findFiles(course, web, { sites: settings?.sites, local })
    }),
    'POST /api/telecharger': ({ body }) => onSites(() => { const { code, path } = JSON.parse(body); return download(code, path) }),
    'POST /api/mes-cours': ({ body }) => onSites(async () => {
      const { url } = JSON.parse(body)
      if (!URL.canParse(url) || new URL(url).protocol !== 'https:') throw new Failure(400, 'Adresse de plateforme invalide')
      const result = await (await sites()).enrolledCourses(web, new URL(url).origin)
      if (result.error) throw new Failure(502, result.error)
      return result.courses
    }),
  }

  const sourceOf = (code, path) => {
    try { return urlOf(`${courseFolder(code)}/${readPath(path)}`) } catch { return 'data:,' }
  }

  window.fetch = async (input, options = {}) => {
    if (typeof input !== 'string' || !input.startsWith('/api/')) return network(input, options)
    const url = new URL(input, location.origin)
    const query = url.searchParams
    if (url.pathname === '/api/fichier') return network(sourceOf(query.get('code') ?? '', query.get('path') ?? ''))
    const method = options.method ?? 'GET'
    try {
      if (method === 'POST' && url.pathname === '/api/ia') return await askAI(JSON.parse(options.body), options.signal)
      const route = routes[`${method} ${url.pathname}`]
      if (!route) throw new Failure(404, 'Cela se fait dans Blocus sur un ordinateur.')
      return new Response(JSON.stringify(await route({ query, body: options.body, headers: new Headers(options.headers) })))
    } catch (error) {
      if (error?.name === 'AbortError') throw error
      return new Response(error.message, { status: error.status ?? 500 })
    }
  }

  // ---------- Showing and sharing files ----------

  /* global inform, openPicture: the page's own dialogs */
  const element = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props)
    node.append(...children)
    return node
  }

  const share = async options => {
    try { await Share.share(options) } catch (error) { if (!/cancel/i.test(error.message)) throw error }
  }

  async function open(code, relative, page) {
    let path
    try { path = `${courseFolder(code)}/${readPath(relative)}` } catch { return }
    if (!await info(path)) return inform('Fichier absent', 'Ce fichier n’est pas sur ton appareil. Sur la page du cours : « Tout télécharger » ou « Ajouter un fichier ».')
    const extension = extensionOf(relative).toLowerCase()
    const kind = extension === '.pdf' ? 'pdf' : pictureTypes[extension] ? 'image' : textExtensions.includes(extension) ? 'texte' : null
    if (!kind) return Natif.open({ path }).catch(() => share({ files: [uriOf(path)] })).catch(error => inform('Impossible d’ouvrir ce fichier', error.message))
    const content = element('div', { className: `viewer-content ${kind}`, tabIndex: -1 })
    const count = element('span', { className: 'muted small' })
    let pageInSight = () => 1
    // Any part of any page can go to the student's handwriting app, with or without a sheet.
    const cut = element('button', { type: 'button', className: 'btn', onclick: async () => {
      const frames = await editFrames(code, [relative], [{ path: relative, page: pageInSight(), x: 0.05, y: 0.05, w: 0.9, h: 0.4 }])
      if (frames) openPicture({ title: relative.split('/').pop(), load: () => withPdfs(code, open => cutOut(open, frames)) })
    } }, 'Découper')
    const dialog = element('dialog', { className: 'viewer' },
      element('header', {}, element('strong', {}, relative.split('/').pop()), count,
        ...(kind === 'pdf' ? [cut] : []),
        element('button', { type: 'button', className: 'btn', onclick: () => share({ files: [uriOf(path)] }) }, 'Partager'),
        element('button', { type: 'button', className: 'btn', onclick: () => dialog.close() }, 'Fermer')),
      content)
    let close = () => {}
    dialog.addEventListener('close', () => { dialog.remove(); close() })
    document.body.append(dialog)
    dialog.showModal()
    content.focus()
    try {
      if (kind === 'image') content.append(element('img', { src: urlOf(path), alt: relative.split('/').pop() }))
      else if (kind === 'texte') content.append(element('pre', {}, await readText(path)))
      else close = await showPdf(path, content, count, page, inSight => { pageInSight = inSight })
    } catch (error) {
      content.replaceChildren(element('p', { className: 'danger' }, `Ce fichier ne peut pas être affiché (${error.message}). Utilise « Partager » pour l’ouvrir ailleurs.`))
    }
  }

  // Draws only the pages near the screen: a phone cannot hold a hundred slides in memory.
  // `at` receives the function that tells which page is in sight.
  async function showPdf(path, content, count, start, at) {
    const pdf = await openPdf(await readBytes(path))
    const first = (await pdf.getPage(1)).getViewport({ scale: 1 })
    const shape = (holder, { width, height }) => { holder.style.aspectRatio = `${width} / ${height}`; holder.style.setProperty('--ratio', width / height) }
    const draw = async (holder, number) => {
      if (holder.firstChild) return
      const canvas = element('canvas')
      holder.append(canvas)
      const page = await pdf.getPage(number)
      const size = page.getViewport({ scale: 1 })
      shape(holder, size)
      // Limit: 2600 pixels wide, a tablet's own width, so as not to fill the memory.
      const viewport = page.getViewport({ scale: Math.min(holder.clientWidth * Math.min(devicePixelRatio, 3), 2600) / size.width })
      Object.assign(canvas, { width: viewport.width, height: viewport.height })
      await page.render({ canvas, viewport }).promise
      holder.dataset.drawn = 'true'
    }
    const seen = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) draw(target, Number(target.dataset.page)).catch(() => {})
        else { target.replaceChildren(); delete target.dataset.drawn }
      }
    }, { root: content, rootMargin: '100% 0px' })
    const pages = Array.from({ length: pdf.numPages }, (_, index) => {
      const holder = element('div', { className: 'page' })
      holder.dataset.page = index + 1
      shape(holder, first)
      return holder
    })
    content.append(...pages)
    let current = Math.min(start || 1, pages.length)
    const show = () => {
      // Turned on its side: the same page stays in sight, drawn again for its new width.
      if (content.clientWidth !== wide) return
      const line = content.getBoundingClientRect().top + 60
      current = (pages.findLastIndex(page => page.getBoundingClientRect().top <= line) + 1) || 1
      count.textContent = `${current} / ${pages.length}`
    }
    at(() => current)
    let wide = content.clientWidth
    const turned = new ResizeObserver(() => {
      if (content.clientWidth === wide) return
      pages[current - 1].scrollIntoView()
      wide = content.clientWidth
      for (const holder of pages) if (holder.firstChild) { holder.replaceChildren(); seen.unobserve(holder); seen.observe(holder) }
    })
    turned.observe(content)
    content.addEventListener('scroll', show)
    pages[current - 1].scrollIntoView()
    // A short file fits on the screen and does not scroll.
    count.textContent = `${current} / ${pages.length}`
    pages.forEach(page => seen.observe(page))
    return () => { seen.disconnect(); turned.disconnect(); pdf.loadingTask.destroy() }
  }

  // ---------- The statement of an exercise, for the student's handwriting app (stylet.mjs) ----------

  const pen = () => import(new URL('stylet.js', document.baseURI))

  // Runs action(open), where open(path) gives a course's PDF, read once, or null when it is not on the device.
  async function withPdfs(code, action) {
    const opened = new Map()
    const open = path => {
      if (!opened.has(path)) {
        // A tablet cannot hold the PDFs of a whole course: the oldest one goes.
        if (opened.size === 4) { const [oldest, pdf] = opened.entries().next().value; opened.delete(oldest); pdf.then(item => item?.loadingTask.destroy()) }
        opened.set(path, (async () => { try { return await openPdf(await readBytes(`${courseFolder(code)}/${readPath(path)}`)) } catch { return null } })())
      }
      return opened.get(path)
    }
    try { return await action(open) } finally { for (const pdf of opened.values()) pdf.then(item => item?.loadingTask.destroy()) }
  }

  async function cutOut(open, frames) {
    const { drawFrames } = await pen()
    const ready = []
    for (const frame of frames) {
      const pdf = await open(frame.path)
      if (!pdf || frame.page > pdf.numPages) return null
      ready.push({ pdf, ...frame })
    }
    return { ...await drawFrames(ready), frames }
  }

  // The picture of an exercise: the frames the student chose, else the ones found in the PDF, else the sheet's own text
  // (`drawSheet`, given by the page). `cuts: []` is the student's choice of that text.
  async function statement(open, exercise, drawSheet) {
    const { findStatement, fitFrame } = await pen()
    if (exercise.cuts?.length) {
      const picture = await cutOut(open, exercise.cuts)
      if (picture) return picture
    }
    // The first source is where the exercise comes from; the others are about its theory, or its solution.
    const path = exercise.sources[0]?.path ?? ''
    const wanted = extensionOf(path).toLowerCase() === '.pdf' && exercise.cuts?.length !== 0
    const pdf = wanted ? await open(path) : null
    if (pdf) {
      try {
        const found = await findStatement(pdf, exercise.title, exercise.sources.filter(source => source.path === path && source.page).map(source => source.page))
        const frames = []
        for (const frame of found ?? []) frames.push(await fitFrame(pdf, frame))
        if (frames.length && frames.every(Boolean)) return await cutOut(open, frames.map(frame => ({ path, ...frame })))
      } catch (error) { console.error(path, error.message) }
    }
    return { ...await drawSheet(), missing: wanted && !pdf }
  }

  // The page on the whole screen, with a frame per piece of the statement. Gives the frames, or null when nothing changes.
  function editFrames(code, paths, start) {
    return withPdfs(code, open => new Promise(done => {
      const frames = start.map(frame => ({ ...frame }))
      let current = 0
      let result = null
      let drawing = 0
      const canvas = element('canvas')
      const stage = element('div', { className: 'cut-page' }, canvas)
      const content = element('div', { className: 'cut-room' }, stage)
      const count = element('span', { className: 'muted small' })
      const button = (label, onclick, props = {}) => element('button', { type: 'button', className: 'btn', onclick, ...props }, label)
      const files = element('select', { ariaLabel: 'Fichier', onchange: () => { Object.assign(frames[current], { path: files.value, page: 1 }); show() } },
        ...paths.map(path => element('option', { value: path }, path.split('/').pop())))
      const turn = by => { frames[current].page += by; show() }
      const [before, after] = [button('‹', () => turn(-1), { ariaLabel: 'Page précédente' }), button('›', () => turn(1), { ariaLabel: 'Page suivante' })]
      const pieces = element('span', { className: 'cut-pieces' })
      const remove = button('Retirer ce morceau', () => { frames.splice(current, 1); current = Math.max(0, current - 1); show() })
      // « Valider » takes the focus: iOS unfolds a list that gets it when the dialog opens.
      const dialog = element('dialog', { className: 'viewer cut' },
        element('header', {}, ...(paths.length > 1 ? [files] : [element('strong', {}, paths[0].split('/').pop())]), before, count, after, element('span', { className: 'cut-space' }), pieces,
          button('+ Morceau', () => {
            const { path, page, x, w, y, h } = frames[current]
            const below = y + h + 0.02
            frames.push({ path, page, x, w, y: below > 0.8 ? 0.05 : below, h: 0.15 })
            current = frames.length - 1
            show()
          }), remove, button('Annuler', () => dialog.close()), button('Valider', () => { result = frames; dialog.close() }, { className: 'btn primary', autofocus: true })),
        content)

      const place = () => {
        stage.querySelectorAll('.cut-frame').forEach(item => item.remove())
        frames.forEach((frame, index) => {
          if (frame.path !== frames[current].path || frame.page !== frames[current].page) return
          const box = element('div', { className: `cut-frame${index === current ? ' current' : ''}`, tabIndex: index === current ? 0 : -1, role: 'group', ariaLabel: 'Cadre à découper. Flèches : déplacer. Majuscule et flèches : agrandir ou réduire.' })
          Object.assign(box.style, { left: `${frame.x * 100}%`, top: `${frame.y * 100}%`, width: `${frame.w * 100}%`, height: `${frame.h * 100}%` })
          stage.append(box)
        })
        pieces.replaceChildren(...(frames.length > 1 ? frames.map((_, index) => button(String(index + 1), () => { current = index; show() }, { ariaPressed: String(index === current), ariaLabel: `Morceau ${index + 1}` })) : []))
        remove.hidden = frames.length < 2
      }
      const show = () => draw().catch(error => { count.textContent = `Page illisible (${error.message})` })
      async function draw() {
        const turnOf = ++drawing
        const frame = frames[current]
        files.value = frame.path
        const pdf = await open(frame.path)
        if (turnOf !== drawing) return
        if (!pdf) { count.textContent = 'Fichier absent'; before.disabled = after.disabled = true; canvas.width = 0; return place() }
        frame.page = Math.min(Math.max(1, frame.page), pdf.numPages)
        count.textContent = `${frame.page} / ${pdf.numPages}`
        before.disabled = frame.page === 1
        after.disabled = frame.page === pdf.numPages
        const page = await pdf.getPage(frame.page)
        const size = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: 1600 / Math.max(size.width, size.height) })
        const drawn = element('canvas', { width: viewport.width, height: viewport.height })
        await page.render({ canvas: drawn, viewport }).promise
        if (turnOf !== drawing) return
        stage.style.setProperty('--ratio', size.width / size.height)
        Object.assign(canvas, { width: drawn.width, height: drawn.height })
        canvas.getContext('2d').drawImage(drawn, 0, 0)
        place()
      }

      // By an edge or a corner: resized. By its middle: moved. Elsewhere on the page: a new frame is drawn.
      const least = 0.02
      const within = value => Math.min(1, Math.max(0, value))
      let letGo = null
      stage.addEventListener('pointerdown', event => {
        // One finger at a time; the pen takes over from the hand that rests on the screen.
        if (!event.isPrimary || (letGo && event.pointerType !== 'pen')) return
        event.preventDefault()
        letGo?.()
        const page = stage.getBoundingClientRect()
        const at = ({ clientX, clientY }) => [(clientX - page.left) / page.width, (clientY - page.top) / page.height]
        const [x, y] = at(event)
        const reach = [26 / page.width, 26 / page.height]
        const inside = ({ x: left, y: top, w, h }) => x > left - reach[0] && x < left + w + reach[0] && y > top - reach[1] && y < top + h + reach[1]
        const here = frames.findIndex(item => item !== frames[current] && item.path === frames[current].path && item.page === frames[current].page && inside(item))
        if (!inside(frames[current]) && here >= 0) { current = here; place(); return }
        const frame = frames[current]
        const from = { ...frame }
        const drawn = !inside(from)
        // Which edge is held, if any: a small frame keeps a middle to move it by.
        const grab = (value, start, size, room) => { const inner = Math.min(room, size / 3); return value < start + inner ? 'start' : value > start + size - inner ? 'end' : '' }
        const [across, down] = [grab(x, from.x, from.w, reach[0]), grab(y, from.y, from.h, reach[1])]
        const move = moved => {
          if (moved.pointerId !== event.pointerId) return
          const [mx, my] = at(moved).map(within)
          if (drawn) {
            // A tap changes nothing: only a stroke draws a new frame.
            if (Math.abs(mx - x) < least || Math.abs(my - y) < least) return
            Object.assign(frame, { x: Math.min(x, mx), y: Math.min(y, my), w: Math.abs(mx - x), h: Math.abs(my - y) })
          } else if (!across && !down) {
            Object.assign(frame, { x: Math.min(1 - from.w, Math.max(0, from.x + mx - x)), y: Math.min(1 - from.h, Math.max(0, from.y + my - y)) })
          } else {
            const [right, bottom] = [from.x + from.w, from.y + from.h]
            if (across === 'start') { frame.x = Math.min(right - least, within(from.x + mx - x)); frame.w = right - frame.x } else if (across) frame.w = Math.max(least, within(right + mx - x) - from.x)
            if (down === 'start') { frame.y = Math.min(bottom - least, within(from.y + my - y)); frame.h = bottom - frame.y } else if (down) frame.h = Math.max(least, within(bottom + my - y) - from.y)
          }
          place()
        }
        const end = ended => {
          if (ended && ended.pointerId !== event.pointerId) return
          stage.removeEventListener('pointermove', move)
          stage.removeEventListener('pointerup', end)
          stage.removeEventListener('pointercancel', end)
          letGo = null
        }
        letGo = end
        stage.setPointerCapture(event.pointerId)
        stage.addEventListener('pointermove', move)
        stage.addEventListener('pointerup', end)
        stage.addEventListener('pointercancel', end)
      })
      stage.addEventListener('keydown', event => {
        const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? []
        if (dx === undefined) return
        event.preventDefault()
        const frame = frames[current]
        if (event.shiftKey) Object.assign(frame, { w: Math.min(1 - frame.x, Math.max(least, frame.w + dx / 100)), h: Math.min(1 - frame.y, Math.max(least, frame.h + dy / 100)) })
        else Object.assign(frame, { x: Math.min(1 - frame.w, Math.max(0, frame.x + dx / 100)), y: Math.min(1 - frame.h, Math.max(0, frame.y + dy / 100)) })
        place()
        stage.querySelector('.current')?.focus()
      })
      dialog.addEventListener('close', () => { drawing++; dialog.remove(); done(result) })
      document.body.append(dialog)
      dialog.showModal()
      show()
    }))
  }

  // A file on its way to another app replaces the one before. What was copied has a folder of its own: a file shared
  // afterwards must not delete a picture that waits for « Coller ».
  async function outgoing(name, blob, folder = 'partage') {
    await Filesystem.rmdir({ path: folder, directory: 'CACHE', recursive: true }).catch(() => {})
    const path = `${folder}/${safeName(name)}`
    await writeFile(path, blob, 'CACHE')
    return path
  }
  const shareFile = async (name, blob) => share({ files: [(await Filesystem.getUri({ path: await outgoing(name, blob), directory: 'CACHE' })).uri] })
  const png = canvas => new Promise((done, fail) => canvas.toBlob(blob => blob ? done(blob) : fail(new Error('image trop grande')), 'image/png'))
  // On this device only: the same planner can be on a tablet that has other apps.
  const kept = key => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value))
  const [notesKey, aiKey, followKey, besideKey] = ['blocus-app-de-notes', 'blocus-app-ia', 'blocus-ia-suite', 'blocus-cote-a-cote']
  const beside = () => kept(besideKey) !== false
  const appsFor = type => ios ? null : async () => (await Natif.apps({ type })).apps

  // The statement, then the handwritten pages, in one PDF: whatever the copy was made with, the AI gets one file it can read.
  const mostPages = 40
  async function bundle(statement, files) {
    // -1: no white page after a short one.
    const sheet = (await pen()).startWorksheet({ ruling: 'blanc', extra: -1 })
    // About 500 points wide on the paper, whatever the picture's size.
    const put = async (canvas, title) => { await sheet.add(canvas, canvas.width / 500, title); canvas.width = 0 }
    if (statement) await put(statement, 'Énoncé')
    let [count, dropped] = [0, 0]
    const page = async canvas => put(canvas, `Ma copie, page ${++count}`)
    for (const file of files) {
      if (/^image\//.test(file.type)) {
        const picture = await createImageBitmap(file)
        const scale = Math.min(1, 2200 / Math.max(picture.width, picture.height))
        const canvas = element('canvas', { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) })
        canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height)
        picture.close()
        count < mostPages ? await page(canvas) : dropped++
        continue
      }
      const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()))
      try {
        for (let number = 1; number <= pdf.numPages; number++) {
          if (count >= mostPages) { dropped += pdf.numPages - number + 1; break }
          const source = await pdf.getPage(number)
          const size = source.getViewport({ scale: 1 })
          const viewport = source.getViewport({ scale: 1900 / Math.max(size.width, size.height) })
          const canvas = element('canvas', { width: viewport.width, height: viewport.height })
          await source.render({ canvas, viewport }).promise
          source.cleanup()
          await page(canvas)
        }
      } finally { pdf.loadingTask.destroy() }
    }
    return { blob: sheet.finish(), dropped }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]')
    if (!link) return
    const url = new URL(link.href, location.href)
    if (link.getAttribute('href').startsWith('/api/fichier')) {
      event.preventDefault()
      open(url.searchParams.get('code'), url.searchParams.get('path'), Number(url.hash.match(/page=(\d+)/)?.[1]) || 1)
      // An imported planner can hold any address: only the web opens, in the browser.
    } else if (!['https:', 'http:'].includes(url.protocol)) event.preventDefault()
  }, true)

  window.token = 'telephone'
  window.blocusMobile = {
    ios,
    source: sourceOf,
    addFiles, saveKey, removeKey, restore: name => inTurn(() => restore(name)),
    backups: async () => (await backupNames()).reverse().map(file => file.name),
    get hasKey() { return hasKey },
    get keyProblem() { return keyProblem },
    // A file made by the page (export, calendar) goes out through the system's share sheet.
    save: (name, type, content) => shareFile(name, new Blob([content], { type })),
    // The question, the course's files it is about and one made by the page, to the AI app the student chose, else to the share sheet.
    async send(text, { code, paths, file, app }) {
      const files = []
      for (const relative of paths) {
        const path = `${courseFolder(code)}/${readPath(relative)}`
        if (await info(path)) files.push({ uri: uriOf(path), inside: `files/${path}` })
      }
      if (file) {
        const path = await outgoing(file.name, file.blob)
        files.push({ uri: (await Filesystem.getUri({ path, directory: 'CACHE' })).uri, inside: `cache/${path}` })
      }
      if (app?.id) return Natif.send({ id: app.id, text, files: files.map(item => item.inside), beside: beside() })
      await share({ text, dialogTitle: 'Envoyer à ton IA', ...(files.length && { files: files.map(item => item.uri) }) })
    },
    copyText: text => Natif.copyText({ text }),
    pasteText: async () => (await Natif.pasteText()).text,
    get beside() { return beside() },
    set beside(value) { keep(besideKey, value) },
    ai: {
      apps: appsFor('text/plain'),
      get app() { return kept(aiKey) },
      set app(value) { keep(aiKey, value) },
      // In the conversation that is open: Blocus copies the question, the student pastes it.
      get follow() { return kept(followKey) === true },
      set follow(value) { keep(followKey, value) },
      open: () => Natif.launch({ id: kept(aiKey).id, beside: beside() }),
    },
    // The student's computer calls (« Another device » in the page): the plugin carries sealed messages, the page answers.
    // `ask`: Android 17 wants the student's permission for the local network. Gives the addresses to try and this device's name.
    listen: (ask = false) => Natif.listen({ port: 47636, ask }),
    silent: () => Natif.unlisten(),
    // What another app has shared with Blocus, once.
    async received() {
      const { text = '', files = [], error = '' } = ios ? {} : await Natif.received()
      const all = []
      for (const { path, name, type } of files) {
        const { uri } = await Filesystem.getUri({ path, directory: 'CACHE' })
        const content = await network(window.Capacitor.convertFileSrc(uri)).then(response => response.blob())
        const extension = { 'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg' }[type] ?? ''
        all.push(new File([content], !name ? `partage${extension}` : extensionOf(name) ? name : name + extension, { type: type ?? '' }))
      }
      return { text, files: all, error }
    },
    pen: {
      withPdfs, statement, editFrames, bundle,
      // A piece of a page, framed by the student. Null when they change their mind.
      async cutPicture(code, paths, start) {
        const frames = await editFrames(code, paths, start)
        return frames && withPdfs(code, async open => png((await cutOut(open, frames)).canvas))
      },
      // One new name each time: an app can keep the picture it has already seen under a name.
      async copy(canvas) { await Natif.copyImage({ path: await outgoing(`enonce-${Date.now()}.png`, await png(canvas), 'stylet') }) },
      share: async (name, content) => shareFile(name, content instanceof Blob ? content : await png(content)),
      // Android only: an app that is not in the share sheet can still open a file saved on the device. False: cancelled.
      saveAs: ios ? null : async (name, blob) => (await Natif.saveAs({ path: await outgoing(name, blob), type: blob.type })).saved,
      // iOS tells no app which others are there.
      apps: appsFor('image/png'),
      get app() { return kept(notesKey) },
      set app(value) { keep(notesKey, value) },
      openApp: () => Natif.launch({ id: kept(notesKey).id, beside: beside() }),
      worksheet: async options => (await pen()).startWorksheet(options),
      drawElement: async node => (await pen()).drawElement(node),
    },
    present: async (code, relative) => { try { return Boolean(await info(`${courseFolder(code)}/${readPath(relative)}`)) } catch { return false } },
  }
  // Used by test.mjs only.
  window.blocusMobile.rules = { safeName, writePath, readPath }

  // ---------- The phone itself ----------

  // No « quit » on a phone: what is not saved yet goes to disk as soon as the app leaves the screen.
  App.addListener('pause', () => window.blocusBeforeQuit?.())
  if (!ios) Natif.addListener('shared', () => window.blocusShared?.())
  Natif.addListener('call', async ({ id, data }) => {
    const answer = await Promise.resolve(window.blocusCall?.(Uint8Array.from(atob(data), letter => letter.charCodeAt(0)))).catch(() => null)
    Natif.answer({ id, data: answer ? await base64(new Blob([answer])) : '' })
  })
  // No store updates an app installed by hand: it says so when a new version is out, once its file is there.
  let looked = 0
  const lookForUpdate = async () => {
    if (Date.now() - looked < 12 * 3600e3) return
    looked = Date.now()
    const release = await network('https://api.github.com/repos/Kirato77/blocus/releases/latest', { cache: 'no-store' }).then(response => response.ok ? response.json() : null, () => null)
    if (!release) { looked = 0; return }
    const { version } = await App.getInfo()
    const next = release.tag_name.replace(/^v/, '')
    if (next.localeCompare(version, undefined, { numeric: true }) > 0 && release.assets.some(file => file.name === (ios ? 'blocus-ios.ipa' : 'blocus-android.apk'))) window.blocusUpdate(next)
  }
  window.addEventListener('load', lookForUpdate)
  App.addListener('resume', lookForUpdate)
  App.addListener('resume', () => window.blocusResume?.())
  // Android's back button: closes what is open, then goes back, then leaves.
  App.addListener('backButton', ({ canGoBack }) => {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1)
    if (dialog) dialog.close('')
    else if (canGoBack) history.back()
    else App.minimizeApp()
  })
  // The clock and battery follow the theme chosen in Blocus.
  const bars = () => SystemBars.setStyle({ style: { dark: 'DARK', light: 'LIGHT' }[document.documentElement.dataset.theme] ?? 'DEFAULT' }).catch(() => {})
  new MutationObserver(bars).observe(document.documentElement, { attributeFilter: ['data-theme'] })
  bars()
  // The menu at the bottom gives its place to the keyboard. Only while a field is typed in: half a screen is not a keyboard.
  const screen = window.visualViewport
  let tallest = 0
  let width = 0
  screen.addEventListener('resize', () => {
    if (screen.width * screen.scale !== width) { width = screen.width * screen.scale; tallest = 0 }
    const height = screen.height * screen.scale
    tallest = Math.max(tallest, height)
    document.documentElement.classList.toggle('keyboard', height < tallest * 0.75 && Boolean(document.activeElement?.matches('input, textarea, select')))
  })
  tallest = screen.height
  width = screen.width
  // Android leaves the camera's own file, place included, once Blocus has its copy.
  if (!ios) Filesystem.rmdir({ path: 'Pictures', directory: 'EXTERNAL', recursive: true }).catch(() => {})
})()

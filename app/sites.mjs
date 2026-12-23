// Finds a course's files online: on Moodle, on a site where students share documents, on a teacher's page.
// No site is named here: everything starts from the addresses the student gives.
// Shared by the computer (server.mjs) and the phone (mobile/src/blocus.js), which each bring `web`:
//   read(url)   a public page, as a stranger sees it: { status, url, html }
//   open(url)   the student's own tab on that site, where they log in themselves: run(fn, ...args) runs fn inside it and
//               returns its value. A 401 error says the student must log in first; fn asks for it with { login: true }.
//   safeName, allowed   the device's rules for file names and extensions
// The functions named …InPage run in that tab: they see only their arguments and the page.

const failure = (status, message) => Object.assign(new Error(message), { status })

export function fileKey(link) {
  if (!link || !URL.canParse(link)) return null
  const url = new URL(link)
  const activity = url.pathname.match(/\/mod\/([a-z]+)\/view\.php$/)
  if (activity && url.searchParams.get('id')) return `${url.host}/${activity[1]}/${url.searchParams.get('id')}`
  let path = url.pathname
  try { path = decodeURIComponent(path) } catch {}
  // The revision number after content/ changes when a teacher edits the activity, not the file.
  // « download.php?id=12 »: without a file name in the path, the rest of the address tells the files apart.
  const rest = /\.(?!(php|aspx?|jsp|cgi)$)[a-z0-9]{1,5}$/i.test(path) ? '' : url.search
  return `${url.host}${path.replace(/\/(mod_folder|mod_resource)\/content\/\d+\//, '/$1/content/')}${rest}`.normalize('NFC')
}

const fileNameOf = href => {
  const last = new URL(href).pathname.split('/').pop()
  try { return decodeURIComponent(last) } catch { return last }
}

// ---------- Moodle ----------

// Moodle quietly signs visitors in as guest once their session expires.
const signedInPage = async () => {
  const response = await fetch('/my/', { credentials: 'include' })
  const body = (await response.text()).match(/<body[^>]*class="([^"]*)"/)?.[1] ?? ''
  // Guests and expired sessions are sent from /my/ to the login or home page.
  return new URL(response.url).pathname.startsWith('/my') && !/\b(userguest|notloggedin)\b/.test(body) || { login: true }
}

async function openMoodle(web, origin) {
  const run = await web.open(`${origin}/my/`)
  await run(signedInPage)
  return run
}

// Moodle: lists the files and folders of a Moodle course.
const courseFilesInPage = async courseId => {
  const get = async path => {
    const response = await fetch(path, { credentials: 'include' })
    const url = new URL(response.url)
    if (url.origin !== location.origin || /\/login\/|\/auth\//.test(url.pathname)) return { login: true }
    if (url.pathname.startsWith('/enrol/')) return { enrol: true }
    return { ok: response.ok, html: await response.text() }
  }
  const nameOf = link => {
    const holder = (link.querySelector('.instancename') ?? link).cloneNode(true)
    holder.querySelectorAll('.accesshide, .sr-only').forEach(node => node.remove())
    return holder.textContent.replace(/\s+/g, ' ').trim()
  }
  const items = new Map()
  const collect = (doc, sectionOf) => {
    for (const link of doc.querySelectorAll('a[href*="/mod/resource/view.php"], a[href*="/mod/folder/view.php"]')) {
      const url = new URL(link.href, location.href)
      const kind = url.pathname.includes('/mod/folder/') ? 'folder' : 'resource'
      const id = url.searchParams.get('id')
      if (id && !items.has(kind + id)) items.set(kind + id, { kind, id, name: nameOf(link), section: sectionOf(link) })
    }
  }
  const index = await get(`/course/resources.php?id=${courseId}`)
  if (index.login || index.enrol) return index
  if (index.ok) {
    let section = ''
    const doc = new DOMParser().parseFromString(index.html, 'text/html')
    for (const row of doc.querySelectorAll('table tr')) {
      const first = row.querySelector('td')?.textContent.replace(/\s+/g, ' ').trim()
      if (first) section = first
      collect(row, () => section)
    }
  }
  // Some course formats hide activities from the resources index: the course page fills the gaps.
  const course = await get(`/course/view.php?id=${courseId}`)
  if (course.login || course.enrol) return course
  const doc = new DOMParser().parseFromString(course.html, 'text/html')
  collect(doc, link => link.closest('[data-sectionname]')?.dataset.sectionname
    ?? link.closest('li.section')?.querySelector('.sectionname, h3')?.textContent.replace(/\s+/g, ' ').trim() ?? '')
  return { items: [...items.values()] }
}

// Moodle: where each Moodle file activity really points.
const resourcesInPage = async ids => Promise.all(ids.map(async id => {
  const response = await fetch(`/mod/resource/view.php?id=${id}&redirect=1`, { method: 'HEAD', credentials: 'include' })
  return { id, url: response.url, type: response.headers.get('content-type') ?? '' }
}))

// Moodle: the files inside a Moodle folder activity.
const folderInPage = async id => {
  const response = await fetch(`/mod/folder/view.php?id=${id}`, { credentials: 'include' })
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
  return [...doc.querySelectorAll('a[href*="/pluginfile.php/"]')].map(link => {
    const url = new URL(link.href, location.href)
    url.search = ''
    return url.href
  }).filter((href, index, all) => all.indexOf(href) === index)
}

// Moodle: the courses the student is enrolled in, through Moodle's own web service.
const coursesInPage = async () => {
  const config = window.M?.cfg
  if (!config?.sesskey || document.body.id === 'page-login-index') return { login: true }
  const response = await fetch(`${config.wwwroot}/lib/ajax/service.php?sesskey=${config.sesskey}&info=core_course_get_enrolled_courses_by_timeline_classification`, {
    method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
      args: { offset: 0, limit: 0, classification: 'all', sort: 'fullname' } }]),
  })
  const [result] = await response.json()
  if (result.error) return { error: result.exception?.message ?? 'Moodle a refusé la demande' }
  // Moodle sends the names as HTML (« Class &#38; Conflict »): the student wants the text.
  const text = html => new DOMParser().parseFromString(html ?? '', 'text/html').documentElement.textContent.trim()
  return { courses: result.data.courses.map(course => ({ name: text(course.fullname), short: text(course.shortname), url: course.viewurl })) }
}

// The courses the student is enrolled in.
export const enrolledCourses = async (web, origin) => (await openMoodle(web, origin))(coursesInPage)

async function findOnMoodle(url, courseId, web, { known, seen, add, scanned }) {
  const run = await openMoodle(web, url.origin)
  const { items, enrol } = await run(courseFilesInPage, courseId)
  if (enrol) throw failure(422, 'tu n’es pas inscrit à ce cours sur la plateforme (vérifie l’adresse : chaque année a son propre cours).')
  scanned.add(url.host)
  const resources = items.filter(item => item.kind === 'resource')
  const unknown = resources.filter(item => !known.has(`${url.host}/resource/${item.id}`))
  const targets = unknown.length ? await run(resourcesInPage, unknown.map(item => item.id)) : []
  for (const item of resources) seen.add(`${url.host}/resource/${item.id}`)
  for (const item of unknown) {
    const target = targets.find(result => result.id === item.id)
    if (!target?.url.includes('/pluginfile.php/')) continue
    const name = fileNameOf(target.url)
    const view = `${url.origin}/mod/resource/view.php?id=${item.id}`
    seen.delete(`${url.host}/resource/${item.id}`)
    add(`${url.host}/resource/${item.id}`, item.name || name, `${view}&redirect=1`, view, item.section, name)
  }
  for (const item of items.filter(entry => entry.kind === 'folder')) {
    for (const href of await run(folderInPage, item.id)) {
      const inner = href.split('/mod_folder/content/')[1]?.split('/').slice(1) ?? [fileNameOf(href)]
      let name = inner.pop() ?? fileNameOf(href)
      try { name = decodeURIComponent(name) } catch {}
      const subfolders = inner.map(part => { try { return decodeURIComponent(part) } catch { return part } })
      add(fileKey(href), name, href, `${url.origin}/mod/folder/view.php?id=${item.id}`, [item.section, item.name, ...subfolders].filter(Boolean).join('/'), name)
    }
  }
}

// ---------- Sites where students share documents ----------

// An address that leads to a login page. Not WordPress's own: that one is for the site's author.
export const loginLink = /(^|[/._?&=-])(?<!wp-)(log-?in|sign-?in|connexion|sso|saml|shibboleth|auth|inloggen|aanmelden|anmelden)([/._?&=-]|$)/i
// « /documents/12/pdf »: the file's type stands where its name would be.
const bareType = /\/[^/]*\d[^/]*\/(pdf|zip|docx?|pptx?|xlsx?|od[tps])$/i

// The page of the course with this code (« ABCD123 » is also « abcd-123 » or « ABC-D-123 »), from any page of the site.
const coursePageInPage = async (href, code, loginLink) => {
  const letters = code.normalize('NFD').replace(/[^a-z0-9]/gi, '')
  if (letters.length < 3) return {}
  const pattern = new RegExp(`(?<![a-z0-9])${[...letters].join('[^a-z0-9]*')}(?![a-z0-9])`, 'i')
  const read = async address => {
    // Sent to a login page on another site, the browser refuses to follow.
    const response = await fetch(address, { credentials: 'include' }).catch(() => null)
    if (!response || [401, 403].includes(response.status) || new URL(response.url).origin !== location.origin) return null
    return { page: new DOMParser().parseFromString(await response.text(), 'text/html'), base: response.url }
  }
  const find = ({ page, base }) => [...page.querySelectorAll('a[href]')].flatMap(link => {
    const target = link.getAttribute('href')
    if (!URL.canParse(target, base)) return []
    const url = new URL(target, base)
    if (url.origin !== location.origin) return []
    let path = url.pathname + url.search
    try { path = decodeURIComponent(path) } catch {}
    const text = link.textContent.replace(/\s+/g, ' ').trim()
    // Best: the address ends with the code. Then the code anywhere in the address, then only in the link's text.
    const score = pattern.test(path.split('/').filter(Boolean).pop() ?? '') ? 3 : pattern.test(path) ? 2 : pattern.test(text) ? 1 : 0
    return score ? [{ href: url.href, score, size: score > 1 ? path.length : text.length }] : []
  }).sort((a, b) => b.score - a.score || a.size - b.size)[0]?.href
  const start = await read(href)
  if (!start) return { login: true }
  const found = find(start)
  if (found) return { href: found }
  // Its search box: a plain form, or the suggestions of stimulus-autocomplete.
  const input = start.page.querySelector('form input[type=search][name], form input[name=q], form input[name=search], form input[name=query]')
  const form = input?.closest('form')
  const suggestions = start.page.querySelector('[data-autocomplete-url-value]')?.dataset.autocompleteUrlValue
  const address = form && !/^post$/i.test(form.getAttribute('method') ?? '') ? form.getAttribute('action') || start.base : suggestions
  if (address && URL.canParse(address, start.base)) {
    const url = new URL(address, start.base)
    url.searchParams.set(form ? input.name : 'q', code)
    const results = url.origin === location.origin && await read(url.href)
    const result = results && find(results)
    if (result) return { href: result }
  }
  const links = [...start.page.querySelectorAll('a[href]')].map(link => link.getAttribute('href'))
  const loggedOut = start.page.querySelector('input[type=password]') || (links.some(link => new RegExp(loginLink, 'i').test(link)) && !links.some(link => /log-?out|sign-?out|d[ée]connexion/i.test(link)))
  return loggedOut ? { login: true } : {}
}

// The documents a page offers, each with its title and what the page says about it.
const documentsInPage = async (href, allowed, bareType, loginLink) => {
  const response = await fetch(href, { credentials: 'include' }).catch(() => null)
  if (!response || [401, 403].includes(response.status) || new URL(response.url).origin !== location.origin) return { login: true }
  if (!response.ok) return { status: response.status }
  const clean = text => (text ?? '').replace(/\s+/g, ' ').trim()
  const read = page => {
    const kind = link => {
      const target = link.getAttribute('href')
      if (!URL.canParse(target, response.url)) return null
      const url = new URL(target, response.url)
      if (url.origin !== location.origin) return null
      const extension = url.pathname.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase()
      if (allowed.includes(extension)) return { url: url.href, extension }
      const bare = url.pathname.match(new RegExp(bareType, 'i'))?.[1]
      if (bare) return { url: url.href, extension: `.${bare.toLowerCase()}` }
      // Only the answer tells the type.
      const downloads = link.hasAttribute('download') || /(^|[/?&=_.-])(download|telecharger|dl)([/?&=_.-]|$)/i.test(url.pathname + url.search)
        || /^\W*(t[ée]l[ée]charger|download(en)?|herunterladen|descargar|scarica)(?!\p{L})/iu.test(link.textContent.trim() || link.title || link.getAttribute('aria-label'))
      return downloads ? { url: url.href, extension: null } : null
    }
    const links = new Map([...page.querySelectorAll('a[href]')].map(link => [link, kind(link)]).filter(([, file]) => file))
    const count = node => new Set([...node.querySelectorAll('a[href]')].map(link => links.get(link)?.url).filter(Boolean)).size
    const documents = new Map()
    for (const [link, file] of links) {
      if (documents.has(file.url)) continue
      // The largest block around the link that is about this file only: a row of a table, an item of a list, a card.
      let card = link
      while (card.parentElement && card.parentElement !== page.body && !card.querySelector('h1, h2, h3, h4, h5, h6') && count(card.parentElement) === 1) card = card.parentElement
      const own = clean(link.textContent)
      const says = /\p{L}{3}/u.test(own.replace(/t[ée]l[ée]charger|download|ouvrir|open|voir|view|fichier|file|pdf|\bici\b|\bhere\b/giu, ''))
      const title = (says && own) || clean(card.querySelector('h1, h2, h3, h4, h5, h6')?.textContent) || clean(card.textContent) || clean(link.title)
      documents.set(file.url, { ...file, title: title.slice(0, 120), about: clean(card.textContent).slice(0, 400) })
    }
    return [...documents.values()]
  }
  const page = new DOMParser().parseFromString(await response.text(), 'text/html')
  let documents = read(page)
  // A page drawn by its own script: what the student sees in the tab.
  if (!documents.length && location.href.split('#')[0] === href.split('#')[0]) documents = read(document)
  const links = [...page.querySelectorAll('a[href]')].map(link => link.getAttribute('href'))
  if (!documents.length && (page.querySelector('input[type=password]') || (links.some(link => new RegExp(loginLink, 'i').test(link)) && !links.some(link => /log-?out|sign-?out|d[ée]connexion/i.test(link))))) return { login: true }
  const types = { 'application/pdf': '.pdf', 'application/zip': '.zip', 'application/msword': '.doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx' }
  // Limit: at most 200 files of unknown type are asked about, a few at a time, so as not to weigh on the site.
  const unknown = documents.filter(file => !file.extension).slice(0, 200)
  for (let index = 0; index < unknown.length; index += 6) {
    await Promise.all(unknown.slice(index, index + 6).map(async file => {
      const answer = await fetch(file.url, { method: 'HEAD', credentials: 'include' }).catch(() => null)
      const name = answer?.headers.get('content-disposition')?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i)?.[1]
      file.extension = answer?.ok ? name?.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase() ?? types[answer.headers.get('content-type')?.split(';')[0]] : null
    }))
  }
  return { documents: documents.filter(file => file.extension) }
}

// Past exams in the languages of the universities around: the words a title or a tag uses.
const examWords = /(?<!\p{L})(ex[aá]m(s|en|ens|enes|ination|inations)?|partiels?|interro(gation)?s?|annales?|mid-?terms?|past papers?|tests? blancs?|mock tests?|(proef)?tentamens?|klausur(en)?|pr[üu]fung(en)?|esam[ei])(?!\p{L})/iu
export function describe(title, about = '', now = new Date()) {
  // Limit: only a year written in the title counts. The date beside it is often the day the file was shared.
  // Not one stuck to capitals: « ELEC2010 » is a course.
  const years = [...title.matchAll(/(?<![\dA-Z])(19|20)\d\d(?!\d)/g)].map(([year]) => Number(year)).filter(year => year <= now.getFullYear() + 1)
  return { exam: examWords.test(`${title} ${about}`), year: years.length ? Math.max(...years) : null }
}

// Courses imported from Moodle often carry the academic year: « ABCD123-202627 », « ABCD123 2026-2027 ».
export function withoutYear(code) {
  const short = code.replace(/[\s_.-]+(?:20)?(\d\d)[\s_./-]*(?:20)?(\d\d)$/, (all, from, to) => Number(to) === Number(from) + 1 ? '' : all).replace(/[\s_.-]+20[2-9]\d$/, '')
  return /\d/.test(short) ? short : code
}

async function findOnSite(url, course, web, anywhere, { add, paths }) {
  const run = await web.open(url.href)
  const coursePage = async () => {
    for (const code of new Set([course.code, withoutYear(course.code)])) {
      const { href } = await run(coursePageInPage, url.href, code, loginLink.source)
      if (href) return href
    }
  }
  const documentsOf = async href => {
    const { documents, status } = await run(documentsInPage, href, [...web.allowed], bareType.source, loginLink.source)
    if (!documents) throw failure(502, `réponse HTTP ${status}`)
    return documents
  }
  // One address for all the courses leads first to this course's own page.
  let page = anywhere ? await coursePage() : url.href
  let documents = page ? await documentsOf(page) : []
  if (!anywhere && !documents.length) {
    page = await coursePage()
    if (page) documents = await documentsOf(page)
  }
  if (!page && anywhere) throw failure(404, `pas de page trouvée pour ${course.code}. Ajoute son adresse exacte dans le cours (Modifier).`)
  // Beside the exams the student already has, wherever they keep them.
  const folders = [...new Set(paths.filter(path => path.includes('/')).map(path => path.split('/')[0]))]
  const exams = folders.find(name => examWords.test(name)) ?? 'Anciens examens'
  for (const file of documents) {
    const about = describe(file.title, file.about)
    const name = file.title.toLowerCase().endsWith(file.extension) ? file.title : file.title + file.extension
    add(fileKey(file.url), file.title, file.url, page, about.exam ? exams : 'Documents partagés', name, { login: true, site: url.host, ...about })
  }
}

// ---------- One course ----------

// `sites`: addresses that serve all the courses. `local`: the files already in the course's folder.
export async function findFiles(course, web, { sites, local = [] } = {}) {
  const known = new Set([...(course.files ?? []).flatMap(file => [fileKey(file.url), fileKey(file.source)]), ...(course.ignored ?? [])].filter(Boolean))
  const usedPaths = new Set((course.files ?? []).map(file => file.path))
  const paths = [...local, ...usedPaths]
  const found = []
  const seen = new Set()
  const add = (key, title, url, source, folder, name, more) => {
    if (!key || seen.has(key)) return
    seen.add(key)
    const extension = name.match(/\.[^.]*$/)?.[0].toLowerCase()
    if (known.has(key) || !web.allowed.has(extension)) return
    let path = [folder, name].filter(Boolean).map(web.safeName).join('/')
    // Two documents often share a title: never mistake a file already there for the new one.
    const taken = path => usedPaths.has(path) || (more && local.includes(path))
    for (let n = 2; taken(path); n++) path = path.replace(/( \(\d+\))?(\.[^.]+)?$/, ` (${n})$2`)
    usedPaths.add(path)
    found.push({ key, title, url, source, path, folder, ...more })
  }
  const errors = []
  const scanned = new Set()
  const pages = [...(course.pages ?? []).map(page => [page, false]), ...(sites ?? []).map(site => [site, true])]
  for (const [page, anywhere] of pages) {
    if (!URL.canParse(page)) continue
    const url = new URL(page)
    if (url.protocol !== 'https:') continue
    try {
      await findOnPage(url, course, web, anywhere, { known, seen, add, scanned, paths })
    } catch (error) {
      if (!error.status) console.error(error)
      errors.push(`${url.host} : ${error.message}`)
    }
  }
  const unseen = (course.files ?? []).filter(file => {
    const key = fileKey(file.source)
    // Only judged on platforms that were actually read this time.
    return key && /\/resource\/\d+$/.test(key) && scanned.has(key.split('/')[0]) && !seen.has(key)
  }).map(file => file.title)
  return { found, unseen, errors }
}

async function findOnPage(url, course, web, anywhere, lists) {
  const courseId = url.pathname.endsWith('/course/view.php') && url.searchParams.get('id')
  if (courseId) return findOnMoodle(url, courseId, web, lists)
  // As anyone sees it. The login window only opens for a page that hides its files.
  const { status, url: address, html } = await web.read(url.href)
  // « example.org » often leads to « www.example.org »: that is where the student's session is.
  const site = new URL(address).host.replace(/^www\./, '') === url.host.replace(/^www\./, '') ? new URL(address) : url
  if (anywhere) return findOnSite(site, course, web, true, lists)
  const locked = [401, 403].includes(status)
  if (!locked && (status < 200 || status > 299)) throw failure(502, `réponse HTTP ${status}`)
  const links = locked ? [] : [...html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)].map(([, href]) => href.replaceAll('&amp;', '&'))
    .filter(href => URL.canParse(href, url)).map(href => new URL(href, url)).filter(link => link.origin === url.origin)
  const files = links.filter(link => web.allowed.has(fileNameOf(link.href).match(/\.[^.]*$/)?.[0].toLowerCase()))
  for (const link of files) lists.add(fileKey(link.href), fileNameOf(link.href), link.href, url.href, 'Site du cours', fileNameOf(link.href))
  const hidden = locked || /<input[^>]+type\s*=\s*["']?password/i.test(html) || links.some(link => bareType.test(link.pathname) || loginLink.test(link.pathname + link.search))
  if (!files.length && hidden) await findOnSite(site, course, web, false, lists)
}

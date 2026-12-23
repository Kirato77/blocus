// Three made-up sites on one HTTPS server, for the tests of the computer and of the phones: a site where students share
// documents, a Moodle, a teacher's page. All but the last want a login, which nobody types: once `login()` is called,
// every session that a browser was given is a known one.
//   node scripts/fake-sites.mjs <folder> <port> <course code>      writes cert.pem in the folder; sessions are known at once
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { join } from 'node:path'

export const recent = new Date().getFullYear() - 1
export const pdf = name => `%PDF-1.4 ${name}`
const documents = [
  // title, tags, address
  [`Examen janvier ${recent}`, 'examen', 'documents/1/pdf'],
  ['Examen juin 2012', 'examen', 'documents/2/pdf'],
  ['Énoncé seconde session', 'examen corrigé', 'documents/3/pdf'],
  [`Synthèse ${recent}`, 'résumé', 'documents/4/original'],
  ['Une page, pas un fichier', 'résumé', 'telecharger.php?id=5'],
]
const row = ([title, tags, address]) => `<li><h3><a href="/fiche/${encodeURIComponent(title)}">${title}</a></h3><time>2030</time>
  ${tags.split(' ').map(tag => `<span>#${tag}</span>`).join('')}<a href="/${address}">Télécharger</a></li>`

export async function startSites({ folder, code, port = 0, names = [] }) {
  const [key, certificate, settings] = ['key.pem', 'cert.pem', 'cert.cnf'].map(name => join(folder, name))
  writeFileSync(settings, `[req]\ndistinguished_name=name\nx509_extensions=v3\nprompt=no\n[name]\nCN=Blocus test\n[v3]\nbasicConstraints=critical,CA:TRUE\nextendedKeyUsage=serverAuth\nsubjectAltName=${['DNS:localhost', 'IP:127.0.0.1', ...names.map(name => `DNS:${name}`)]}\n`)
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-config', settings, '-keyout', key, '-out', certificate], { stdio: 'ignore' })
  // « ESSAI1 » is « essai-1 » on the site, and is not « essai-12 ».
  const slug = code.toLowerCase().replace(/(?=\d)/, '-')
  const requests = []
  let loggedIn = false
  // `byEmail`: its pages also offer a login by email, beside the link to the school's.
  const site = { byEmail: false }
  const server = createServer({ key: readFileSync(key), cert: readFileSync(certificate) }, (request, response) => {
    const url = new URL(request.url, `https://${request.headers.host}`)
    const path = url.pathname
    const session = /session=/.test(request.headers.cookie ?? '')
    if (!session) response.setHeader('set-cookie', 'session=s1; Path=/; HttpOnly; Secure; SameSite=Lax')
    const known = loggedIn && session
    requests.push(path)
    const html = text => response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      .end(`<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width"><body class="${known ? '' : 'notloggedin'}">${text}`)
    const file = (name, type, content) => response.writeHead(200, { 'content-type': type, 'content-disposition': `attachment; filename="${name}"` }).end(content)
    const move = address => response.writeHead(302, { location: address }).end()
    const login = `<a href="/login/ecole?next=/">Connecte-toi</a>${site.byEmail ? '<form method="post" action="/login/email"><input type="email" name="email"></form>' : ''}`
    // The sharing site.
    if (path === '/') return html(known ? '<form action="/recherche"><input type="search" name="q"></form><a href="/cours/autre-h100">AUTRE-H100</a>' : login)
    if (path === '/recherche') return known ? html(url.searchParams.get('q') === code ? `<a href="/cours/${slug}2">Autre cours</a><a href="/cours/${slug}">Le cours</a>` : 'Rien') : move('/login/ecole')
    if (path === `/cours/${slug}`) return html(known ? `<ul>${documents.map(row).join('')}</ul>` : `5 documents ${login}`)
    // As with a school's single login: known there, known here.
    if (path === '/login/index.php' && known) return move('/my/')
    if (path.startsWith('/login')) return html('<input type="password">')
    const id = path.match(/^\/documents\/(\d)\/pdf$/)?.[1]
    if (id) return known ? file(`${id}.pdf`, 'application/pdf', pdf(id)) : move('/login/ecole')
    if (path === '/documents/4/original') return known ? file('synthese.docx', 'application/octet-stream', 'PK synthese') : move('/login/ecole')
    if (path === '/telecharger.php') return known ? html('Une page') : move('/login/ecole')
    // Moodle.
    if (path === '/my/') return known ? html('Tableau de bord<script>window.M = { cfg: { sesskey: "essai", wwwroot: location.origin } }</script>') : move('/login/index.php')
    if (path === '/lib/ajax/service.php') return response.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify([{ data: { courses: [{ fullname: 'Arbres &#38; graphes', shortname: 'ARBRES', viewurl: `${url.origin}/course/view.php?id=5` }] } }]))
    if (path === '/course/resources.php') return html(`<table><tr><td>Semaine 1</td><td><a href="/mod/resource/view.php?id=7"><span class="instancename">Slides 1<span class="accesshide"> Fichier</span></span></a></td></tr>
      <tr><td></td><td><a href="/mod/folder/view.php?id=8">Exercices</a></td></tr></table>`)
    if (path === '/course/view.php') return html('Le cours')
    if (path === '/mod/resource/view.php') return move('/pluginfile.php/1/mod_resource/content/3/slides%201.pdf')
    if (path === '/mod/folder/view.php') return html('<a href="/pluginfile.php/2/mod_folder/content/0/S1/tp1.pdf?forcedownload=1">tp1.pdf</a>')
    if (path.startsWith('/pluginfile.php/')) return known ? file('x.pdf', 'application/pdf', pdf(path)) : move('/login/index.php')
    // The teacher.
    if (path === '/prof/') return html('<a href="notes.pdf">Notes</a> <a href="page.html">Page</a> <a href="/login">Webmail</a>')
    if (path === '/prof/notes.pdf') return file('notes.pdf', 'application/pdf', pdf('notes'))
    response.writeHead(404).end()
  })
  await new Promise(done => server.listen(port, done))
  return Object.assign(site, { port: server.address().port, certificate, requests, login: () => { loggedIn = true }, close: () => { server.close(); server.closeAllConnections() } })
}

if (process.argv[1] === import.meta.filename) {
  const [folder, port, code] = process.argv.slice(2)
  ;(await startSites({ folder, port: Number(port), code })).login()
}

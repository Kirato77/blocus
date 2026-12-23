// Puts the desktop app's page, unchanged but for its <head>, with the phone's adapter in www/. No bundler: plain files.
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const here = import.meta.dirname
const www = join(here, 'www')
const modules = join(here, 'node_modules')
const replaceOnce = (text, from, to) => {
  if (text.split(from).length !== 2) throw new Error(`Expected once in app/index.html: ${from}`)
  return text.replace(from, () => to)
}

let page = (await readFile(join(here, '..', 'app', 'index.html'), 'utf8')).replaceAll('\r\n', '\n')
// Only the page's own scripts run: a « javascript: » link in an imported planner could otherwise reach the API key.
const hashes = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
const policy = [
  "default-src 'none'",
  `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(' ')}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https://api.anthropic.com https://api.github.com",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')
page = replaceOnce(page, '<meta name="viewport" content="width=device-width, initial-scale=1">', `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta http-equiv="Content-Security-Policy" content="${policy}">`)
page = replaceOnce(page, '</head>', `<link rel="stylesheet" href="blocus.css">
  <script src="capacitor.js"></script>
  <script src="blocus.js"></script>
</head>`)

await rm(www, { recursive: true, force: true })
await mkdir(join(www, 'pdfjs'), { recursive: true })
await writeFile(join(www, 'index.html'), page)
for (const name of ['blocus.js', 'blocus.css', 'ancien.html']) await cp(join(here, 'src', name), join(www, name))
await writeFile(join(www, 'capacitor.js'), (await readFile(join(modules, '@capacitor', 'core', 'dist', 'capacitor.js'), 'utf8')).replace(/\n?\/\/# sourceMappingURL=.*$/m, ''))
// .js, because phones do not all know the type of .mjs.
await cp(join(here, '..', 'app', 'sites.mjs'), join(www, 'sites.js'))
// « legacy » runs in older WebViews.
const pdf = join(modules, 'pdfjs-dist')
await cp(join(pdf, 'legacy', 'build', 'pdf.min.mjs'), join(www, 'pdfjs', 'pdf.js'))
await cp(join(pdf, 'legacy', 'build', 'pdf.worker.min.mjs'), join(www, 'pdfjs', 'pdf.worker.js'))
for (const folder of ['wasm', 'standard_fonts']) await cp(join(pdf, folder), join(www, 'pdfjs', folder), { recursive: true })
// Licences travel with what they cover.
await writeFile(join(www, 'LICENCES.txt'), (await Promise.all([
  ['Blocus', join(here, '..', 'LICENSE')],
  ['Capacitor', join(modules, '@capacitor', 'core', 'LICENSE')],
  ['Capacitor plugins', join(modules, '@capacitor', 'filesystem', 'LICENSE')],
  ['PDF.js', join(pdf, 'LICENSE')],
].map(async ([name, path]) => `${name}\n\n${await readFile(path, 'utf8')}`))).join('\n\n----------\n\n'))

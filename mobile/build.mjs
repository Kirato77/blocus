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
for (const name of ['sites', 'course-text']) await cp(join(here, '..', 'app', `${name}.mjs`), join(www, `${name}.js`))
await cp(join(here, 'src', 'stylet.mjs'), join(www, 'stylet.js'))
// « legacy » runs in older WebViews.
const pdf = join(modules, 'pdfjs-dist')
await cp(join(pdf, 'legacy', 'build', 'pdf.min.mjs'), join(www, 'pdfjs', 'pdf.js'))
await cp(join(pdf, 'legacy', 'build', 'pdf.worker.min.mjs'), join(www, 'pdfjs', 'pdf.worker.js'))
for (const folder of ['wasm', 'standard_fonts']) await cp(join(pdf, folder), join(www, 'pdfjs', folder), { recursive: true })
// Android's serif font lacks half of the mathematical signs (₁, ⟨, ⊆…) and shows empty boxes. The first holds the signs,
// the two others the letters written small, above or below the line.
const fonts = join(modules, '@fontsource')
await mkdir(join(www, 'polices'))
for (const [name, file] of [['stix-two-math', 'latin'], ['noto-serif', 'latin-ext'], ['noto-serif', 'math']]) {
  await cp(join(fonts, name, 'files', `${name}-${file}-400-normal.woff2`), join(www, 'polices', `${name}-${file}.woff2`))
}
// Licences travel with what they cover.
await writeFile(join(www, 'LICENCES.txt'), (await Promise.all([
  ['Blocus', join(here, '..', 'LICENSE')],
  ['Capacitor', join(modules, '@capacitor', 'core', 'LICENSE')],
  ['Capacitor plugins', join(modules, '@capacitor', 'filesystem', 'LICENSE')],
  ['PDF.js', join(pdf, 'LICENSE')],
  ['STIX Two Math', join(fonts, 'stix-two-math', 'LICENSE')],
  ['Noto Serif', join(fonts, 'noto-serif', 'LICENSE')],
].map(async ([name, path]) => `${name}\n\n${await readFile(path, 'utf8')}`))).join('\n\n----------\n\n'))

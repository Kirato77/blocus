// The phone must accept, refuse and rename exactly what the computer does: same names in, same names out.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import vm from 'node:vm'

process.env.BLOCUS_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'blocus-mobile-'))
const server = await import('../app/server.mjs')

const nothing = () => new Proxy(() => {}, { get: (_, name) => name === 'then' ? undefined : nothing(), apply: () => nothing() })
const viewport = { width: 390, height: 844, scale: 1, addEventListener() {} }
const window = { fetch() {}, addEventListener() {}, visualViewport: viewport, Capacitor: { getPlatform: () => 'android' },
  capacitorExports: { registerPlugin: () => new Proxy({}, { get: () => async () => ({}) }), SystemBars: { setStyle: async () => {} } } }
vm.runInNewContext(readFileSync(join(import.meta.dirname, 'src', 'blocus.js'), 'utf8'), { window, URL, Set, Map, setTimeout, TextEncoder,
  document: { documentElement: { dataset: {} }, addEventListener() {} }, MutationObserver: class { observe() {} } })
const { safeName, writePath, readPath } = window.blocusMobile.rules

// The page has its own copy, to match names without asking.
const page = readFileSync(join(import.meta.dirname, '..', 'app', 'index.html'), 'utf8').match(/function safeName\(name\) \{[^]*?\n    \}/)[0]
const inPage = vm.runInNewContext(`(${page})`, { TextEncoder })
const base = resolve(tmpdir(), 'cours')
const onComputer = (action, path) => { try { return relative(base, action(base, path)).split(sep).join('/') } catch (error) { return error.status } }
const onPhone = (action, path) => { try { return action(path) } catch (error) { return error.status } }
const paths = ['a.png', 'Schémas/a.svg', 'Sche\u0301mas/a.svg', '.schemas/a.svg', '../../a.png', 'a/../b.png', 'a/../../b.png', '/etc/a.png', '..', '', 'a', 'a.exe', 'a.html', 'C:\\x\\a.png',
  'CON.txt', 'x/ .pdf', 'a?.pdf', '.png', 'a//b.pdf', `${'x'.repeat(300)}.pdf`, `${'課'.repeat(120)}.pdf`, `${'📚'.repeat(90)}.pdf`, `a.${'b'.repeat(300)}`, 'a.PNG', 'x\u0000.pdf', './a.pdf']
for (const path of paths) {
  assert.equal(safeName(path), server.safeName(path), `safeName(${path})`)
  assert.equal(inPage(path), server.safeName(path), `safeName(${path}) in the page`)
  assert.equal(onPhone(writePath, path), onComputer(server.writeTarget, path), `writePath(${path})`)
  // Windows reads a backslash as a folder; the phone never does.
  if (!path.includes('\\')) assert.equal(onPhone(readPath, path), onComputer(server.readTarget, path), `readPath(${path})`)
}
// The statement of an exercise in a sheet of exercises: never its solution, and nothing rather than a doubt.
const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
const { findStatement, numbersOf } = await import('./src/stylet.mjs')
const { exercises, textPdf } = await import('./tests/fixtures.mjs')
for (const [title, numbers] of [['TP 1 · Ex. 1, 3 · Titre', '1 3'], ['Janvier 2025 · Q1-Q3', '1 2 3'], ['Exercice 2.5.3', '2.5.3'], ['Question 4 et 6', '4 6'], ['Preuve du théorème 2', '']]) assert.equal(numbersOf(title).join(' '), numbers, title)
// Which lines are inside, by their first word.
const statement = async (pages, title, cited = [1]) => {
  const pdf = await getDocument({ data: new Uint8Array(Array.isArray(pages) ? textPdf(pages) : pages), verbosity: 0 }).promise
  const frames = await findStatement(pdf, title, cited)
  const words = []
  for (const { page, y, h } of frames ?? []) {
    for (const { str, transform } of (await (await pdf.getPage(page)).getTextContent()).items) if (str && 842 - transform[5] > 842 * y && 842 - transform[5] < 842 * (y + h)) words.push(str.split(' ').slice(0, 2).join(' '))
  }
  await pdf.loadingTask.destroy()
  return frames && words.join(' | ')
}
const lines = (...texts) => texts.map((text, index) => [60, 760 - 20 * index, 11, text])
const solved = [lines('Exercice 1. Un pgcd.', 'a) Avec 12.', 'Exercice 2. Un ppcm.', 'Solution. Il vaut 36.', 'Exercice 3. Une phrase.')]
assert.equal(await statement(solved, 'Ex. 2'), 'Exercice 2.')
assert.equal(await statement(exercises(), 'Ex. 1-2'), 'Exercice 1. | a) Combien | b) Est-il | Exercice 2.')
assert.equal(await statement(solved, 'Ex. 1'), null, 'no word says where the solution of this one starts')
assert.equal(await statement(solved, 'Ex. 7'), null)
assert.equal(await statement(solved, 'Ex. 2', []), null, 'no page cited, nothing to go by')
assert.equal(await statement([lines('1. Un arbre.', 'a) Le dessiner.', '2. Un cycle.', '3. Une route.')], 'Q1'), '1. Un | a) Le')
assert.equal(await statement([lines('4. Lire ce code.', '1 import a', '5 print(a)', '6 print(b)', '5. Un cycle.')], 'Q4'), '4. Lire | 1 import | 5 print(a) | 6 print(b)', 'a line of code is no exercise')
assert.equal(await statement([lines('Question 1. Un long', 'texte'), lines('qui continue', 'Question 2. Un cycle.')], 'Q1'), 'Question 1. | texte | qui continue')
assert.equal(await statement(exercises(), 'TP 1 · Ex. 1 · Des sommets'), 'Exercice 1. | a) Combien | b) Est-il')
console.log('Mobile tests OK')
process.exit(0)

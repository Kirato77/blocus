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
vm.runInNewContext(readFileSync(join(import.meta.dirname, 'src', 'blocus.js'), 'utf8'), { window, URL, Set, Map, setTimeout,
  document: { documentElement: { dataset: {} }, addEventListener() {} }, MutationObserver: class { observe() {} } })
const { safeName, writePath, readPath } = window.blocusMobile.rules

const base = resolve(tmpdir(), 'cours')
const onComputer = (action, path) => { try { return relative(base, action(base, path)).split(sep).join('/') } catch (error) { return error.status } }
const onPhone = (action, path) => { try { return action(path) } catch (error) { return error.status } }
const paths = ['a.png', 'Schémas/a.svg', 'Sche\u0301mas/a.svg', '.schemas/a.svg', '../../a.png', 'a/../b.png', 'a/../../b.png', '/etc/a.png', '..', '', 'a', 'a.exe', 'a.html', 'C:\\x\\a.png',
  'CON.txt', 'x/ .pdf', 'a?.pdf', '.png', 'a//b.pdf', `${'x'.repeat(300)}.pdf`, 'a.PNG', 'x\u0000.pdf', './a.pdf']
for (const path of paths) {
  assert.equal(safeName(path), server.safeName(path), `safeName(${path})`)
  assert.equal(onPhone(writePath, path), onComputer(server.writeTarget, path), `writePath(${path})`)
  // Windows reads a backslash as a folder; the phone never does.
  if (!path.includes('\\')) assert.equal(onPhone(readPath, path), onComputer(server.readTarget, path), `readPath(${path})`)
}
console.log('Mobile tests OK')
process.exit(0)

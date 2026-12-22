// Builds dist/blocus-<os>-<arch>[.exe]: the Node binary running this script, with app/server.mjs and
// app/index.html inside (Node single executable application). Needs Node 26 or newer (--build-sea).
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform
const output = join('dist', `blocus-${system}-${process.arch}${process.platform === 'win32' ? '.exe' : ''}`)
mkdirSync(join(root, 'dist'), { recursive: true })
const config = join(root, 'dist', 'sea-config.json')
writeFileSync(config, JSON.stringify({
  main: 'app/server.mjs',
  mainFormat: 'module',
  output,
  assets: { 'index.html': 'app/index.html' },
  disableExperimentalSEAWarning: true,
  // A code cache or snapshot ties the blob to one build of Node; the plain script runs anywhere.
  useCodeCache: false,
  useSnapshot: false,
}, null, 2))
// The official Linux binary carries debug symbols: a stripped copy makes the download about 30 MB smaller.
let node = process.execPath
if (process.platform === 'linux') {
  node = join(root, 'dist', 'node-stripped')
  copyFileSync(process.execPath, node)
  execFileSync('strip', [node], { stdio: 'inherit' })
}
execFileSync(node, ['--build-sea', config], { cwd: root, stdio: 'inherit' })
if (node !== process.execPath) rmSync(node)
console.log(output)

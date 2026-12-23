// Puts tests/ios.js in the web files that the simulator build is about to take (after « cap sync ios »).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { desktopExport, exercises, slides } from './fixtures.mjs'

const site = join(import.meta.dirname, '..', 'ios', 'App', 'App', 'public')
const fixtures = { desktop: desktopExport(), slides: slides().toString('base64'), exercises: exercises().toString('base64') }
writeFileSync(join(site, 'essai.js'), `window.FIXTURES = ${JSON.stringify(fixtures)};\n${readFileSync(join(import.meta.dirname, 'ios.js'), 'utf8')}`)
const page = readFileSync(join(site, 'index.html'), 'utf8')
const adapter = '<script src="blocus.js"></script>'
if (!page.includes(adapter)) throw new Error('index.html has changed')
writeFileSync(join(site, 'index.html'), page.replace(adapter, `<script src="essai.js"></script>\n  ${adapter}`))

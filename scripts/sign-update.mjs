// Signs the update lists of a release (see app/update.mjs):
//   BLOCUS_SIGNING_KEY="$(cat key.pem)" node scripts/sign-update.mjs dist/latest.yml dist/latest-linux.yml
// Each listed file must sit next to its list and match its SHA-512. The signature is checked against the key the app
// ships with (or BLOCUS_UPDATE_KEY, for tests), so a wrong secret fails here and not on the students' machines.
import { createHash, createPublicKey, sign } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'
import { releaseKey, signedBy, signedText } from '../app/update.mjs'

export function signUpdate(list, privateKey, publicKey = createPublicKey(releaseKey)) {
  const text = readFileSync(list, 'utf8')
  const info = load(text)
  if ('signature' in info) throw new Error(`${list} is already signed`)
  if (!info.files?.length) throw new Error(`${list} lists no file`)
  for (const file of info.files) {
    const sha512 = createHash('sha512').update(readFileSync(join(dirname(list), file.url))).digest('base64')
    if (sha512 !== file.sha512) throw new Error(`${file.url} does not match ${list}`)
  }
  const signature = sign(null, Buffer.from(signedText(info.version, info.files)), privateKey).toString('base64')
  writeFileSync(list, `${text.trimEnd()}\nsignature: ${signature}\n`)
  if (!signedBy(load(readFileSync(list, 'utf8')), publicKey)) throw new Error(`${list}: the signing key is not the one the app trusts`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const key = process.env.BLOCUS_SIGNING_KEY
  if (!key || process.argv.length < 3) throw new Error('Usage: BLOCUS_SIGNING_KEY=<private key PEM> node scripts/sign-update.mjs <latest.yml>...')
  const publicKey = process.env.BLOCUS_UPDATE_KEY ? createPublicKey(process.env.BLOCUS_UPDATE_KEY) : undefined
  for (const list of process.argv.slice(2)) {
    signUpdate(list, key, publicKey)
    console.log(`Signed ${list}`)
  }
}

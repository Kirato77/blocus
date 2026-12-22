// What makes an update trustworthy. Each release lists its files with their SHA-512 in latest.yml (Windows),
// latest-linux.yml (Linux) and latest-mac.yml (macOS), and signs that list with the release key: its private half lives
// only in the repository's Actions secrets. The app checks the signature before downloading, then the updater checks the
// download against the signed SHA-512. A forged or altered list or file is never installed.
import { verify } from 'node:crypto'

export const releaseKey = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAEWHWQGvF7EeSV3w/UtlsiuYDjef9Mi8717DqdyNcv3I=
-----END PUBLIC KEY-----
`

// The signed text: the version, then each file's name and SHA-512.
export const signedText = (version, files) => ['blocus-update', version, ...files.map(file => `${file.url} ${file.sha512}`)].join('\n')

export function signedBy(info, key) {
  if (typeof info?.version !== 'string' || typeof info.signature !== 'string' || !Array.isArray(info.files) || !info.files.length) return false
  // The updater would also download the « packages » of a list, which the signature does not cover.
  if (info.packages) return false
  try {
    return verify(null, Buffer.from(signedText(info.version, info.files)), key, Buffer.from(info.signature, 'base64'))
  } catch {
    return false
  }
}

// electron-builder hook, Linux only: starts the app through a small launcher script.
// Ubuntu 23.10+ lets apps without an AppArmor profile create user namespaces but not use them, so Chromium's sandbox
// fails and an AppImage cannot carry the setuid fallback: Electron would stop at once. The launcher turns the sandbox
// off on those systems only. (The AppImage's own AppRun already does the same where user namespaces are missing.)
const { chmod, rename, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

const launcher = name => `#!/bin/sh
here=$(dirname "$(readlink -f "$0")")
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = 1 ]; then
  exec "$here/${name}.bin" --no-sandbox "$@"
fi
exec "$here/${name}.bin" "$@"
`

exports.default = async context => {
  if (context.electronPlatformName !== 'linux') return
  const name = context.packager.executableName
  const binary = join(context.appOutDir, name)
  await rename(binary, `${binary}.bin`)
  await writeFile(binary, launcher(name))
  await chmod(binary, 0o755)
}

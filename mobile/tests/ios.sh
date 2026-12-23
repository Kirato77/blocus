#!/bin/bash
# End-to-end check on a booted simulator: bash tests/ios.sh <App.app>. Screenshots go to tests/ecrans/.
set -euo pipefail
app="$1"
id=io.github.kirato77.blocus
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/ecrans"
xcrun simctl install booted "$app"
essai="$(xcrun simctl get_app_container booted "$id" data)/Library/essai"
# The made-up sites that part 4 reads; the simulator trusts their certificate and shares this Mac's network.
sites="$(mktemp -d)"
node "$here/../../scripts/fake-sites.mjs" "$sites" 8444 ESSAI1 &
trap 'kill %1' EXIT
until [ -s "$sites/cert.pem" ]; do sleep 0.2; done
xcrun simctl keychain booted add-root-cert "$sites/cert.pem"
for part in 1 2 3 4 5; do
  [ "$part" = 3 ] && xcrun simctl ui booted appearance dark
  xcrun simctl launch booted "$id"
  for _ in $(seq 720); do
    for wanted in "$essai"/*.ecran; do
      [ -e "$wanted" ] || continue
      xcrun simctl io booted screenshot "$here/ecrans/ios-$(basename "$wanted" .ecran).png" 2>/dev/null
      rm "$wanted"
    done
    if [ -e "$essai/attend" ]; then
      rm "$essai/attend"
      node "$here/computer.mjs" 'Du téléphone' > "$sites/ordinateur" &
      computer=$!
    fi
    [ -e "$essai/$part.fini" ] && break
    sleep 0.5
  done
  if [ "$(cat "$essai/$part.fini" 2>/dev/null)" != OK ]; then
    echo "Part $part failed:"
    cat "$essai/$part.fini" 2>/dev/null || xcrun simctl io booted screenshot "$here/ecrans/ios-echec.png"
    exit 1
  fi
  echo "• part $part"
  cat "$essai"/*.reseau 2>/dev/null || true
  xcrun simctl terminate booted "$id"
done
wait "$computer" || { cat "$sites/ordinateur"; exit 1; }
cat "$sites/ordinateur"
# The same number was on both screens.
grep -qxF "number $(cat "$essai/nombre")" "$sites/ordinateur"
echo 'iOS test OK'

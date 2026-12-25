#!/usr/bin/env bash
# The app's own days at the listed places, both Asrs, against the native method given what the app hands it.
#
#   npx tsx contract-tests/native-methods/all-days.mts ../mihrab-methods /tmp/days
#   contract-tests/native-methods/as-the-app.sh /tmp/days /tmp/app-days
#
# One run of jest for each time zone there are places in, eight at a time.
set -euo pipefail
cd "$(dirname "$0")/../.."
listed="$1" out="$2"
mkdir -p "$out"
node -e '
  const fs = require("fs"), z = new Set();
  for (const f of fs.readdirSync(process.argv[1])) if (f.endsWith(".json")) for (const p of JSON.parse(fs.readFileSync(process.argv[1] + "/" + f)).places) z.add(p.tz);
  console.log([...z].join("\n"))' "$listed" |
  xargs -P 8 -I{} env TZ={} MIHRAB_LISTED_DAYS="$listed" MIHRAB_APP_DAYS="$out" npx jest --silent --forceExit nativeAsTheApp -t 'written out' > "$out/jest.log" 2>&1
bin="$(mktemp -d)"
trap 'rm -rf "$bin"' EXIT
cp contract-tests/native-methods/as-the-app.swift "$bin/main.swift"
swiftc -O -o "$bin/check" ios/Methods/*.swift ios/Methods/NativeDays/*.swift "$bin/main.swift"
"$bin/check" "$out"

#!/usr/bin/env bash
# The app against mihrab-methods, every authority, every place, every certified day.
#   tools/app-vs-methods/run.sh [authority…]      METHODS_DIR (default ../mihrab-methods), OUT (default /tmp/avm), AVM_LIVE=1
set -euo pipefail
cd "$(dirname "$0")/../.."
unset NODE_ENV
export METHODS_DIR="${METHODS_DIR:-../mihrab-methods}" OUT="${OUT:-/tmp/avm}"
rm -rf "$OUT" && mkdir -p "$OUT"
# AVM_LIVE=1 (the workflow): take the renewed correction lists as a phone would. Writes $OUT/waiting.json either way.
node tools/app-vs-methods/live-lists.js "$METHODS_DIR" ${AVM_LIVE:+--apply}
npx tsx tools/app-vs-methods/expected.ts "$@"
zones=$(node -e '
  const fs = require("fs"), p = require("path"), o = process.env.OUT, z = new Set();
  for (const f of fs.readdirSync(o)) if (/^[a-z]+\.json$/.test(f))
    for (const v of Object.values(JSON.parse(fs.readFileSync(p.join(o, f))).places ?? {})) z.add(v.tz);
  console.log([...z].sort().join("\n"));')
for z in $zones; do
  echo "── $z"
  TZ="$z" AVM_TZ="$z" npx jest -c tools/app-vs-methods/jest.config.js --silent 2>&1 | grep -E '✓|✕|Tests:|Error' || true
done
npx tsx tools/app-vs-methods/report.ts

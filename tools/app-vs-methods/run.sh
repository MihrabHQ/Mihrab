#!/usr/bin/env bash
# The app against mihrab-methods, every authority, every place, every certified day.
#   tools/app-vs-methods/run.sh [authority…]      METHODS_DIR (default ../mihrab-methods), OUT (default /tmp/avm), AVM_LIVE=1
set -euo pipefail
cd "$(dirname "$0")/../.."
unset NODE_ENV
export METHODS_DIR="${METHODS_DIR:-../mihrab-methods}" OUT="${OUT:-/tmp/avm}"
rm -rf "$OUT" && mkdir -p "$OUT"
# AVM_LIVE=1 (the workflow): take the renewed correction lists as a phone would. Writes $OUT/waiting.json either way.
node tools/app-vs-methods/live-lists.ts "$METHODS_DIR" ${AVM_LIVE:+--apply}
npx tsx tools/app-vs-methods/expected.ts "$@"
# The zones, the one with most days first, so the long ones are not left to the end.
zones=$(node -e '
  const fs = require("fs"), p = require("path"), o = process.env.OUT, z = new Map();
  for (const f of fs.readdirSync(o)) if (/^[a-z]+\.json$/.test(f))
    for (const v of Object.values(JSON.parse(fs.readFileSync(p.join(o, f))).places ?? {})) z.set(v.tz, (z.get(v.tz) ?? 0) + Object.keys(v.days).length);
  console.log([...z].sort((a, b) => b[1] - a[1]).map(x => x[0]).join("\n"));')
# Each zone is a phone of its own (TZ), so they run side by side: AVM_JOBS at a time
# (the machine's cores, six at most). A zone that failed is found by the report, which wants every result.
zone() {
  local said
  said=$(TZ="$1" AVM_TZ="$1" npx jest -c tools/app-vs-methods/jest.config.ts --silent --runInBand 2>&1 | grep -E '✓|✕|Tests:|Error' || true)
  printf '── %s  %s\n' "$1" "$said"
}
export -f zone
cores=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 2)
echo "$zones" | xargs -P "${AVM_JOBS:-$((cores > 6 ? 6 : cores))}" -I{} bash -c 'zone "$1"' _ {}
npx tsx tools/app-vs-methods/report.ts

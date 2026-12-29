#!/bin/sh
# What the night and a release ask of the built pages, asked here before a
# push: what the app weighs, every page in three languages on a small phone and
# in a computer's window, and Mihrab Web from its welcome to its tabs.
#
#   sh scripts/pages-check.sh                     always
#   sh scripts/pages-check.sh --if-pages-changed  only when something they are
#                                                 made of has changed
#
# Most red nights of December 2026 were one of these, found a day late. About
# three minutes; the browser is not shown. `npm run preflight` runs it with
# --if-pages-changed. Under CI it does nothing: nightly.yml and desktop.yml do
# the same there.
#
# Not here, because they need the app itself: the flows on a phone (`npm run
# e2e`, on an emulator) and two copies of the desktop app (sync-pair.ts).
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
unset NODE_ENV

if [ "${CI:-}" != "" ]; then
  echo "pages-check: under CI, where nightly.yml and desktop.yml do this — skipped"
  exit 0
fi
if [ "${1:-}" = "--if-pages-changed" ]; then
  BASE="$(git rev-parse --verify -q origin/main || true)"
  CHANGED="$( { [ -n "$BASE" ] && git diff --name-only "$BASE" HEAD; git diff --name-only HEAD; git ls-files --others --exclude-standard; } 2>/dev/null | sort -u)"
  if ! printf '%s\n' "$CHANGED" | grep -Eq '^(src/|assets/|desktop/|patches/|App\.tsx$|index\.js$|metro\.config\.js$|babel\.|package(-lock)?\.json$)'; then
    echo "pages-check: nothing the pages are made of has changed — skipped"
    exit 0
  fi
fi
if [ ! -d desktop/node_modules/playwright-core ]; then
  echo "pages-check: NOT RUN. It needs the desktop's packages and a browser, once:"
  echo "  npm ci --prefix desktop --include=dev && (cd desktop && npx playwright-core install chromium)"
  exit 0
fi

OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT INT TERM

# Everything runs, and everything wrong is said, before it fails.
bad=0
node scripts/ci/budgets.ts bundle || bad=1
(cd desktop && npx rspack build --mode production --env web >"$OUT/build" 2>&1) || { cat "$OUT/build"; exit 1; }
node scripts/ci/budgets.ts web || bad=1

cd desktop
pids=""
start() { # start <name> <command…>
  name="$1"; shift
  "$@" >"$OUT/$name" 2>&1 &
  pids="$pids $!:$name"
}
for lang in en de ar; do
  start "$lang, small phone" node scripts/large-text.ts "$lang"
  start "$lang, wide window" node scripts/large-text.ts "$lang" --wide
done
IFS_WAS="$IFS"
IFS='
'
for p in $(printf '%s' "$pids" | sed 's/ \([0-9]*:\)/\
\1/g'); do
  [ -n "$p" ] || continue
  if wait "${p%%:*}"; then echo "✓ ${p#*:}"; else echo "✗ ${p#*:}"; cat "$OUT/${p#*:}"; bad=1; fi
done
IFS="$IFS_WAS"
if node scripts/web-check.ts chromium >"$OUT/web" 2>&1; then echo "✓ Mihrab Web"; else echo "✗ Mihrab Web"; cat "$OUT/web"; bad=1; fi
exit "$bad"

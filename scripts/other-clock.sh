#!/bin/sh
# The tests a clock can change, on the clock this machine is not on. CI's
# machines are on UTC and the maintainer's is in Stockholm, and some tests run
# on one of them only: a sample written here was twice found stale by CI
# (alertsPosted, December 2026). A minute.
set -eu
cd "$(dirname "$0")/.."
unset NODE_ENV
[ "$(date +%z)" = "+0000" ] && TZ=Europe/Stockholm || TZ=UTC
export TZ
echo "the tests that have to do with dates, in $TZ"
node scripts/ci/date-tests.ts | xargs npx jest --ci --silent --runTestsByPath

#!/usr/bin/env bash
# Runs a command, and runs it again where only the network was at fault: a
# registry that turned the runner away (Maven answers a busy runner with 429)
# or a connection that broke. Anything else fails at once, as it should.
#
#   scripts/ci/again.sh ./gradlew test
#
# Three attempts, a minute and then three between them (AGAIN_WAITS).
set -uo pipefail
waits=(${AGAIN_WAITS:-60 180})
said="$(mktemp)"
trap 'rm -f "$said"' EXIT
for ((n = 0; ; n++)); do
  "$@" 2>&1 | tee "$said"
  status=${PIPESTATUS[0]}
  [ "$status" -eq 0 ] && exit 0
  [ "$n" -lt "${#waits[@]}" ] || exit "$status"
  grep -qE 'status code (429|5[0-9]{2})|Too Many Requests|Could not (GET|HEAD) |Connection (reset|refused|timed out)|Read timed out|SocketTimeoutException|UnknownHostException|ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|Temporary failure (in name resolution|resolving)|HTTP/?[0-9.]* (429|50[234])' "$said" || exit "$status"
  echo "::notice::The network let \`$1\` down; again in ${waits[$n]} s."
  sleep "${waits[$n]}"
done

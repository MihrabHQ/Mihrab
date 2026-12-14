#!/usr/bin/env bash
# Runs a command with an unlocked GNOME keyring, for Linux CI.
#
# The desktop app keeps the sync identity in the OS keyring and refuses to
# keep it anywhere else (services.js, SENSITIVE_KEYS). A CI runner has no
# usable keyring, so Chromium falls back to `basic_text` and sync has no
# identity to show. This gives the run a real Secret Service: a D-Bus
# session, a keyring unlocked with a throwaway password, and Chromium told
# to use it (MIHRAB_PASSWORD_STORE, read by the scripts that launch the app).
#
#   dbus-run-session -- bash scripts/ci-keyring.sh node scripts/sync-pair.js
set -euo pipefail

if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ]; then
  echo "ci-keyring: run me under dbus-run-session" >&2
  exit 2
fi

# A keyring folder of our own. A login keyring already on the machine,
# under a password we do not know, would stay locked: libsecret then gets
# no answer and Chromium quietly goes back to basic_text.
export XDG_DATA_HOME="$(mktemp -d)"

# A new login keyring, unlocked; the password only lives as long as the run.
printf 'mihrab-ci' | gnome-keyring-daemon --unlock --components=secrets --replace >/dev/null
eval "$(gnome-keyring-daemon --start --components=secrets)"
export GNOME_KEYRING_CONTROL
export MIHRAB_PASSWORD_STORE=gnome-libsecret

# Prove it before the app depends on it: one secret in, the same one out.
if command -v secret-tool >/dev/null; then
  printf 'ok' | timeout 20 secret-tool store --label='Mihrab CI check' mihrab ci-check
  got="$(timeout 20 secret-tool lookup mihrab ci-check || true)"
  if [ "$got" != "ok" ]; then
    echo "ci-keyring: the keyring did not keep a secret (got '$got')" >&2
    exit 1
  fi
  echo "ci-keyring: secret service answering"
fi

exec "$@"

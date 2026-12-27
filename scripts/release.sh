#!/bin/bash
# Cut a release, in an order that cannot strand one.
#
#   ./scripts/release.sh 2.13.2              # the whole thing
#   ./scripts/release.sh 2.13.2 --dry-run    # everything up to the first
#                                            #   irreversible step, then stop
#   ./scripts/release.sh --unreleased        # what is on main and has never
#                                            #   shipped
#
#   SKIP_CATALYST=1 ./scripts/release.sh 2.13.2
#                                            # ship Android + iOS WITHOUT
#                                            #   the Mac; Mac stays on
#                                            #   whatever shipped last
#
# ── SKIP_CATALYST, AND WHY IT IS AN ENV VAR AND NOT A FLAG ────────────
#
# Xcode 27 made a macOS deployment target below 12.0 a build error, and
# this project's Catalyst build reported 10.15 — so the Mac could not be
# built at all on 2026-09-16, with Android and iOS both ready and gated
# green. (The cause was found on 2026-09-29: iOS 15.1 has no entry in the
# SDK's iOS-to-Catalyst version map; see build-catalyst.sh. It is fixed,
# and this switch stays for the next thing that stops the Mac alone.)
#
# The honest options were to hold the whole release for the Mac or to
# ship the two platforms that work. This is the second, made explicit:
# it is an environment variable rather than a flag because it must be
# typed deliberately every time and can never be a default, and it prints
# what it is giving up rather than going quiet about it.
#
# WHAT IT SKIPS, all of it together — the Catalyst build, the signing and
# notarization gates that read the zip, the zip as a release asset, and
# the Homebrew tap bump. The cask is NOT touched: it keeps pointing at
# the last version that actually has a Mac zip, which is what keeps
# `brew install mihrab` working. verify-release.sh WILL report the Mac as
# behind, and that is correct rather than a failure to explain away.
#
# ── WHY THIS EXISTS ───────────────────────────────────────────────────
#
# It replaces a thirteen-step checklist in docs/DISTRIBUTION.md that was
# run by hand every time. Every release incident this project has had came
# from that: not from anyone being careless, but from a list of steps being
# the wrong tool for a job with an irreversible step in the middle of it.
#
#   • 2.11.0 SHIPPED AD-HOC SIGNED. `SIGN_IDENTITY` was not set, a gate
#     written `!= "-"` let it through, and codesign silently dropped every
#     entitlement: no App Group so no widget data, no widget host so
#     nothing in the gallery, no Keychain so a brand-new sync identity that
#     orphaned the old device's file in every shared folder. Signature
#     verification passed. Notarization was never reached. The checklist
#     did not mention signing at all.
#
#   • A TAG WAS PUSHED BEFORE `main` LANDED. The push failed, the tag did
#     not, and a pushed tag must never be moved — so the history had to be
#     merged around it rather than rebased.
#
#   • PLAY REJECTED THE RELEASE NOTES for being over 500 characters, and
#     that was found by `verify-release.sh` AFTER the tag and the GitHub
#     release were already public. It is a thing you can know before you
#     start.
#
#   • FIXES SAT ON `main` FOR DAYS, released to nobody, because nothing
#     ever said so out loud. Hence `--unreleased`, and hence the log this
#     prints before it asks for anything.
#
#   • macOS WIDGETS FROZE ON EVERY UPGRADE and the cask postflight that
#     fixes it was not in any checklist, because the checklist predates
#     the Mac build entirely.
#
# ── THE ONE RULE ──────────────────────────────────────────────────────
#
# Everything that can fail happens BEFORE anything that cannot be undone.
# Tests, changelog limits, signing, the built artifacts' own version
# stamps — all of it is checked while the only cost of stopping is your
# time. `git push`, the tag, the GitHub release and the tap come after,
# in that order, because each is recoverable only by the one before it
# having already succeeded.
set -uo pipefail

# CocoaPods dies on a non-UTF-8 locale ("Unicode Normalization not
# appropriate for ASCII-8BIT"), and a release started from a shell with no
# LANG — a launchd job, ssh, an agent's process — has none. 2.38.0 lost an
# attempt to it at the Catalyst step.
export LANG="${LANG:-en_US.UTF-8}"
export LC_ALL="${LC_ALL:-$LANG}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# ── A SESSION OF ITS OWN ───────────────────────────────────────────────
#
# 2.45.0 lost two attempts to where it was started from, not to anything
# it checked. It was started with `nohup … &` from a shell with no
# terminal (an agent's command runner), and when that shell's process
# group was torn down the release went with it, in the middle of the
# tests: no stop line, jest left running as orphans, and the attempts log
# blaming jest. nohup only ignores the hangup; it does not take the
# process out of the group that gets killed.
#
# So a release runs from a terminal, or inside screen or tmux, which give
# it a session that outlives whatever started it. With neither it stops
# here, before writing anything, and says the command that would work.
# `--unreleased` only reads, and runs anywhere. RELEASE_ANYWHERE=1 is for
# a caller that has given it its own session some other way.
if [ "${1:-}" != "--unreleased" ] && [ "${RELEASE_ANYWHERE:-0}" != "1" ] \
   && ! [ -t 0 ] && [ -z "${STY:-}" ] && [ -z "${TMUX:-}" ]; then
  {
    printf '  ✗ %s\n' "no terminal, and not inside screen or tmux: a release started here dies with the shell that started it."
    printf '    %s\n' "Start it in its own session and follow the log:"
    printf '      %s\n' "screen -dmS mihrab-release bash -c 'cd \"$ROOT\" && ./scripts/release.sh $* 2>&1 | tee /tmp/mihrab-release.log; echo EXIT \${PIPESTATUS[0]} | tee -a /tmp/mihrab-release.log'"
    printf '      %s\n' "tail -f /tmp/mihrab-release.log"
    printf '    %s\n' "If it asks a question (it can, before an iOS upload), answer it in the session: screen -r mihrab-release"
  } >&2
  exit 1
fi

# ── WHAT CUTS IT ──────────────────────────────────────────────────────
#
# scripts/release/, in TypeScript, run by Node itself (type stripping, Node
# 22.6 or later): nothing to install. It began as a port of the shell script
# that stood here, which decided for two releases with the TypeScript beside
# it, then stood by for five more (2.45.1 to 2.47.0) without being needed.
# The shell is in the history before 25 December 2026.
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 6) ? 0 : 1)' 2>/dev/null; then
  echo "✗ the release tool needs Node 22.6 or later and this is $(node --version 2>/dev/null || echo 'no Node')" >&2
  exit 1
fi
exec node --experimental-strip-types --no-warnings "$ROOT/scripts/release/main.ts" release "$@"

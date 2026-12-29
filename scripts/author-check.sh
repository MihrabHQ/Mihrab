#!/bin/sh
# Commits made here must be the maintainer's on GitHub, which goes by the
# email address. In December 2026 this folder's git had the workflows' address
# (actions@users.noreply.github.com) for five days, and 258 of his commits are
# shown as another account's. Part of `npm run preflight`.
case "$(git config user.email)" in
  actions@users.noreply.github.com|*bot*@users.noreply.github.com)
    echo "✗ git commits here with a workflow's email address, which GitHub shows as another account." >&2
    echo "  Take it off, so your own from ~/.gitconfig is used:  git config --local --unset user.email" >&2
    exit 1 ;;
esac

#!/usr/bin/env bash
# Used by .github/workflows/server.yml, from the repository root. It only reads public addresses; it never deploys.
#   server-ready.sh           wait until Pages serves this tree's version, then until the server runs no battle
#                             (NOW=true skips the wait for battles)
#   server-ready.sh --check   wait until the live server reports this tree's version
# Exit 0: ready; 1: gave up.
set -euo pipefail
PAGES=${PAGES:-https://trdaniels90.github.io/mobile-rts/src/version.js}
SERVER=${SERVER:-https://red-horizon-rts.fly.dev/}
EVERY=${EVERY:-30}                     # seconds between looks
PAGES_TRIES=${PAGES_TRIES:-60}         # 30 minutes
BATTLE_TRIES=${BATTLE_TRIES:-360}      # 3 hours
CHECK_TRIES=${CHECK_TRIES:-10}         # 5 minutes

first_version() { sed -n "s/^  { v: '\([0-9.]*\)'.*/\1/p" | sed -n 1p; }
WANT=$(first_version < src/version.js)
[ -n "$WANT" ] || { echo "::error::No version found in src/version.js"; exit 1; }

health() { curl -fsS -m 30 "$SERVER" 2>/dev/null || true; }
field() { sed -n "s/.*\"$1\":\"\{0,1\}\([0-9.]*\).*/\1/p"; }

if [ "${1:-}" = --check ]; then
  for _ in $(seq "$CHECK_TRIES"); do
    live=$(health | field version)
    [ "$live" = "$WANT" ] && { echo "The server runs $WANT."; exit 0; }
    echo "Server: ${live:-no answer}, want $WANT"; sleep "$EVERY"
  done
  echo "::error::The server does not report $WANT after the deploy"; exit 1
fi

ready=
for _ in $(seq "$PAGES_TRIES"); do
  page=$( (curl -fsS -m 30 "$PAGES?t=$(date +%s)" 2>/dev/null || true) | first_version)
  [ "$page" = "$WANT" ] && { ready=1; break; }
  echo "Pages: ${page:-no answer}, want $WANT"; sleep "$EVERY"
done
[ -n "$ready" ] || { echo "::error::GitHub Pages never served $WANT; the server was not deployed"; exit 1; }
echo "Pages serves $WANT."

[ "${NOW:-}" = true ] && { echo "Not waiting for battles."; exit 0; }
silent=0
for _ in $(seq "$BATTLE_TRIES"); do
  n=$(health | field battles)
  [ "$n" = 0 ] && { echo "No battle is running."; exit 0; }
  if [ -z "$n" ]; then
    # A server that is down has no battles to lose, and a deploy may be what brings it back.
    silent=$((silent + 1))
    [ "$silent" -ge 5 ] && { echo "::warning::The server does not answer; deploying anyway"; exit 0; }
  else silent=0; fi
  echo "Battles: ${n:-no answer}"; sleep "$EVERY"
done
echo "::error::Battles were still running after the wait. Run this workflow again, or tick 'Deploy at once'."; exit 1

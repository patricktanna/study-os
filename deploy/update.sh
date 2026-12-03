#!/bin/bash
# Update the trial copy on the Mac that hosts it (docs/DEPLOY_SUBPATH.md).
# Run ON that Mac:  bash ~/termtrail/app/deploy/update.sh
# The FIRST time after the December 2026 privacy update (the copy on the Mac is older than this one),
# run this new copy straight from what was fetched instead (docs/DEPLOY_SUBPATH.md):
#   cd ~/termtrail/app && git fetch && bash <(git show '@{u}:deploy/update.sh')
#
# Nothing the running site uses changes until the new version has passed every check, and any failure
# puts back what was there, so the server and the app it hands out always belong together (also after
# a crash, a reboot or deploy/set-env.sh restarts the service):
#  1. fetch the branch WITHOUT touching the checkout, and refuse an interim privacy policy;
#  2. fast-forward the checkout, then run the NEW copy of this script, so a changed update.sh always
#     takes effect;
#  3. npm ci, build the app into client/dist.next (the live client/dist is not touched), npm test;
#  4. only then swap the new build in and restart; if the server does not answer within 3 minutes,
#     the previous checkout, packages and build are put back and restarted.
# The server checks too: it never asks for or records an interim notice, or one the app it serves was
# not built for (server/src/privacyNotice.ts noticeState).
set -Eeuo pipefail
# TERMTRAIL_TEST_BIN: stand-ins for npm, launchctl and curl, used only by server/test/deployUpdate.test.ts.
export PATH="${TERMTRAIL_TEST_BIN:+$TERMTRAIL_TEST_BIN:}/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
APP="$HOME/termtrail/app"; ENV_FILE="$HOME/termtrail/termtrail.env"
BASE_PATH="$(grep -E '^BASE_PATH=' "$ENV_FILE" | cut -d= -f2-)"
PORT="$(grep -E '^PORT=' "$ENV_FILE" | cut -d= -f2-)"
SERVICE="gui/$(id -u)/com.amsima.termtrail"
# Students are asked to acknowledge the privacy notice, so only the owner's approved FINAL wording may
# go live (client/src/legal/policy.ts POLICY_STATUS).
FINAL='POLICY_STATUS: "interim" | "final" = "final"'
cd "$APP"

if [ "${1:-}" != "--pulled" ]; then
  # Step 1. The roll-back below must never touch work of the owner's, so a checkout with local changes is refused.
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "refused: the checkout in $APP has local changes (see git status); nothing was changed" >&2
    exit 1
  fi
  git fetch --quiet
  NEXT_POLICY="$(git show '@{u}:client/src/legal/policy.ts')"
  if ! grep -qF "$FINAL" <<<"$NEXT_POLICY"; then
    echo "refused: the privacy policy is still interim (client/src/legal/policy.ts POLICY_STATUS); nothing was changed" >&2
    exit 1
  fi
  # Step 2.
  BEFORE="$(git rev-parse HEAD)"
  git merge --ff-only --quiet '@{u}'
  exec bash "$APP/deploy/update.sh" --pulled "$BEFORE"
fi

BEFORE="${2:?usage: update.sh (the --pulled form is for the script itself)}"
NEW_DIST="client/dist.next"; OLD_DIST="client/dist.prev"
STEP="check"; PACKAGES=0; SWAPPED=0; RESTARTED=0

# Put back what was there before this update: the checkout, its packages, the build, the service.
roll_back() {
  trap - ERR
  set +e
  echo "update FAILED at step: $STEP. Putting the previous version back." >&2
  rm -rf "$NEW_DIST"
  git reset --hard --quiet "$BEFORE"
  if [ "$PACKAGES" = 1 ] && ! npm ci --no-audit --no-fund >/dev/null 2>&1; then
    echo "WARNING: npm ci for the previous version failed: run it by hand in $APP before the next restart" >&2
  fi
  if [ "$SWAPPED" = 1 ] && [ -d "$OLD_DIST" ]; then rm -rf client/dist && mv "$OLD_DIST" client/dist; fi
  if [ "$RESTARTED" = 1 ]; then launchctl kickstart -k "$SERVICE"; fi
  echo "the previous version ($(git log --oneline -1)) is back in place" >&2
  exit 1
}
trap roll_back ERR

# The same check on what is now on disk (this copy of the script is the new one).
if ! grep -qF "$FINAL" client/src/legal/policy.ts; then STEP="policy check"; roll_back; fi

# Step 3. The live client/dist is not touched: the old server keeps serving the old app meanwhile.
STEP="npm ci"; PACKAGES=1
npm ci
STEP="build"
rm -rf "$NEW_DIST"
BASE_PATH="$BASE_PATH" npm run build --workspace client -- --outDir dist.next --emptyOutDir
npm run typecheck --workspace server
if [ ! -f "$NEW_DIST/index.html" ] || [ ! -f "$NEW_DIST/build-policy.json" ]; then roll_back; fi
STEP="tests"
npm test

# Logs are moved into dated files and deleted after 90 days by the server itself (server/src/logRetention.ts),
# in the folder launchd writes them to. Added once; an existing LOG_DIR line is left as it is.
grep -q '^LOG_DIR=' "$ENV_FILE" || printf 'LOG_DIR=%s\n' "$HOME/termtrail/logs" >> "$ENV_FILE"

# Step 4.
STEP="swap"
rm -rf "$OLD_DIST"
if [ -d client/dist ]; then mv client/dist "$OLD_DIST"; fi
SWAPPED=1
mv "$NEW_DIST" client/dist
STEP="restart"; RESTARTED=1
launchctl kickstart -k "$SERVICE"
# The first start after the December 2026 update rebuilds the database once before it answers
# (server/src/dbMaintenance.ts), which can take a minute: wait up to 3 minutes.
for i in $(seq 1 180); do
  if curl -fsS "http://127.0.0.1:${PORT}${BASE_PATH}/api/health" >/dev/null 2>&1; then
    rm -rf "$OLD_DIST"
    trap - ERR
    echo "updated and healthy: $(git log --oneline -1)"
    exit 0
  fi
  sleep 1
done
STEP="health check (see ~/termtrail/logs/termtrail.err.log)"
roll_back

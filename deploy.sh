#!/usr/bin/env bash
# deploy.sh - build locally with Bun, upload only the build output, switch the
# live version, smoke-test it, and roll back automatically if the test fails.
set -euo pipefail

# ---------- Settings: edit these five lines ----------
SERVER="home_server"                 # SSH host alias from ~/.ssh/config
SITE="/var/www/flowfolio.emmitone.in"           # site folder on the server
HOST="flowfolio.emmitone.in"     # same name as server_name in Nginx
OUT="dist"                        # build output folder: dist (Vite) or build (CRA)
BRANCH="main"                     # only deploy from this branch
# ------------------------------------------------------
KEEP=5                            # how many releases to keep on the server

cd "$(dirname "$0")"
REL="$(date +%Y%m%d-%H%M%S)"

say() { printf '\n==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

# 1. Pre-flight checks (nothing is built or uploaded if one of these fails)
say "Pre-flight checks"
[[ "$OUT" =~ ^[A-Za-z0-9_-]+$ ]] || die "OUT must be a plain folder name like dist or build"
command -v bun   >/dev/null || die "bun is not installed"
command -v rsync >/dev/null || die "rsync is not installed"
[ -f bun.lock ] || [ -f bun.lockb ] || die "no bun.lock found in this folder"
[ "$(git branch --show-current)" = "$BRANCH" ] || die "not on branch '$BRANCH'"
[ -z "$(git status --porcelain)" ] || die "uncommitted changes - commit or stash first"
ssh -o ConnectTimeout=10 -o BatchMode=yes "$SERVER" true \
  || die "cannot reach $SERVER (is Tailscale running?)"
ssh "$SERVER" "[ -d '$SITE/releases' ]" \
  || die "$SITE/releases does not exist on the server"
ssh "$SERVER" "[ ! -e '$SITE/current' ] || [ -L '$SITE/current' ]" \
  || die "$SITE/current is a real folder, not a link. Move it aside once (mv current current.old) and run again"

# 2. Install, test, build
say "Installing dependencies"
bun install --frozen-lockfile

if grep -q '"test"' package.json; then
  say "Running tests"
  CI=true bun run test
fi

say "Building"
rm -rf "$OUT"
bun run build
[ -f "$OUT/index.html" ] || die "build did not produce $OUT/index.html (check the OUT setting)"

# 3. Upload only the build output into a new release folder
say "Uploading to $SERVER:$SITE/releases/$REL"
PREV="$(ssh "$SERVER" "if [ -L '$SITE/current' ]; then readlink -f '$SITE/current'; fi")"
if ! rsync -az --no-owner --no-group --chmod=D755,F644 "$OUT"/ "$SERVER:$SITE/releases/$REL/"; then
  ssh "$SERVER" "rm -rf '$SITE/releases/$REL'" || true
  die "upload failed - the live site was not changed"
fi

# 4. Switch the live link in one atomic step
switch_to() {
  ssh "$SERVER" "ln -sfn '$1' '$SITE/current.tmp' && mv -Tf '$SITE/current.tmp' '$SITE/current'"
}
say "Switching live version"
switch_to "$SITE/releases/$REL"

# 5. Smoke test through Nginx on the server; roll back if it fails
say "Smoke test"
ok=0
for _ in 1 2 3; do
  if ssh "$SERVER" "curl -fsS --max-time 10 -o /dev/null -H 'Host: $HOST' http://localhost/"; then
    ok=1
    break
  fi
  sleep 2
done
if [ "$ok" -ne 1 ]; then
  echo "Smoke test FAILED."
  if [ -n "$PREV" ]; then
    switch_to "$PREV"
    echo "Rolled back to $PREV"
  else
    echo "No previous release to roll back to."
  fi
  exit 1
fi

# 6. Keep only the newest releases
say "Cleaning old releases (keeping $KEEP)"
ssh "$SERVER" "cd '$SITE/releases' && ls -1dt -- */ | tail -n +$((KEEP + 1)) | xargs -r rm -rf --"

# 7. Final check through the public address
say "Deployed $REL"
if curl -fsS --max-time 15 -o /dev/null "https://$HOST/"; then
  echo "Public URL OK: https://$HOST"
else
  echo "Deployed, but https://$HOST is not reachable yet (check the Cloudflare route and DNS)."
fi
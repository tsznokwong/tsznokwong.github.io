#!/usr/bin/env bash
# Replace the files on the published branch with a build, in one commit.
# Runs beside the deploy token, so it uses only git and the shell: no
# dependency code. See docs/adr/0016.
#
# Usage: publish-site.sh <build dir>
# Env: SITE_REMOTE SITE_BRANCH, DEPLOY_TOKEN (for an https remote),
#      WORK_DIR (optional: where to clone; kept afterwards)
set -euo pipefail
# The runner's own git config enables Git LFS, which a build could steer.
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null

build=${1:?usage: publish-site.sh <build dir>}
# A missing or empty build would wipe the live site.
if [ ! -s "$build/index.html" ]; then
  echo "No index.html in $build: nothing published" >&2
  exit 1
fi
build=$(cd "$build" && pwd -P)
# Copied over the clone, a .git/config could make git run its commands here,
# beside the token. The build job runs dependency code, so don't trust it.
if [ -n "$(find "$build" -name .git -print -quit)" ]; then
  echo "The build contains .git: nothing published" >&2
  exit 1
fi

if [ -n "${DEPLOY_TOKEN:-}" ]; then
  auth=$(printf 'x-access-token:%s' "$DEPLOY_TOKEN" | base64 | tr -d '\n')
  echo "::add-mask::$auth"
  # Through the environment, so the token is in no file and no argument list.
  export GIT_CONFIG_COUNT=1
  export GIT_CONFIG_KEY_0=http.https://github.com/.extraheader
  export GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth"
fi

if [ -n "${WORK_DIR:-}" ]; then
  site=$WORK_DIR
else
  site=$(mktemp -d)
  trap 'rm -rf "$site"' EXIT
fi
git clone --quiet --depth 1 --branch "$SITE_BRANCH" "$SITE_REMOTE" "$site"
cd "$site"
git rm -rq --ignore-unmatch .
cp -R "$build/." .
git add -A
if git diff --cached --quiet; then
  echo "The site already has this build"
  exit 0
fi
git -c user.name="GitHub Actions" -c user.email="actions@users.noreply.github.com" \
  commit --quiet -m "chore: deploy changes"
git push --quiet origin "HEAD:$SITE_BRANCH"
echo "Published $(git rev-parse --short HEAD) to $SITE_BRANCH"

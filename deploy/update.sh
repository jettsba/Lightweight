#!/bin/sh
# Pull a built image and restart the container. Runs on the server; GitHub Actions
# copies this file next to compose.yaml and calls it. Safe to run by hand.
#
#   sh update.sh                                  # re-pull the tag in .env
#   sh update.sh sha-a1b2c3d                      # a specific build — this is the rollback
#   sh update.sh ghcr.io/owner/lightweight latest # image and tag
#
# If the new container does not come up healthy, the previous tag is put back.
set -eu

cd "$(dirname "$0")"

die() { echo "update: $1" >&2; exit 1; }

[ -f compose.yaml ] || die "no compose.yaml next to this script (run it from the app directory)"
[ -f .env ] || die "no .env — copy .env.example to .env and fill in the mail settings"
grep -q '^MAIL_API_KEY=..*' .env || die "MAIL_API_KEY is empty in .env — sign-in codes cannot be sent without it"
command -v docker >/dev/null 2>&1 || die "docker is not installed"
docker compose version >/dev/null 2>&1 || die "this needs docker compose v2 (docker compose, not docker-compose)"

# Reads a key out of .env without sourcing it.
env_get() { grep "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- || true; }

# Replaces or appends a key, keeping every other line and the file's 600 mode.
env_set() {
  grep -v "^$1=" .env > .env.next || true
  printf '%s=%s\n' "$1" "$2" >> .env.next
  mv .env.next .env
  chmod 600 .env
}

case $# in
  0) repo=$(env_get IMAGE_REPO); tag=$(env_get IMAGE_TAG) ;;
  1) repo=$(env_get IMAGE_REPO); tag=$1 ;;
  *) repo=$1; tag=$2 ;;
esac
[ -n "$tag" ] || die "no tag given and IMAGE_TAG is not set in .env"

previous=$(env_get IMAGE_TAG)
if [ -n "$repo" ]; then env_set IMAGE_REPO "$repo"; fi
env_set IMAGE_TAG "$tag"

# Waits on the image's own HEALTHCHECK: 90s, which is far more than a cold start needs.
wait_healthy() {
  i=0
  while [ "$i" -lt 45 ]; do
    state=$(docker inspect -f '{{.State.Health.Status}}' lightweight 2>/dev/null || echo gone)
    case "$state" in
      healthy) return 0 ;;
      unhealthy|gone) return 1 ;;
    esac
    i=$((i + 1))
    sleep 2
  done
  return 1
}

# The shared proxy network. Created here too so a first deploy does not need a
# separate manual step.
docker network inspect edge >/dev/null 2>&1 || docker network create edge >/dev/null

echo "update: pulling $tag"
docker compose pull app

echo "update: restarting"
docker compose up -d app

if wait_healthy; then
  echo "update: healthy on $tag"
  # Keep the three newest builds of this app: the running one and two to roll back to.
  # Only this repository is listed, so other projects are not touched. Docker itself
  # refuses to remove an image that a container uses.
  if [ -n "$repo" ]; then
    docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | tail -n +4 \
      | xargs -r docker rmi >/dev/null 2>&1 || true
  fi
  exit 0
fi

echo "update: $tag did not come up healthy" >&2
docker compose logs --tail 60 app >&2 || true

if [ -n "$previous" ] && [ "$previous" != "$tag" ]; then
  echo "update: rolling back to $previous" >&2
  env_set IMAGE_TAG "$previous"
  docker compose up -d app || true
  if wait_healthy; then
    echo "update: back on $previous" >&2
  else
    echo "update: rollback did not come up healthy either — the app is down" >&2
  fi
else
  echo "update: nothing to roll back to" >&2
fi
exit 1

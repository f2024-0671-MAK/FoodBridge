#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
state="$HOME/.foodbridge-team"
mkdir -p "$state"
export APP_PORT=${APP_PORT:-3080}
[[ $APP_PORT =~ ^[1-9][0-9]{0,4}$ && $APP_PORT -le 65535 ]] || exit 2
if [[ ! -s $state/credentials ]]; then
  tmp=$(mktemp "$state/keys.XXXXXX")
  for key in DB_ROOT_PASSWORD DB_PASSWORD JWT_SECRET; do
    value=$(openssl rand -hex 32)
    echo "$key=$value" >> "$tmp"
  done
  mv "$tmp" "$state/credentials"
fi
unset DB_ROOT_PASSWORD DB_PASSWORD JWT_SECRET
stack() {
  docker compose -p foodbridge-team --env-file "$state/credentials" -f compose.team.yml "$@"
}
url="http://127.0.0.1:$APP_PORT"
activate() {
  export APP_IMAGE="$1" APP_REVISION="$2"
  docker image inspect "$APP_IMAGE" >/dev/null || return 1
  stack up -d --no-build --wait --wait-timeout 210 || return 1
  curl -fsS --max-time 10 "$url/" >/dev/null || return 1
  curl -fsS --max-time 10 "$url/api/ready" | grep -Fq '"revision":"'"$APP_REVISION"'"'
}
case ${1:-start} in
  start)
    rev=$(git rev-parse HEAD 2>/dev/null || echo local)
    image="foodbridge:local-$(openssl rand -hex 6)"
    docker build -t "$image" . ;;
  use) image=$2; rev=$3 ;;
  rollback) read -r image rev < "$state/previous" ;;
  down) stack down; exit ;;
  *) echo 'Usage: bash deploy.sh [start|down|rollback|use IMAGE REVISION]' >&2; exit 2 ;;
esac
if activate "$image" "$rev"; then
  if [[ -s $state/current ]] && [[ $(cat "$state/current") != "$image $rev" ]]; then
    cp "$state/current" "$state/previous"
  fi
  echo "$image $rev" > "$state/current"
  echo "FoodBridge $rev ready at $url"
else
  echo 'Deployment failed.' >&2
  if [[ -s $state/current ]]; then
    read -r image rev < "$state/current"
    activate "$image" "$rev" && echo 'Restored last healthy image.' >&2
  fi
  exit 1
fi

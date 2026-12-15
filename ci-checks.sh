#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Use a disposable GitHub runner}"
log="$RUNNER_TEMP/foodbridge-ci.log"
clean() {
  sed -E '/(password|authorization|bearer|secret|token|cookie|private key|mysql:\/\/|@)/Id; s/[A-Za-z0-9_+\/=-]{32,}/[masked]/g; s/^/  | /' | cut -c1-350
}
run() {
  local code
  if "$@" >"$log" 2>&1; then return 0; else code=$?; fi
  echo "Command exited with status $code"
  clean <"$log" | tail -80
  return "$code"
}
diagnostics() {
  echo "::error::FoodBridge $GITHUB_JOB failed. See the failed step and container diagnostics."
  echo "### Failed job — $GITHUB_JOB" >> "$GITHUB_STEP_SUMMARY"
  docker ps -a --format '{{.Names}}  {{.Status}}'
  for id in $(docker ps -aq --filter label=com.docker.compose.service); do
    echo "::group::$(docker inspect -f '{{.Name}} {{.State.Status}} exit={{.State.ExitCode}}' "$id")"
    docker logs --timestamps --tail 60 "$id" 2>&1 | clean || true
    echo '::endgroup::'
  done
}
record() {
  printf '| %s | %s |\n' "$(date -u +%T)" "$1" | tee -a "$GITHUB_STEP_SUMMARY"
}
wait_for() {
  for i in {1..45}; do
    if "$@"; then return 0; fi
    sleep 2
  done
  echo "Timed out waiting for $1 $2" >&2
  return 1
}
query() {
  curl -fsSG --max-time 4 http://127.0.0.1:9090/api/v1/query --data-urlencode "query=$1" 2>/dev/null |
    jq -er '.data.result[0].value[1] // "absent"'
}
check_state() {
  [[ $(query 'up{job="foodbridge"}') == "$1" && $(query 'ALERTS{alertname="FoodBridgeDown",alertstate="firing"}') == "$2" ]]
}
team() {
  docker compose -p foodbridge-team --env-file "$HOME/.foodbridge-team/credentials" -f compose.team.yml "$@"
}
verify() {
  test "$(docker inspect -f '{{.Image}}' "$(team ps -q app)")" = "$1"
  curl -fsS http://127.0.0.1:3080/api/ready | jq -e --arg rev "$2" '.database == "ready" and .revision == $rev' >/dev/null
}
rows() {
  team exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE" -Nse "SELECT COUNT(*) FROM users"'
}
drill() {
  [[ $GITHUB_ACTIONS == true && $RUNNER_ENVIRONMENT == github-hosted ]]
  local a b count
  a=$(docker image inspect -f '{{.Id}}' "foodbridge:$GITHUB_SHA")
  verify "$a" "$GITHUB_SHA"
  count=$(rows)
  (( count > 0 ))
  printf '## FoodBridge recovery drill\n\n| UTC | Verified event |\n|---|---|\n' >> "$GITHUB_STEP_SUMMARY"
  record "A ready · ${a:7:12} · $count user record(s)"
  printf 'FROM foodbridge:%s\nRUN echo candidate > /app/ci-candidate.html\n' "$GITHUB_SHA" | docker build -q -t foodbridge:candidate -
  b=$(docker image inspect -f '{{.Id}}' foodbridge:candidate)
  test "$a" != "$b"
  run bash deploy.sh use foodbridge:candidate candidate
  verify "$b" candidate
  curl -fsS http://127.0.0.1:3080/ci-candidate.html | grep -qx candidate
  record "B ready · ${b:7:12} · candidate page verified"
  run docker compose -f monitoring/docker-compose.yml up -d
  wait_for check_state 1 absent
  run team stop app
  record 'Application stopped · database left running'
  wait_for check_state 0 1
  record 'Prometheus · FoodBridgeDown firing'
  run bash deploy.sh rollback
  verify "$a" "$GITHUB_SHA"
  test "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:3080/ci-candidate.html)" = 404
  test "$(rows)" = "$count"
  record "Rollback restored A · ${a:7:12} · $count user record(s) retained"
  wait_for check_state 1 absent
  curl -fsS http://127.0.0.1:3080/status.html >/dev/null
  curl -fsS http://127.0.0.1:3001/api/health | jq -e '.database == "ok"' >/dev/null
  record 'Alert cleared · target up · status page and Grafana healthy'
  if bash deploy.sh use foodbridge:missing-test invalid >"$log" 2>&1; then exit 1; fi
  grep -q 'Restored last healthy image' "$log"
  verify "$a" "$GITHUB_SHA"
  record 'Missing image rejected · automatic fallback verified'
}
case $1 in
  run) shift; run "$@" ;;
  diagnostics) diagnostics ;;
  drill) drill ;;
  selftest)
    code=0
    output=$(run bash -c 'echo sample-failure; echo token=canary; exit 17') || code=$?
    [[ $code == 17 && $output == *sample-failure* && $output != *canary* ]]
    echo 'Failure output, redaction and exit status verified' ;;
  *) exit 2 ;;
esac

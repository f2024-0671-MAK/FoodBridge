# FoodBridge rollback drill

## Automated evidence

Open Actions → ci → Deploy and test on a fresh host → Run monitored rollback drill. The run summary lists UTC times, actual image IDs and user counts. The drill runs on a disposable GitHub runner after the API tests. It never stops the shared application.

A is the tested commit image. B adds a temporary candidate page to that image. The drill checks both image IDs and readiness, waits for a healthy target, stops only the app, and waits for FoodBridgeDown to fire. It runs the same rollback command as the manual demo, checks A and the user count, then waits for the target to recover and the firing alert to disappear. It checks the status page and Grafana health endpoint. Finally it requests a missing image and checks that deployment returns an error and restores A.

## Reproduce on an isolated demo machine

Use Git Bash or Bash with Docker Compose v2, Git, OpenSSL and curl. Use a fresh machine with no existing foodbridge-team deployment. This interrupts the test app and changes its saved release history. Keep MySQL running throughout.

1. From the repository root, start A and save the image ID. Create a test account in the app at http://127.0.0.1:3080/ so you can check it after recovery.

~~~bash
bash deploy.sh
team() { docker compose -p foodbridge-team --env-file "$HOME/.foodbridge-team/credentials" -f compose.team.yml "$@"; }
a=$(docker inspect -f '{{.Image}}' "$(team ps -q app)")
echo "$a"
~~~

2. Create and deploy the disposable B image. Confirm /ci-candidate.html returns candidate. Start monitoring and wait for the foodbridge target to show UP at http://127.0.0.1:9090/targets.

~~~bash
base=$(docker inspect -f '{{.Config.Image}}' "$(team ps -q app)")
printf 'FROM %s\nRUN echo candidate > /app/ci-candidate.html\n' "$base" | docker build -t foodbridge:candidate -
bash deploy.sh use foodbridge:candidate candidate
curl -fsS http://127.0.0.1:3080/ci-candidate.html
docker compose -f monitoring/docker-compose.yml up -d
~~~

3. Run `team stop app`. Watch http://127.0.0.1:9090/alerts until FoodBridgeDown changes from pending to firing. Allow for the 15-second hold and scrape intervals.

4. Restore A and compare the running image with the saved ID.

~~~bash
bash deploy.sh rollback
test "$(docker inspect -f '{{.Image}}' "$(team ps -q app)")" = "$a" && echo 'Original image confirmed'
curl -fsS http://127.0.0.1:3080/api/ready
~~~

5. Verify the original revision and ready database, sign in with the same account and confirm the alert clears. Open http://127.0.0.1:3080/status.html. For Grafana at http://127.0.0.1:3001 import monitoring/grafana/dashboard.json if needed.

6. Stop monitoring first with `docker compose -f monitoring/docker-compose.yml down`, then `bash deploy.sh down`. Keep the database volume and credentials.

Rollback needs two successful releases and the previous image on disk. If the image is missing, restore the exact image before retrying. An image rollback cannot undo schema changes or restore deleted data.

## Investigate failed checks

Expand the failed step for the filtered command tail and exit status. Open the diagnostics step for container states and grouped logs before cleanup. Sensitive lines are filtered on a best-effort basis. Keep real credentials and user data out of tests. Publishing and SSH output stay private.

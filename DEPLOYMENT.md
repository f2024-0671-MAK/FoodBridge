# FoodBridge deployment

## Option A — automatic deployment on the demo laptop

The local-deploy job is off by default. It uses one dedicated Linux x64 VM on the laptop. Anyone can view the same demo through a shared link. A single job targets one runner, even if multiple machines share its label.

1. **Isolate the runner first.** GitHub recommends private repositories for self-hosted runners. This repository is public. A label and this job's conditions cannot prevent another workflow from targeting the runner. Use only a disposable VM without personal files, host mounts, host Docker socket, saved credentials or access to private networks. Use synthetic data. If isolation is unavailable, leave the runner unregistered. See [GitHub guidance](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners).
2. Protect main with peer review and restrict the local-demo environment to main. Require approval for outside fork workflows. Review all workflow changes before allowing runs. Prepare Docker Engine inside the VM, Compose v2 with --wait, Git, curl, Bash and OpenSSL. Check docker info and docker compose version as the runner user. Keep port 3080 free for the first deployment.
3. In this fork open Settings → Actions → Runners → New self-hosted runner → Linux → x64. Run the displayed download, verification and registration commands inside the VM, keeping the registration token private. Accept default labels and add foodbridge-demo. Start ./run.sh and confirm Idle. Keep the VM and runner online.
4. After review, set the repository Actions variable ENABLE_LOCAL_DEPLOY to true. A push to main after the workflow is merged runs tests and the recovery drill, then downloads the tested image and invokes bash deploy.sh use. No Docker Hub login is required. The job skips outdated main revisions. Leave the VM running after the job ends.
5. Verify the local-deploy job summary and compare the push SHA with curl -fsS http://127.0.0.1:3080/api/ready inside the VM. Check /status.html and repeat after another reviewed change. The second successful release enables bash deploy.sh rollback under the same user. See [rollback steps](ROLLBACK.md).
6. Optional shared demo from inside the VM with cloudflared installed: run `cloudflared tunnel --url http://127.0.0.1:3080`. Anyone with the temporary URL can access the app. Share only during the demo, use test data and stop the tunnel with Ctrl+C. Keep monitoring and database ports private.
7. After the demo set ENABLE_LOCAL_DEPLOY to false, stop the runner and remove it in GitHub settings. Disablement alone does not unregister a runner. Stop the demo with bash deploy.sh down from the same checkout.

## Run your own copy

Use Docker with Linux containers, Docker Compose v2 with --wait, Bash, curl and OpenSSL. On Windows start Docker Desktop and use Git Bash. The app and MySQL run in containers. You don't need Node or MySQL on your laptop.

~~~bash
git clone --branch feature/ci https://github.com/f2024-0671-MAK/FoodBridge.git
cd FoodBridge
bash deploy.sh
~~~

Open http://127.0.0.1:3080/ and check /status.html and /api/ready. The frontend uses the same host and port as the web page. If the port is busy, use APP_PORT=4080 bash deploy.sh and browse to port 4080. Each machine gets its own data. Use a shared server if everyone needs to see the same donations.

- To stop, run `bash deploy.sh down`. To restart, run `bash deploy.sh`. After a clean checkout, update with `git pull --ff-only` and rerun the script.
- The foodbridge-team project keeps MySQL in a named volume. Initialization SQL runs only on a new volume. Keep ~/.foodbridge-team/credentials private and backed up alongside the database. Losing it can prevent reconnection. Run one team stack per host.
- The script checks the home page and the expected revision with a database readiness check. It tries the last healthy image if an update fails. For manual image rollback run `bash deploy.sh rollback`. Keep the previous image locally. Schema and data changes need separate backups and migrations.
- Use a clean checkout. Keep secrets outside the build directory. The original development Compose project on port 3000 is separate.

## What GitHub Actions verifies

Pushes and pull requests build the app, check dependencies and run API tests with MySQL. A second Ubuntu runner loads the saved image without rebuilding it, runs the team stack, tests frontend routing and repeats the API tests. The runner is temporary. Only the dedicated feature/ci demo release for Sidrah-Naz feeds the existing laptop watcher. Teammates can run the Docker stack independently.

## Optional shared Linux server

After integration, only a push to main in f2024-0671-MAK/FoodBridge can publish or deploy. Leave both flags off until the team has agreed on a destination. Use GitHub Settings → Secrets and variables → Actions. Never paste keys into the repository or chat.

1. Set repository variable DOCKERHUB_USERNAME and secret DOCKERHUB_TOKEN with push access to that account's foodbridge repository. Set variable ENABLE_DOCKERHUB=true to publish a tested commit tag. The deploy job uses its digest.
2. Prepare a reachable Linux x86-64 host with the prerequisites above and SSH on port 22. Use a dedicated account authorized for Docker. For a private image, log in on the host with read-only registry access. Protect the production environment with a main-only branch rule before adding deployment credentials.
3. In the production environment add secrets SERVER_HOST (hostname or IPv4), SERVER_USER, SSH_PRIVATE_KEY and SSH_KNOWN_HOSTS (verified known_hosts entry for the host). Install the matching public key for the deployment account. Set repository variable ENABLE_SERVER_DEPLOY=true. Keep publishing enabled too.
4. On the next approved main push, check publish and deploy in Actions. The job transfers Compose and initialization files over SSH, pulls the exact image and verifies readiness. Compare the revision on /api/ready with the commit. Repeat after the next change.
5. The service listens on the server's loopback interface. For private access use `ssh -N -L 4080:127.0.0.1:3080 USER@HOST` and visit http://127.0.0.1:4080/. For shared web access, configure an HTTPS reverse proxy to 127.0.0.1:3080 and verify the external URL. Keep MySQL private.

## Other hosting options

The inherited render.yaml is an alternative template. For that route configure managed MySQL with both SQL scripts in order, set DB_HOST, DB_USER, DB_PASSWORD, DB_NAME and JWT_SECRET privately, and set ALLOWED_ORIGINS to the deployed HTTPS origin. Serve the frontend and API together. Verify /api/ready after deployment.

The team stack covers donor and courier flows. Before opening a shared site to the public, restrict ALLOWED_ORIGINS and supply ADMIN_EMAIL and ADMIN_PASSWORD_HASH through private runtime configuration if admin login is required. These optional settings are absent from the default Compose stack.

## Quick local run (no deployment)

```
npm install
# create .env from .env.example and fill in your MySQL password
node server.js
```

Then open **http://localhost:3000** — done. Everything runs from one server.

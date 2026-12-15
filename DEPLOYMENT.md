# FoodBridge deployment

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

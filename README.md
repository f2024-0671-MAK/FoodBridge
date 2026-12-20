<div align="center">

<img src="images/Food_Bridge.webp" alt="Food Bridge — Crumbs to Care" width="720">

# 🍱 Food Bridge — *Crumbs to Care*

### Transforming Food Waste into Hope for Orphan Children

A full-stack food-rescue platform that connects surplus food from restaurants,
events and households with orphan children who need it — through a free,
door-to-door pickup and delivery network.

**Rescue • Nourish • Care**

[CI runs on feature/ci](https://github.com/f2024-0671-MAK/FoodBridge/actions?query=branch%3Afeature%2Fci)

![Node.js](https://img.shields.io/badge/Node.js-Express-3C873A?logo=node.js&logoColor=white)
![MySQL](https://img.shields.io/badge/Database-MySQL-4479A1?logo=mysql&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-000000?logo=jsonwebtokens&logoColor=white)
![Security](https://img.shields.io/badge/Security-bcrypt%20%7C%20helmet-06C167)
![License](https://img.shields.io/badge/License-MIT-blue)

</div>

---

## 🎯 Overview

Food Bridge is a **role-based web application** with four kinds of users — **Guest,
User, Admin, and Delivery Agent** — each with their own dashboard and permissions.
A donor submits surplus food, an admin oversees everything, and a delivery agent
picks it up and delivers it to *Crumbs to Care*. Live status tracking connects all
three, end to end.

> **Live demo:** _add your Render URL here after deploying_ → see [DEPLOYMENT.md](DEPLOYMENT.md)

---

## ✨ Key Features

| Area | What it does |
|------|--------------|
| 🔐 **Role-based auth** | User / Admin / Delivery logins, each issuing a signed **JWT**; passwords hashed with **bcrypt** |
| 🍱 **Donation flow** | Guests or users submit food; it's stored in MySQL and instantly visible to admin + agents |
| 🛵 **Delivery job board** | Agents see available pickups, **accept** (race-safe), mark *Picked Up* → *Delivered* |
| 🛠️ **Admin control panel** | Approve / assign / cancel donations, view users, agents and contact messages — all live from the DB |
| 📦 **Status tracking** | Donors track a donation from *Pending → Accepted → Picked Up → Delivered* |
| 💬 **Contact + chatbot** | Contact form saved to DB; in-page support assistant |
| 🛡️ **Hardened backend** | JWT role checks, rate-limiting, input validation, `helmet`, configurable CORS |

---

## 🧰 Tech Stack

- **Frontend:** HTML5, CSS3, vanilla JavaScript (no framework — lightweight & fast)
- **Backend:** Node.js, Express
- **Database:** MySQL (`mysql2`)
- **Auth & Security:** JSON Web Tokens, bcryptjs, helmet, express-rate-limit
- **Config:** dotenv, CORS

---

## 🏗️ Architecture

```
                ┌─────────────────────────────────────────┐
  Browser  ───▶ │  Express server (server.js)             │
  (HTML/JS)     │  • serves the website (static files)    │
                │  • REST API under /api/*                 │
                │  • JWT auth + role checks + validation   │
                └───────────────────┬─────────────────────┘
                                    │  mysql2
                                    ▼
                        ┌───────────────────────┐
                        │   MySQL: fooddonate    │
                        │  users · donations ·   │
                        │  delivery_agents ·     │
                        │  contact_messages      │
                        └───────────────────────┘
```

**One server hosts everything** — the frontend *and* the API — so it runs with a
single command and deploys as a single service.

---

## 🚀 Quick Start (local)

**Requirements:** [Node.js](https://nodejs.org) (LTS) and [MySQL](https://dev.mysql.com/downloads/mysql/).

```bash
# 1. Install dependencies
npm install

# 2. Set up the database (in MySQL Workbench, run BOTH files)
#    - database.sql          (creates the tables)
#    - database-phase2.sql   (adds delivery-agent tracking columns)

# 3. Create your .env from the template and fill in your MySQL password
cp .env.example .env        # Windows: copy .env.example .env

# 4. Start the server
node server.js
```

Then open **http://localhost:3000** — the whole site works from one place. ✅

> 🔐 **Default admin:** `laxtline@gmail.com` / `laxtline123`.
> Change it for real use — hash a new password with:
> `node -e "console.log(require('bcryptjs').hashSync('NEW_PASSWORD',10))"`
> and paste it into `ADMIN_PASSWORD_HASH` in `.env`.

Deploying live? See **[DEPLOYMENT.md](DEPLOYMENT.md)**.

---

## 📸 Gallery

<div align="center">

<img src="images/Crumbs_to_Care.webp" alt="Crumbs to Care" width="380">
<img src="images/NGO.webp" alt="Partner NGO" width="380">

</div>

> 💡 **Tip:** run the app locally and drop screenshots of the **Home**, **Donate**,
> **Admin Dashboard**, and **Delivery Board** pages here to make the repo shine.

---

## 📁 Project Structure

```
Food-Bridge/
├── server.js              ← Express backend (serves site + REST API)
├── database.sql           ← MySQL schema (run first)
├── database-phase2.sql    ← Migration: delivery-agent columns
├── render.yaml            ← One-click Render deploy blueprint
├── .env.example           ← Copy to .env and fill in
├── package.json
│
├── js/
│   └── config.js          ← API base URL + token helpers (single source)
│
├── index.html             ← Home + role login popup
├── about.html · crumbs-to-care.html
├── fooddonate.html        ← Donation form
├── profile.html           ← Track my donations
├── user-signup.html       ← User auth
├── admin-login.html · admin-dashboard.html
├── delivery-register.html · delivery-login.html   (agent auth + dashboard)
├── contact.html
├── location/              ← Map + address
└── images/                ← Logos & images
```

---

## 🔌 API Endpoints

| Method | URL | Auth | What it does |
|--------|-----|------|--------------|
| POST | `/api/signup` | — | Register a new user |
| POST | `/api/login` | — | User login → returns token |
| POST | `/api/donate` | — | Submit a food donation (guests allowed) |
| GET | `/api/donation/:id` | — | Check one donation's status |
| GET | `/api/donations/search` | — | Guest tracking by name/phone |
| GET | `/api/donations/user/:id` | user | A user's own donations |
| POST | `/api/admin/login` | — | Admin login → returns token |
| GET | `/api/admin/donations` | admin | All donations |
| PUT | `/api/admin/donation/:id` | admin | Update donation status |
| DELETE | `/api/admin/donation/:id` | admin | Delete a donation |
| GET | `/api/admin/users` | admin | List users |
| GET | `/api/admin/agents` | admin | List delivery agents |
| GET | `/api/admin/messages` | admin | Contact-form inbox |
| POST | `/api/delivery/signup` | — | Register delivery agent |
| POST | `/api/delivery/login` | — | Agent login → returns token |
| GET | `/api/delivery/available` | delivery | Unassigned pickups |
| GET | `/api/delivery/mine` | delivery | This agent's orders |
| PUT | `/api/delivery/accept/:id` | delivery | Accept an order (race-safe) |
| PUT | `/api/delivery/donation/:id` | delivery | Mark Picked Up / Delivered |
| POST | `/api/contact` | — | Send a contact message |
| GET | `/api/health` | — | Health check |

---

## 🔐 Security Highlights

- **Passwords hashed** with bcrypt — never stored or sent as plain text.
- **No credentials in frontend code** — every login is checked server-side; the
  browser only holds a short-lived **JWT**.
- **Role-scoped tokens** — a user token can't call admin routes (returns `403`).
- **Race-safe accept** — two agents can't grab the same pickup; status updates
  are checked against the owning `agent_id`.
- **Users see only their own donations** (`/api/donations/user/:id` matches token id).
- **Login rate-limiting** (8 tries / 15 min), **input validation**, whitelisted
  status values, **helmet** headers, and configurable **CORS**.
- **Secrets in `.env`** only, kept out of Git via `.gitignore`.

---

## CI/CD pipeline

### Unreleased changes · 15 December 2026

- **CI failure logs.** Failed checks show the exit code and up to 80 filtered lines. Before cleanup, expand the diagnostics step for container health and the last 60 log lines per service. Filtering is best effort. Keep credentials out of test output.
- **Rollback and alerts.** A fresh GitHub runner starts the tested image, repeats the API tests, then deploys a candidate page. It stops the app, waits for Prometheus to fire FoodBridgeDown and runs `bash deploy.sh rollback`. It checks the original image ID, page removal, database readiness, user count, alert clearance and Grafana health. A missing image exercises automatic fallback.
- **Evidence.** See the [successful recovery timeline](https://github.com/f2024-0671-MAK/FoodBridge/actions/runs/49581445635) and [manual demo steps](ROLLBACK.md). The drill runs on an isolated host before CI turns green. It leaves the shared app untouched.

### Windows demo

The Windows demo uses pull-based deployment. GitHub runs the tests and publishes a
versioned source package. A separate process on the laptop pulls the approved
revision and starts the site. A green run alone does not confirm that the laptop is online.

```mermaid
flowchart LR
    A[Push or PR] --> B[Syntax and npm audit]
    B --> C[Compose with Node and MySQL]
    C --> D[12 API and site tests]
    D --> K[Fresh host tests and rollback drill]
    K --> E{Trusted push?}
    E -->|Yes| F[Versioned source ZIP]
    F --> G[Local revision check]
    G --> H[Candidate on 3101]
    H --> I[Live site on 3000]
    I -->|Readiness fails| J[Restore previous release]
```

### Test a change

Run these commands on a machine with Docker Compose v2, Git and Node 22 or newer.
Use an isolated test stack because the tests create synthetic records. If another
site is running on port 3000, stop it first.

```sh
docker compose -p foodbridge-check up -d --build --wait --wait-timeout 180
node --test test-api.mjs
docker compose -p foodbridge-check down
```

The suite checks the home page, assets, readiness, metrics, signup, login,
access controls, donations, courier assignment, pickup, delivery and contact.
Actions rejects high or critical production dependency findings. Detailed
output stays out of the public run. Reproduce failures locally for diagnostics.

### Run the Windows classroom demo

Use a reviewed checkout of this branch with Git for Windows, Node 24 and
XAMPP's MariaDB binaries. The default paths are `E:/xampp/mysql` and
`E:/DevOps/demo`. Override them with `DEMO_MYSQL` and `DEMO_HOME` if needed.
Keep the demo directory outside the repository. Ports 3000, 3101 and 33306
must be free. The script uses an isolated database, separate from XAMPP data.
It initializes the two SQL files once. Later schema changes need a reviewed migration.

```sh
node deploy-demo.mjs
```

Keep the terminal open. The controller checks the branch every 75 seconds.
Only a successful push run on `f2024-0671-MAK/FoodBridge@feature/ci` triggered
by `Sidrah-Naz` is eligible. The commit must also be signed, verified by GitHub
and attributed to that user. Use GitHub's signed web commits for the demo.
The release job uploads a ZIP named with the commit and Git tree for 14 days.
The host clones the matching public source and checks both IDs instead of
storing GitHub credentials. It installs locked production dependencies with
install scripts disabled. No inbound tunnel, runner registration or repository
secrets are needed. Only run the controller while you trust that publisher.

The candidate must pass both the home page check and a database schema check
before replacing the old process. A failed switch restores the previous app.
The site is local to the laptop. Use synthetic data. The Windows demo uses
Node and MariaDB, while CI uses the Dockerfile and MySQL 8.4 in Compose.
Admin credentials are not bundled. This is a classroom environment.

| Local URL | Check |
|---|---|
| [Home](http://localhost:3000/) | Running app |
| [Readiness](http://localhost:3000/api/ready) | Database and exact deployed revision |
| [Metrics](http://localhost:3000/metrics) | Request count, HTTP 5xx count and uptime |

### Recovery and verification

Compare the revision from readiness with the commit on GitHub. Stop the
controller with Ctrl+C or create an empty `stop.request` file in the demo
directory. Use `node deploy-demo.mjs --offline` to serve the last local release.
Use `node deploy-demo.mjs --rollback` to restore the previous version and pause
updates. These commands require a saved release. Rollback affects application
code only. It keeps the database. Publish a corrected commit before resuming
online mode. Rotate the local demo session by restarting and signing in again.

## 🗺️ Roadmap

- [ ] Automated password reset via email (`nodemailer` + OTP)
- [ ] Real-time delivery tracking bar (WebSocket / polling)
- [ ] Email/SMS notifications on status changes
- [ ] Unit + API tests (Jest / Supertest) and CI

---

## 👤 Author

**Suryakanta Pradhan** — built as a full-stack portfolio project.
📧 laxtline@gmail.com

## 📄 License

[MIT](LICENSE) — free to use and learn from.

Automatic deployment test, 20 Dec.
Second deploy test.

# 🚀 Deployment Guide — Making Food Bridge Live

This app is **one service**: the Node server serves BOTH the website and the API.
So you deploy it once and get a single live URL. 🎉

> ⚠️ **GitHub Pages will NOT work fully** — it only hosts static HTML/CSS/JS and
> cannot run Node.js or MySQL. Use it only if you want a "look but no login" demo.
> For the real, working app (login + database), use **Render** below.

---

## Option A — Full app on Render (recommended)

### 1. Get a free MySQL database

Render's free tier gives Postgres, not MySQL — so use a free managed MySQL:

- **Railway** (railway.app) → New → Database → MySQL, or
- **Aiven** (aiven.io) free MySQL, or
- **Clever Cloud** free MySQL

Copy the connection details it gives you: **host, user, password, database name**.
Then open that database and run `database.sql` and `database-phase2.sql` in it
(most providers have a web SQL console, or use MySQL Workbench with the remote host).

### 2. Push this project to GitHub

```
git init
git add .
git commit -m "Food Bridge - Crumbs to Care"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/food-bridge.git
git push -u origin main
```

(The `.gitignore` keeps your `.env` secret out of GitHub — good.)

### 3. Create the web service on Render

1. Go to [render.com](https://render.com) → **New** → **Web Service**
2. Connect your GitHub repo (Render auto-detects `render.yaml`)
3. In **Environment**, add these variables (from step 1):
   - `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
   - `ADMIN_EMAIL`  → your admin email
   - `ADMIN_PASSWORD_HASH` → run locally:
     `node -e "console.log(require('bcryptjs').hashSync('YOUR_PASSWORD',10))"`
   - `ALLOWED_ORIGINS` → your Render URL, e.g. `https://crumbs-to-care.onrender.com`
   - (`JWT_SECRET` is generated automatically)
4. Click **Deploy**. When it's live, open the URL — the whole site works! ✅

### 4. Point the frontend at your live API

Open `js/config.js` and set:

```js
const LIVE_API = "https://crumbs-to-care.onrender.com"; // your Render URL
```

Commit & push — Render redeploys automatically.

---

## Option B — Frontend on GitHub Pages, backend on Render

Only do this if you specifically want the site on GitHub Pages:

1. Deploy the backend on Render (Option A steps 1–3).
2. Put the Render URL in `js/config.js` → `LIVE_API`.
3. Add your GitHub Pages URL to `ALLOWED_ORIGINS` on Render.
4. Enable GitHub Pages in your repo settings (Deploy from `main` branch).

---

## Quick local run (no deployment)

```
npm install
# create .env from .env.example and fill in your MySQL password
node server.js
```

Then open **http://localhost:3000** — done. Everything runs from one server.

# ACCelerate'26 — Full Deploy Guide

Everything you need to go from zero to live in under 20 minutes.

---

## What you have

```
accelerate26/
├── index.html          ← Frontend (single file, works in any browser)
└── backend/
    ├── server.js       ← Express API server
    ├── package.json    ← Node.js dependencies
    ├── schema.sql      ← Database setup (run once in Supabase)
    └── .env.example    ← Copy this to .env and fill in your values
```

---

## Step 1 — Set up Supabase (2 min)

Supabase is the free database. Your frontend already talks to it directly.

1. Go to **https://app.supabase.com** and sign in (or create a free account).
2. Open your existing project **ydbpcgvjvmecoykspcrl** (it's already in the code).
3. Click **SQL Editor** in the left sidebar.
4. Paste the entire contents of `backend/schema.sql` and click **Run**.
   - This creates the `participants` and `attendance` tables if they don't exist yet.
   - Safe to run again if you already have data — uses `create if not exists`.
5. Go to **Settings → API** and copy:
   - **Project URL** (already in the code)
   - **service_role** key → you'll need this for the backend `.env`
   - *(The anon key is already in `index.html` — that's fine for reads)*

---

## Step 2 — Run the backend locally (3 min)

The backend gives you server-side validation, rate limiting, and a clean API.

```bash
cd backend
cp .env.example .env
```

Open `.env` and fill in:
```
SUPABASE_URL=https://ydbpcgvjvmecoykspcrl.supabase.co
SUPABASE_SERVICE_KEY=your_service_role_key_from_step_1
ADMIN_USER=acc          # change this!
ADMIN_PASS=1234         # change this!
FRONTEND_ORIGIN=http://localhost:5500
```

Then:
```bash
npm install
npm start
```

You should see:
```
🚀  ACCelerate'26 Backend running on port 3001
📡  Health: http://localhost:3001/api/health
```

Test it: open `http://localhost:3001/api/health` in your browser.

---

## Step 3 — Open the frontend locally (1 min)

The `index.html` talks to **Supabase directly** (via their JS SDK), so it works
even without the backend running. Just open it in a browser:

```bash
# Option A — just double-click index.html in your file manager

# Option B — serve with VS Code Live Server (recommended for camera/QR access)
# Install the "Live Server" extension, right-click index.html → Open with Live Server
# It opens at http://127.0.0.1:5500

# Option C — Python
python3 -m http.server 5500
# Open http://localhost:5500
```

> **Camera note**: QR scanning requires HTTPS or localhost. Live Server gives you
> localhost which works. If you deploy to a domain, use HTTPS.

---

## Step 4 — Deploy the frontend (2 min, free)

The frontend is a single `index.html` file. Drag-and-drop deploy:

### Netlify Drop (easiest)
1. Go to **https://app.netlify.com/drop**
2. Drag `index.html` onto the page
3. Done — you get a URL like `https://amazing-name-123.netlify.app`

### Vercel
1. Go to **https://vercel.com** → New Project
2. Upload `index.html` (or connect a GitHub repo)
3. Done

### GitHub Pages (free, permanent)
1. Create a new public repo on GitHub
2. Upload `index.html` as the only file (name it `index.html`)
3. Go to repo **Settings → Pages → Source → main branch → / (root)**
4. Your URL: `https://yourusername.github.io/reponame`

---

## Step 5 — Deploy the backend (optional but recommended)

The backend adds rate limiting, server-side validation, and keeps the
service_role key out of the browser. Use it if you want production-grade security.

### Render (free tier, easiest)
1. Go to **https://render.com** → New → Web Service
2. Connect your GitHub repo (push the `backend/` folder contents)
   OR use **Deploy from existing repo** and set Root Directory to `backend`
3. Set:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
4. Under **Environment Variables**, add all keys from `.env`
5. Click **Create Web Service** — deploys in ~2 minutes
6. Your API URL: `https://your-service.onrender.com`

### Railway (free $5/month credits)
```bash
npm install -g @railway/cli
cd backend
railway login
railway init
railway up
railway variables set SUPABASE_URL=... SUPABASE_SERVICE_KEY=... ADMIN_USER=... ADMIN_PASS=...
```

### Fly.io (free tier)
```bash
npm install -g flyctl
cd backend
flyctl launch
flyctl secrets set SUPABASE_URL=... SUPABASE_SERVICE_KEY=... ADMIN_USER=... ADMIN_PASS=...
flyctl deploy
```

---

## Step 6 — Update CORS after deploying

Once your frontend is live on a real URL, update the backend `.env`:

```
FRONTEND_ORIGIN=https://your-site.netlify.app
```

And redeploy the backend (or update the env var in your hosting dashboard).

---

## API Reference (quick)

| Method | Path | What it does |
|--------|------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/login/admin` | `{username, password}` → authenticate admin |
| POST | `/api/login/student` | `{participant_id}` → authenticate student |
| GET | `/api/participants` | List all · `?search=query` for search |
| POST | `/api/participants` | Register new participant |
| GET | `/api/participants/:id` | Get one participant |
| GET | `/api/attendance` | Get records · `?day=1&date=YYYY-MM-DD` |
| POST | `/api/attendance/checkin` | `{participant_id, day}` |
| POST | `/api/attendance/checkout` | `{participant_id, day}` |
| GET | `/api/stats` | Live stats for hero section |

---

## Admin credentials (change before go-live!)

Default in `.env.example`:
- Username: `acc`
- Password: `1234`

Change these in your `.env` before deploying. For extra security,
use a strong password like `ACCadmin@2026!`.

---

## Troubleshooting

**QR scanner shows blank / camera not working**
→ You must be on `localhost` or `https://`. Plain `http://` on a real domain blocks camera access.

**"Participant not found" on student login**
→ Participants need to be registered first from the Admin → Register tab.

**Supabase "new row violates row-level security"**
→ Run the RLS policy section of `schema.sql` again in Supabase SQL Editor.

**Backend CORS error**
→ Make sure `FRONTEND_ORIGIN` in `.env` exactly matches your frontend URL (no trailing slash).

**Backend not starting**
→ Check Node version: `node --version` must be ≥ 18. Run `npm install` first.

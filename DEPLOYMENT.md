# Deployment Guide — BD-Pharm (PharmaLink UNILAG)

## 1. Database Setup (Turso / libSQL)

BD-Pharm uses **Turso (libSQL)** and automatically creates all required tables and indexes on first connection (`backend/src/config/schema.js`).

### Option A: Turso Dashboard (Web)
1. Sign in at [app.turso.tech](https://app.turso.tech) and open your database (e.g. `pharma-link-unilag`).
2. Copy the **Database URL** — it must have the exact form:
   `libsql://<database-name>-<org>.<region>.turso.io`
   *(Double-check that `.turso.io` appears only once.)*
3. Click **Create Token** (Read & Write), set an expiration (or Never), and copy the generated token immediately.

### Option B: Turso CLI
```bash
# Install Turso CLI (macOS / Linux)
curl -sSfL https://get.tur.so/install.sh | bash

# Sign in
turso auth login

# View database URL
turso db show pharma-link-unilag --url

# Generate an auth token
turso db tokens create pharma-link-unilag
```

### Local `.env` Setup
Create a `.env` file in the repository root (never commit `.env` to Git):
```env
TURSO_DATABASE_URL=libsql://<your-database>.turso.io
TURSO_AUTH_TOKEN=<your-turso-auth-token>
JWT_SECRET=<at-least-32-character-random-secret>
NODE_ENV=development
```

---

## 2. Full-Stack Deployment on Netlify (Frontend + Express API + Turso)

This repository is pre-configured for full-stack Netlify deployment via `netlify.toml` and `netlify/functions/api.js`:
- **Frontend SPA** builds to `frontend/dist`.
- **Backend Express API** runs on **Netlify Functions** (`/.netlify/functions/api`), with `/api/*` routed automatically.
- **Database** connects remotely to Turso over HTTPS/libSQL on cold start and initializes all tables in a single batched round-trip.

### Step-by-Step Netlify Setup
1. Push this repository to GitHub.
2. In [app.netlify.com](https://app.netlify.com), click **Add new site -> Import an existing project** and select your GitHub repository.
3. Netlify reads `netlify.toml` automatically:
   - **Build command**: `npm run build --workspace=@pharmalink/frontend`
   - **Publish directory**: `frontend/dist`
   - **Functions directory**: `netlify/functions`
4. Open **Site configuration -> Environment variables -> Add a variable** and set:
   - `NODE_ENV` = `production`
   - `TURSO_DATABASE_URL` = `libsql://<your-database>.turso.io`
   - `TURSO_AUTH_TOKEN` = `<your-turso-token>` (mark as **Secret**)
   - `JWT_SECRET` = strong random 32+ character string (generate with `openssl rand -hex 32`, mark as **Secret**)
   - `CLIENT_URL` = `https://<your-site-name>.netlify.app` *(optional; Netlify's `URL` env var is also allowed automatically)*
   - `ADMIN_EMAIL` = your admin email *(optional)*
5. Click **Deploy site** (or **Trigger deploy -> Clear cache and deploy site** after adding variables).
6. Verify deployment by opening:
   `https://<your-site-name>.netlify.app/api/health`
   Confirm `"connected": true` and `"mode": "turso-remote"`.

> **Note on File Uploads on Netlify**: Netlify Functions use an ephemeral `/tmp` filesystem. External PDF/Drive links in the Materials Vault persist permanently in Turso. For permanent direct file uploads in production, configure S3 or Cloudinary (`STORAGE_PROVIDER=s3` or `cloudinary`).

---

## 3. Environment Variables Reference
See `.env.example` for all supported server-side and build-time variables. Never prefix database tokens or `JWT_SECRET` with `VITE_`.

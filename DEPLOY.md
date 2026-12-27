# Deploying SkillDNA on free plans

Backend on **Render** (Docker), database on **Neon** or **Supabase** (PostgreSQL), frontend on
**Vercel**. Plan limits and screen labels change; where this guide and a dashboard disagree,
the dashboard is right.

Render and Vercel deploy from a Git repository they can read, such as your own fork. If you publish a
copy with changes of your own, run the checks in "Before you publish" first.

## What you need

- Accounts on Render, Vercel, and Neon or Supabase, and a Git host connected to the first two.
- A secret key. Make one and keep it somewhere private:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

## (a) The database

Pick one. Paste the string into Render only; never into a file in the repository.

**Neon**

1. Create a project. Choose the region closest to where the backend will run.
2. Click **Connect**, keep **Connection pooling** on, and copy the connection string. The host
   contains `-pooler`.
3. Make sure it ends with `?sslmode=require` (Neon may add `&channel_binding=require`; keep it).

```text
postgresql://USER:PASSWORD@ep-NAME-pooler.REGION.aws.neon.tech/DBNAME?sslmode=require
```

**Supabase**

1. Create a project and save the database password.
2. Click **Connect** and copy the **Session pooler** string (port `5432`). Do not use the
   direct connection: it needs IPv6.
3. Add `?sslmode=require`.

```text
postgresql://postgres.PROJECT_REF:PASSWORD@aws-0-REGION.pooler.supabase.com:5432/postgres?sslmode=require
```

The transaction pooler (port `6543`) also works; the app does not use prepared statements.
If the password has special characters, percent-encode them (`@` is `%40`).
`postgres://` and `postgresql://` are both accepted.

## (b) The backend on Render

1. **New > Blueprint**, and choose the repository. Render reads `render.yaml`.
2. Fill in the values it asks for:

| Variable | Value |
|---|---|
| `SECRET_KEY` | the key you generated (32 characters or more) |
| `DATABASE_URL` | the string from (a) |
| `CORS_ORIGINS` | for now `https://example.invalid`; you replace it in (d) |
| `ADMIN_EMAILS` | your Gmail address (see (f)) |
| `DEMO_MODE` | `1` to offer the demo, otherwise `0` |
| `GITHUB_TOKEN` | optional: a token with no scopes, raises GitHub's limit from 60 to 5,000 requests an hour |
| `ANTHROPIC_API_KEY` | optional: turns on AI-written interview and helper replies. It is billed by Anthropic |

3. Create it. The first build installs Tesseract and takes several minutes.
4. In the logs, look for `Database is at revision`, then `startup`. A `sqlite_in_production`
   warning means `DATABASE_URL` is empty: fix it, or everything is lost at the next restart.
5. Open `https://YOUR-SERVICE.onrender.com/health`. It should say `{"status":"healthy"}`.

The app refuses to start with a short `SECRET_KEY` or a missing `CORS_ORIGINS`; the log says which.

Keep it at **one instance and one worker**. The rate limiter and sign-in lockout are in memory.

The Blueprint also sets `CLIENT_IP_HEADER=cf-connecting-ip`, so that the sign-in limits use an
address a visitor cannot make up. Check it in (h): if the admin Activity tab shows the same
internal address for everyone, or no address, tell whoever maintains the app.

## (c) The frontend on Vercel

1. **Add New > Project**, choose the repository.
2. Set **Root Directory** to `frontend`. Vercel detects Vite: build command `npm run build`,
   output directory `dist`. No `vercel.json` is needed (the app uses `#/` addresses).
3. Under **Environment Variables**, add `VITE_API_URL` = `https://YOUR-SERVICE.onrender.com`
   (no trailing slash).
4. Deploy, and note the address, for example `https://skilldna.vercel.app`.

`VITE_API_URL` is built into the files. If you change it, redeploy. It is public: put no
secret in a `VITE_` variable.

## (d) Let the frontend call the backend

In Render, **Environment**, set `CORS_ORIGINS` to the Vercel address exactly: `https://`, no
path, no trailing slash. Separate several with commas. Save; Render restarts the service.

Vercel preview deployments have other addresses, so they cannot call the backend unless you
add them.

## (e) The demo account

With `DEMO_MODE=1` there is nothing to do: the container creates or refreshes the account each
time it starts, and a demo sign-in refreshes it if its dates have gone stale. The data is
invented and the account is read-only.

To fill it by hand (from your computer, with the backend's virtualenv):

```powershell
$env:DATABASE_URL = "PASTE_THE_CONNECTION_STRING"
```

```powershell
backend\.venv\Scripts\python.exe backend\scripts\seed_demo.py
```

```powershell
Remove-Item Env:DATABASE_URL
```

To switch the demo off, set `DEMO_MODE=0`. Open demo sessions stop working at once.

## (f) The first administrator

1. Set `ADMIN_EMAILS` to your Gmail address (in (b)).
2. **Register that address straight away, before you share the site.** The app does not verify
   email ownership, so whoever registers a listed address first becomes an administrator.
3. Sign in. **Admin** appears in the navigation.
4. Check the Admin > Users list: you should be the only admin.

Removing an address from `ADMIN_EMAILS` does not demote the account; use the Admin page.

## (g) Keep it awake (optional)

Render's free web service stops after 15 minutes without traffic, and the next visit waits
about a minute. The site explains the wait, but a ping avoids it.

1. In UptimeRobot (or another uptime service such as cron-job.org), add an **HTTP(s)** monitor.
2. URL `https://YOUR-SERVICE.onrender.com/health`, every **5 minutes**.

Know what this spends:

- One service awake all month uses about 744 of the free instance hours in a workspace. A
  second free service would run out. Check your current allowance in Render.
- `/health` asks the database at most once an hour (`HEALTH_DB_CACHE_SECONDS=3600`). That lets
  Neon sleep in between and stay within its free compute, and is still enough activity to stop
  Supabase pausing a quiet project. The cost: a database outage can go unnoticed for an hour.
- Check the uptime service's terms; free plans can be limited to non-commercial use.

## (h) Smoke test

- [ ] `/health` on the backend says healthy.
- [ ] The Vercel site loads, and the browser console shows no CORS errors.
- [ ] **Try the demo account** opens the dashboard, with the read-only banner.
- [ ] In the demo, an upload is refused with a clear message.
- [ ] Register a new account; the set-up screen appears.
- [ ] Upload a text PDF resume with your own name: it counts and the score changes.
- [ ] Upload a certificate image: this checks that OCR works in the container.
- [ ] Add a GitHub username.
- [ ] Open Report, Improve plan, Daily challenge, Practice.
- [ ] Sign out and in again.
- [ ] As admin, Admin > Activity shows your own network address, not an internal one.
- [ ] After 20 minutes without the ping, a visit shows "Waking up the server" and then works.

## (i) What is lost, and why that is acceptable

Render's free filesystem is temporary. **Uploaded files are deleted on every restart, spin-down
and redeploy.**

Kept, because it is in the database: accounts, the text read from each document, extracted
skills and confidences, scores, plans, practice results and the activity log. Scores are
computed from those rows, so nothing on screen changes.

This is acceptable for a demonstration or a student project because the app reads each file
once, at upload, and never serves it back. It is **not** acceptable if you need the original
documents later (to re-run text extraction, or to settle a dispute). Then attach a paid disk or
store files in object storage first.

One effect to know: deleting a user reports older files as already missing.

Free databases have their own limits and no backups you should rely on. Export what matters.

## Before you publish the repository

```powershell
git log --all --name-only --pretty=format: | Select-String -Pattern '\.env$|\.db$|uploads/.+' | Sort-Object -Unique
```

Only `backend/uploads/.gitkeep` should appear. A secret scanner such as
[gitleaks](https://github.com/gitleaks/gitleaks) checks the contents of every commit:

```powershell
gitleaks git .
```

## Not verified

This guide was written from the hosts' documentation. No service has been created and nothing has
been deployed. CI builds the Docker image, starts it and checks `/health`, on SQLite only and not on
Render.

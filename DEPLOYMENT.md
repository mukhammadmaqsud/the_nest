# AnorDesk: local development and deployment

## Local Windows development

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
.\.venv\Scripts\python backend/manage.py migrate
.\.venv\Scripts\python backend/manage.py runserver 127.0.0.1:8000
```

In a second terminal:

```powershell
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. Vite proxies API and media requests to Django.
Register a real account; passwords are hashed by Django. Accounts share no workspace data.
SQLite at `backend/db.sqlite3` and uploaded avatars in `backend/media/` survive restarts.
They are intentionally excluded from Git. Back up both paths together.
Existing anonymous browser notes are retained under their old localStorage keys;
they are not automatically assigned to an account.

## Server preparation

Docker Compose uses PostgreSQL, Django/Gunicorn, and Nginx. Create a `.env` with
`POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_USER`, a random `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, and
`CSRF_TRUSTED_ORIGINS` matching your HTTPS domain. Then run `docker compose up -d --build`.
Production refresh cookies require HTTPS. Put an HTTPS reverse proxy in front of port
8080 and restrict direct access to that port. Configure Nginx to forward the actual
HTTPS scheme only from the trusted proxy. Do not enable DEBUG in production.

PostgreSQL and avatars use persistent volumes. Schedule database dumps and media backups
to a separate destination and test restoring them before serving real users.
Compose migrations run automatically; back up before deploying schema changes.
CI runs frontend build/lint, timer regression tests, and Django authentication/isolation tests.
Automatic deployment needs a server and deployment credentials; none are configured yet.

## Vercel + Render + Neon

The repository includes `vercel.json` for React Router fallback, a same-origin API/media
proxy to Render, and `render.yaml` for the Django web service. On the production Vercel
project, leave `VITE_API_URL` empty so browser cookies use the same frontend origin.
In Render, set `DATABASE_URL` to Neon's pooled connection
string and configure `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and
`CSRF_TRUSTED_ORIGINS` for the deployed hostnames. Use comma-separated values when
more than one frontend hostname is needed. Never commit real environment values.

When the raw `*.vercel.app` and `*.onrender.com` domains are used, keep
`COOKIE_SAMESITE=None`; HTTPS is required. With `anordesk.example` and an API hostname such
as `api.anordesk.example`, `COOKIE_SAMESITE=Lax` is preferred. Render's filesystem is
ephemeral, so uploaded avatars need object storage before production use; Neon safely
stores database records but not media files.

## Current behavior and limits

- Auth uses short-lived JWT access tokens in memory and rotated HttpOnly refresh cookies.
- Notes and timer workspace are saved with optimistic revision checks. A stale device
  receives a conflict instead of overwriting another device's changes.
- Unsaved changes are retained in a per-account local outbox and retried. Logout flushes
  changes first; conflicts can be exported as JSON.
- Private profiles expose only nickname; notes are always private.
- Study hours reflect completed timer sessions. These self-reported statistics are not
  suitable for verified attendance or competition rankings.
- Chat, email verification, password recovery, shared editing, and deployment CD are not
  implemented. Public signup should add email delivery/recovery before production launch.
- Workspace storage currently uses a versioned JSON document per user (10 MB maximum),
  not individual note endpoints. This provides atomic saves, but very large workspaces
  and simultaneous device editing need a later per-note sync design.

New Compose databases default to `anordesk`. With an existing PostgreSQL volume, keep its original database/user names in `POSTGRES_DB` and `POSTGRES_USER`; changing environment names does not rename a stored database.

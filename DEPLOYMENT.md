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
Local development can use SQLite at `backend/db.sqlite3`; PostgreSQL is required for the full learning/concurrency test suite. Uploaded avatars in `backend/media/` survive local restarts.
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
Production uses the connected Vercel/Render projects; a push alone does not establish deployment health.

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
- Google SSO is the production sign-in method when configured. Messenger, password recovery and collaborative editing remain outside the current learning beta.
- Workspace storage currently uses a versioned JSON document per user (10 MB maximum),
  not individual note endpoints. This provides atomic saves, but very large workspaces
  and simultaneous device editing need a later per-note sync design.

New Compose databases default to `anordesk`. With an existing PostgreSQL volume, keep its original database/user names in `POSTGRES_DB` and `POSTGRES_USER`; changing environment names does not rename a stored database.

## Under-construction gate and showcase content

`BUILD_NOTICE=1` replaces Marketplace and Workspace with an "ustida ishlayapmiz" screen for
everyone except staff and the nicknames in `BUILD_NOTICE_NICKNAMES` (comma-separated, defaults to
`mukhammadmaqsud,muhammadmaqsud`). `GET /api/site/flags/` answers per session, so the exemption is
never a client-side list. Set `BUILD_NOTICE=0` on Render to open both areas again. Teacher access
still requires `TEACHER_MODE_ENABLED=1`, which is set on the live `the_nest` service together with
`TEACHER_REGISTRATION_OPEN=1` since 2026-11-28.

`python manage.py seed_showcase --teacher <nickname> --student <nickname>` creates four courses
(public, request-join, private with code `GIT2026`, one draft) and three classes (public,
request-join, private) with lessons, handouts, a to-do board dated for Asia/Tashkent and teacher chat
messages, then enrolls the student where joining is immediate. It is rerunnable and never edits rows
it did not create; `--clean` removes exactly its own rows (classes are hard-deleted so their invite
codes are released).

Render's free plan has no Shell or SSH, so the same command is reachable in the browser at
`/api/auth/owner-console/showcase/` while logged in with an address listed in `OWNER_CONSOLE_EMAILS`.
The page runs the identical command through `call_command`, reports its output and writes a console
log entry, and the removal button needs its confirmation box ticked.

## Free course beta

See [the learning loop guide](docs/free-beta-learning.md) for teacher publishing, free enrollment, video progress and lesson Q&A. Apply all migrations on deploy. Set `GOOGLE_FRONTEND_URL=https://anordesk.uz`; `GOOGLE_REDIRECT_URI` defaults to that origin plus `/api/auth/google/callback/`. Existing dashboard values must match the Google OAuth client allowlist.

# October 29 runtime checks

## Health check

Commit `ed47cd3` can return 429 from `/api/auth/csrf/`: the endpoint has a 600/minute shared CSRF budget and is behind the API ingress budgets (600/10 seconds and 6000/minute per identified IP). Authenticated requests can also encounter session budgets. October 28 code used a 600/hour bootstrap quota. A health probe must not share these application quotas.

The minimal fix is already in `793a851`: `backend/core/health.py`, `backend/config/urls.py`, and `render.yaml` expose `/healthz/` outside API authentication, storage and rate limits. Keep production secret checks and API protections enabled.

After deploying, set **Render → the_nest → Settings → Health Check Path** to `/healthz/`. The repository value alone does not prove that a manually configured service has applied it. Do not use `/` (no Django route) or `/api/auth/csrf/` for this probe.

```sh
curl --fail-with-body -i https://the-nest-4ghc.onrender.com/healthz/
```

Expected: HTTP 200, `Cache-Control: no-store`, `{"status":"ok"}`. `core.test_health` fills the actual atomic counters locally and verifies that the old probe returns 429 while GET/HEAD `/healthz/` remain 200. No production flood test is required.

## Messenger

Reading restored history is not proof of live messaging recovery: writes and live delivery still require the socket and Redis. Local integration tests now exercise authenticated live send, delivery, history and ping with the shared Redis limiter enabled. That checks compatibility of the code, not the production broker's availability.

Run on the deployed backend, with its existing environment, without printing credentials:

```sh
python manage.py check_messenger_runtime
```

If a Render Shell is unavailable, the verified owner can open `/api/auth/owner-console/system/` and press **Messenger ulanishini tekshirish**. It reports the actual server interface, public socket configuration validity, allowed frontend origin, Redis connectivity/EVAL and an isolated Channels round trip. Tests use a unique Redis namespace and expire within 10 seconds; no user chat is opened or modified. Only fixed error codes are returned; provider messages and URLs are never emitted.

Apply the smallest change indicated by the deployed result:

| Result | Setting/action |
| --- | --- |
| `WSGI` | Use the Daphne ASGI start command below. |
| Invalid WebSocket address | Set `MESSENGER_WEBSOCKET_URL=wss://the-nest-4ghc.onrender.com/ws/messenger/`. |
| Frontend origin not allowed | Add `https://anordesk.uz,https://www.anordesk.uz` to `WEBSOCKET_ALLOWED_ORIGINS`. |
| `redis_missing` / `redis_auth` | Correct the server's `REDIS_URL` using the Redis provider's current connection details. Keep credentials in Render Environment. |
| `redis_quota` | Restore capacity at the Redis provider (quota reset/plan capacity). Raising application throttle values does not restore a provider quota. |
| `redis_connections` | Inspect provider connection capacity and application pool/worker counts before changing them. |
| `redis_timeout` / `redis_connection` | Check the Redis endpoint, availability, network reachability and TLS scheme against provider settings. Do not disable TLS verification. |
| `redis_command` | The broker credentials/service must support the required Redis Lua, sorted-set and blocking receive operations. |
| `redis_cache_format` | Inspect/reset only the broker epoch key after confirming incompatible stored data; do not flush the database or user data. |
| All checks `ok` | Inspect the actual browser socket handshake/close and authentication; broker health alone cannot prove that browser-to-server delivery works. |

The start command already recorded in `render.yaml` is:

```sh
daphne --http-timeout 60 --websocket-max-message-size 24000 --websocket-max-frame-size 24000 -b 0.0.0.0 -p "$PORT" --websocket_connect_timeout 10 --ping-interval 25 --ping-timeout 15 config.asgi:application
```

Production alert logs, actual dashboard settings and the user's private authenticated socket are not accessible from the development session. Do not report a production root cause or complete live recovery based solely on passing tests or a healthy HTTP route.

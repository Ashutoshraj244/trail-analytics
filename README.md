# Trail

Trail is a self-hosted visitor analytics dashboard. Create an account, add a project for your website, and embed its tracking snippet. The dashboard shows visitor journeys, click heatmaps, funnels, retention, and live activity. Each account can manage multiple sites.

MongoDB stores events, accounts, and analysis results. Redis caches repeated analytics queries and shares request limits across API instances. An optional BullMQ worker runs Gemini analyses in the background.

## Screenshots

### Agentic Insights
Request an analysis for the selected project. The worker can query page statistics, funnels, heatmaps, and retention. The dashboard shows job progress and saves the finding, evidence, and suggested action for later.

![Agentic Insights](assets/screenshots/insights.png)

### Overview Dashboard
Date-range snapshot of total users, sessions, events, page views, average
session duration, and bounce rate, with time-range filtering and a
breakdown of activity by event type.

![Overview](assets/screenshots/overview.png)

### Heatmaps
Visualizes where users are clicking on your pages, normalized across screen sizes. Includes both dot and density (glow) modes.

![Heatmaps](assets/screenshots/heatmap.png)

### Funnels
Build custom multi-step funnels (e.g. homepage → pricing → checkout) and
visualize per-step drop-off — this is the underlying data the Agentic Insights
engine reasons over.

![Funnels](assets/screenshots/funnels.png)

### Sessions
Full session-level detail — entry page, device, duration, event count, and
status — searchable and filterable by device, browser, and recency.

![Sessions](assets/screenshots/sessions.png)

### Page Analytics
Per-page breakdown of views, unique visitors, click volume, and average time
on page, with raw event export.

![Pages Analytics](assets/screenshots/pages.png)

## What's in here

```
trail-analytics/
├── backend/        Express JavaScript API, MongoDB/Mongoose, Socket.io
├── tracker-sdk/     The vanilla JS snippet sites embed (tracker.js + a demo page)
└── frontend/        Next.js 15 dashboard
```

The backend and frontend have separate npm manifests. The dependency-free tracker is served as a static script.
The three components communicate over HTTP and Socket.IO.

## Tech stack

- **Backend:** Node.js, Express, JavaScript, Mongoose, Zod for validation, Socket.io for the live feed, Helmet +
  rate limiting for basic hardening
- **Tracker:** zero-dependency vanilla JS, no build step
- **Frontend:** Next.js 15 (App Router), JavaScript, Tailwind, TanStack Query, Recharts, socket.io-client

## Quickstart

**Upgrading an existing installation?** Back up your database and pause writers first. If you use standalone MongoDB, restore the backup into a replica set and update `MONGO_URI`. From `backend`, run `npm run migrate:project-indexes` against the database you plan to use before starting the API. Follow the [project migration](#migrate-existing-projects) before sending traffic to the upgraded API.

Use Node.js 22 or newer. Open one terminal for the backend, one for the frontend, and a browser tab for
the demo page that has the tracker installed.

### 1. MongoDB

Easiest path: a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster. If you already have a shared
Atlas cluster from another project, you don't need a new one — just point `MONGO_URI` at a fresh database name
on the same cluster (e.g. `.../trail-analytics?retryWrites=true...`) and Mongo will create it on first write.
Ingestion uses MongoDB transactions. Use Atlas or a local MongoDB replica set. A standalone
`mongod` cannot run transactions. For a new local development database:

```bash
mkdir -p "$HOME/.trail-dev-mongo"
mongod --dbpath "$HOME/.trail-dev-mongo" --bind_ip 127.0.0.1 --replSet trail-dev
# In another terminal, initialize the replica set once.
mongosh --eval 'rs.initiate({_id:"trail-dev",members:[{_id:0,host:"localhost:27017"}]})'
```

Store the database directory outside version control. Wait until `mongosh --quiet --eval 'db.hello().isWritablePrimary'` returns `true`.

### 2. Redis and backend

For local development you can share one Redis instance across the three workloads. The named volume keeps its data when you replace the container.

```sh
docker run --name trail-redis -p 127.0.0.1:6379:6379 -v trail-redis-data:/data -d redis:7.4 redis-server --appendonly yes --maxmemory-policy noeviction
```

```bash
cd backend
cp .env.example .env       # check MONGO_URI and REDIS_URL
npm ci
npm run dev
```

This starts the API on `http://localhost:4000`. Check `http://localhost:4000/api/health` — you should get
`{ "success": true, "status": "ok" }`.

### 3. Frontend

```bash
cd frontend
cp .env.local.example .env.local   # defaults already point at localhost:4000, edit if needed
npm ci
npm run dev
```

Open `http://localhost:3000` and create an account. Sign in and create a project under **Projects**.

### 4. Send it some data

Use the tracking snippet under **Projects**. For the local demo, replace `demo-project`
in `tracker-sdk/example/index.html` with the new project ID before opening it. If the project
has an origin allowlist, add `http://localhost:8080`. From the repository root, run the following command and open `http://localhost:8080/example/`.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory tracker-sdk
```

For your own site, serve `tracker-sdk/tracker.js` at `/tracker.js` on that site and copy the snippet from **Projects**. Use your HTTPS API URL in production. A local example follows.

```html
<script src="/tracker.js"></script>
<script>
  Analytics.init({ projectId: "your-project-id", apiUrl: "http://localhost:4000/api/events" });
</script>
```

See `tracker-sdk/README.md` for the full config reference and what each event type captures.

### 5. Run Agentic Insights (optional)

Set `GEMINI_API_KEY` in the worker environment. From a separate terminal in `backend`, run `npm run worker`. The worker and API must use the same MongoDB database, queue Redis instance, and `REDIS_PREFIX`. If the API has no Gemini key, set `INSIGHTS_ENABLED=true` there and restart it. Open **Insights** and request an analysis. You can reload the page while the job runs.

## Environment variables

**`backend/.env`**

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/trail-analytics` | API fallback only. Set an explicit database URI for migration. Use a replica set or compatible sharded deployment. |
| `REDIS_URL` | unset | Shared fallback for all Redis roles. The example uses localhost. |
| `CACHE_REDIS_URL`, `RATE_LIMIT_REDIS_URL`, `QUEUE_REDIS_URL` | `REDIS_URL` | Independent Redis instances. The rate-limit connection is required in production. |
| `REDIS_PREFIX` | `trail` | Use a unique namespace for each environment. |
| `TRUST_PROXY_HOPS` | `0` | Set only when traffic always reaches Express through a fixed trusted proxy chain. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | unset | Optional Google OAuth settings on the API and its callback URL. |
| `INSIGHTS_ENABLED` | unset | Set to `true` on the API to accept jobs when only the worker has a Gemini key. |
| `GEMINI_API_KEY` | unset | Optional backend-only credential. Enables sending authorized project analytics to Gemini. |
| `NODE_ENV` | `development` | Set to `production` for a production runtime. |
| `CLIENT_ORIGIN` | `http://localhost:3000` | comma-separated if you need more than one |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | `60000` / `300` | applies to the dashboard-facing API; ingestion gets 4x this ceiling |
| `SESSION_IDLE_TIMEOUT_MIN` | `30` | inactivity threshold used when reporting stored session status |
| `LIVE_VISITOR_WINDOW_SEC` | `60` | how recent a session's last event needs to be to count as "live" |

**`frontend/.env.local`**

| Variable | Default |
|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api` |
| `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000` |

## Architecture

```
Website tracker → POST /api/events → validate project and batch → MongoDB transaction
                                                                  ↓ after commit
                                                             Socket.IO live feed

Dashboard → session cookie → account and project checks → analytics cache → MongoDB on miss
                                                       → Insights admission → MongoDB job
Worker → reconcile pending MongoDB jobs → BullMQ → Gemini + analytics tools → saved insight
Dashboard → poll job status → read saved insights
```

## Design decisions / assumptions worth knowing about

- **Sessions don't use the tracker's own WebSocket connection.** The tracker stays dependency-light and only
  ever does `fetch`/`sendBeacon` to the events endpoint. The backend queries MongoDB for recently active
  sessions and broadcasts counts and new events over Socket.IO to dashboard clients.
- **The heatmap renders a normalized grid, not a screenshot of the real page.** Click coordinates are captured
  and normalized against the viewport they happened in, then bucketed so they line up across screen sizes — but
  the "page" underneath is a placeholder, not a pixel-accurate render. Getting an actual screenshot under there
  would mean standing up a headless-browser capture service; noted under future improvements.
- **Dead click detection is a heuristic**, not a guarantee — it flags clicks on non-interactive elements where
  no DOM mutation or navigation happened within ~600ms. Good for spotting patterns, not airtight.
- **Retention is computed from raw session timestamps when the cache expires**, not a precomputed cohort table. Fine at
  demo scale; at real scale you'd materialize this with a scheduled job instead of recomputing it live.
- **Custom events** (`Analytics.track("whatever", {...})`) aren't restricted to the built-in event types — the
  validator accepts names from 1 to 64 characters and checks the event envelope. The dashboard's prebuilt charts are built around the standard
  set, but custom events still land in Mongo and you can query them directly.

## Known limitations & what I'd do differently at scale

- **Event ingestion runs one transaction per request.** It attempts the project-scoped event insert first. Each new event updates its session and visitor. Replays skip those updates. Writes for a batch run sequentially. Fine for a demo's worth of traffic; for real volume I'd push events
  onto a queue (Redis Streams / Kafka / SQS) and have a worker batch-write with `bulkWrite`, so the ingestion
  endpoint stays a thin, fast write to a queue instead of doing the aggregation work inline.
- **Session timelines** show tracked events. Pixel-level playback is unavailable.
- **Geo-location lookup isn't implemented.** There's no IP → country/region resolution anywhere in the tracker
  or backend. Adding it would mean either a paid/rate-limited IP geolocation API or a local MaxMind-style
  database — didn't want to bake in a dependency on a third-party service for a self-hosted tool without
  flagging it first.
- **Heatmaps are click-only.** Scroll depth is tracked and stored (`scroll_depth` events), but there's no scroll
  heatmap view aggregating it visually yet — the data's there, the chart isn't.

## Testing

```bash
cd backend
npm test
```

Runs against a temporary MongoDB replica set (`mongodb-memory-server`), so it doesn't touch your real database.
Heads up: the first run downloads a small `mongod` binary, so it needs internet access once.

## Dashboard access

The dashboard and API must use the same site, such as `trail.example.com` and
`api.example.com`, over HTTPS in production. Set `CLIENT_ORIGIN` to the exact
dashboard origin. Use the first configured origin for the Google return link.
Local development uses `localhost` for both apps. Ports can differ. Dashboard sessions expire after seven days. Signing out revokes the current session in MongoDB. The API sets
a host-only, HttpOnly, SameSite=Lax cookie and requires an allowed Origin on
cookie-authenticated writes. Neither the account cookie nor a dashboard token
belongs in tracker code. Legacy dashboard tokens do not grant access.

For Google, configure a Web OAuth client with an authorized callback such as
`http://localhost:4000/api/auth/google/callback`. Set the three Google variables
on the API. An exact subject match signs a Google user in. A verified Google
email can create a new account. If that address already belongs to a password
account, sign in with the original method. Account linking and password resets
are outside this release.

## Migrate existing projects

1. Pause writers and take a verified MongoDB backup. Rehearse the migration against
   a restored copy with a replica set. Apply `npm run migrate:project-indexes` only
   if the older global event or session indexes are still installed.
2. Have owners register. Verify who owns each legacy identifier and prepare a private
   JSON manifest outside the checkout. Each row is an object like
   `{"projectId":"legacy-site","ownerEmail":"owner@example.com","name":"Legacy site"}`.
3. In `backend`, set `MONGO_URI` explicitly. Run `npm run migrate:projects -- /path/manifest.json` for a read-only check of the mapping. Apply it with `npm run migrate:projects -- /path/manifest.json --apply`. New records retain the original
   tracker ID. The operation leaves existing assignments and all analytics unchanged.
   IDs omitted from the manifest stay inaccessible and cannot accept public events.
4. Verify each owner can open the project. Resume tracking when the owned dashboard
   and ingestion both work. To roll back, stop writers and redeploy the prior version
   with its previous configuration. It ignores the new collections. Restore the
   backup only if needed and account for any writes made after the backup.

Archiving disables ingestion and all access to the project. The data remains in MongoDB.
Settings changes increment the project's analytics cache version. For a manual reset,
pause writes and increment `analyticsVersion` after changing the data, before reopening
access. Bump the cache key version when calculation semantics change. Old keys expire
without a Redis key scan.

## Redis and the Insights worker

Run `npm run worker` from `backend` with the same MongoDB and queue Redis
configuration as the API. The worker needs `GEMINI_API_KEY` for live analysis. Set `INSIGHTS_ENABLED=true` on the API for deployments where only the worker holds the key.
Use `GET /api/health` for API liveness and `GET /api/ready` for database and Redis connection status. Readiness returns 503 when MongoDB is disconnected or configured rate-limit Redis is unavailable. Cache and queue outages appear in the response body. A queued job can survive a worker outage in MongoDB. If it stays queued, check the worker process, its Redis connection, and whether its database and namespace match the API.
Run one worker to start. Admission pauses at approximately 1,000 unfinished jobs. The queue allows four starts per minute and two analyses in progress across workers. Each project has a five-minute cooldown and can have one active job.

Use persistent, backed-up queue Redis with `maxmemory-policy noeviction`. Use a
separate size-limited cache Redis, typically with `allkeys-lru`. Give rate limit
counters their own Redis if they must survive eviction pressure and maintain separate
failure budgets. Logical database numbers do not isolate memory or eviction.

## Architecture decisions

| Area | Previous behavior and alternatives | Choice, trade-off and affected paths |
|---|---|---|
| Accounts | Project tokens authorized HTTP and sockets. JWT refresh rotation, Redis sessions and MongoDB sessions were considered. | Use opaque cookies and hashed MongoDB session IDs. This adds MongoDB lookups and makes expiration and revocation immediate on new requests. See the account models, auth routes and account provider. |
| Google | No provider verification on main. Browser ID tokens and a backend authorization code exchange were considered. | The Google library handles code exchange and ID token validation. Use one-time MongoDB state, PKCE and a verified nonce. Google sub is unique, and verified email collisions require the original login. See the auth routes and OAuth attempt model. |
| Project access | Callers supplied project IDs and used tokens. Roles and owner-only access were considered. | One owner per project. Verify ownership before queries and periodically recheck live sockets. Archive instead of deleting analytics. Keep tracker ingestion public with explicit project and optional origin checks. Origins are a browser abuse mitigation. See project routes, ingestion middleware and migration. |
| Caching | Every analytics request ran MongoDB aggregations. Precomputed rollups and cache-aside were considered. | Cache complete responses for 45 seconds for overview, pages, event distribution and funnels, 90 seconds for heatmaps and 10 minutes for retention, with jitter. Cap values at 192 KiB and bound per-project key counts. Coalesce in-process misses. Fall back to MongoDB on cache errors. Gemini tools keep their direct queries and deadlines. See analytics controllers and `analyticsCache.js`. |
| Rate limits | Counters were per-process. Sliding windows and token buckets would add policy complexity. | Share fixed windows using `express-rate-limit` and Redis. Count tracker events atomically in addition to request limits. Apply independent IP, account, project and login policies. Distributed write controls return 503 when rate Redis is down. Dashboard reads use local counters when required. See `rateLimiter.js`. |
| Jobs | HTTP held the request open during Gemini analysis. Queue-only state would lose status when Redis is rebuilt. | Persist cooldown and admission in one MongoDB transaction. Reconcile durable jobs with BullMQ, use an execution lease and cap attempts, and save the result and completed status together. The dashboard polls status across reloads. A crash can cause another provider call, while result storage is idempotent. See insight jobs, worker, and Insights UI. |

Cache logs include hits, misses, hit ratio, errors and cumulative Redis, MongoDB and
request timing. Compare intervals with comparable query mixes. A cache hit can avoid
the database work for the full response. Queue job records retain terminal state for 30 days.
Live socket counts reconcile from MongoDB, while immediate event broadcasts remain local to
the API instance that handled ingestion.

### Integration checks

`npm test` covers the tracker, analytics, account and migration regressions. Set
`TRAIL_TEST_REDIS_URL` to a test Redis instance to exercise real distributed counters,
cache hits, repair of malformed cache entries, normalized login counters, and queue recovery. The tests ignore application Redis URLs and provider credentials. To run the Chromium smoke test, build the frontend with
`NEXT_PUBLIC_API_URL=http://127.0.0.1:4100/api` and
`NEXT_PUBLIC_SOCKET_URL=http://127.0.0.1:4100`, then run `npm run test:browser` in
`backend`. Set `MONGOMS_SYSTEM_BINARY` if using a local MongoDB 7.0.24 executable.

The integration suite verifies normalized email registration, logout and expiry,
Google state/PKCE/nonce with a mocked exchange, project isolation, socket revocation,
migration reruns, shared rate counters, cache fallback, and worker recovery. The
Chromium smoke also verifies the tracker unload path, live project selection,
dashboard login and project editing. Live Google and Gemini require deployment credentials.

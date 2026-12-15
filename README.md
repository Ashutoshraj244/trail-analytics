# Trail

A self-hosted visitor analytics platform — think a slimmed-down Hotjar/PostHog you actually own. Drop a tracking
snippet on any site, and Trail gives you session replay-style journeys, click heatmaps, funnels, retention, and a
live visitor feed, all backed by your own MongoDB.

This was built as a portfolio piece, so it's optimized for "actually works end to end and is pleasant to read,"
not for handling millions of events a day. Where I cut corners for that reason, I've said so below — see
[Known limitations & what I'd do differently at scale](#known-limitations--what-id-do-differently-at-scale).

## Screenshots

### Agentic Insights
The standout feature — a Gemini-powered agent that autonomously calls internal
analytics tools (`getPageStats`, `getFunnel`, `getHeatmapSummary`) to detect
patterns like funnel drop-off, then returns evidence-backed findings with a
suggested action. Not a chat wrapper — the agent decides which tools to call
based on the question.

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

**Upgrading an existing installation?** Back up your database and pause writers first. If you use standalone MongoDB, restore the backup into a replica set and update `MONGO_URI`. From `backend`, run `npm run migrate:project-indexes` against the database you plan to use before starting the API. Set up a token for each existing project using [Dashboard access](#dashboard-access).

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

### 2. Backend

```bash
cd backend
cp .env.example .env       # set MONGO_URI and a dashboard token before starting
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

Open `http://localhost:3000`. Follow [Dashboard access](#dashboard-access) to configure and enter a token
for `demo-project`. The unlocked dashboard displays data after the tracker sends events.

### 4. Send it some data

Open `tracker-sdk/example/index.html` directly in a browser (no server needed, it's a static file) with the
backend running. Click around, scroll, let it sit for a few seconds. Then refresh the dashboard — the project ID
in the demo page is `demo-project`, which is also the dashboard's default, so you shouldn't have to change
anything.

To track a real site instead, drop this near the top of `<body>`:

```html
<script src="tracker.js"></script>
<script>
  Analytics.init({ projectId: "your-project-id", apiUrl: "http://localhost:4000/api/events" });
</script>
```

See `tracker-sdk/README.md` for the full config reference and what each event type captures.

## Environment variables

**`backend/.env`**

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/trail-analytics` | API fallback only. Set an explicit database URI for migration. Use a replica set or compatible sharded deployment. |
| `DASHBOARD_PROJECT_TOKENS` | `{}` | Backend-only JSON mapping of project IDs to distinct viewer tokens. Empty locks dashboard reads and Socket.IO. |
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
  tracker.js (on your site)
        │  batches events, flushes via fetch / sendBeacon
        ▼
  POST /api/events  ──────────────►  Express + Zod validation
        │                                   │
        │                          transaction deduplicates Event, updates Session + User;
        │                          emits Socket.IO after commit
        ▼                                   │
     MongoDB                                ▼
  (Users / Sessions / Events,        connected dashboards get
   indexed on session/user/          live counts + event feed
   page/timestamp/eventType)
        │
        ▼
  GET /api/analytics/*, /api/sessions, /api/heatmap, /api/users, /api/export
        │
        ▼
  Next.js dashboard (React Query + Socket.io for the live tab)
```

Backend folder structure follows a fairly standard layered split — `routes → controllers → services →
repositories → models` — so validation, business logic, and the actual Mongoose queries stay in their own
lanes. It's more ceremony than a project this size strictly needs, but it's the structure I wanted to be able to
talk through in an interview.

## Design decisions / assumptions worth knowing about

A few places where the original spec was ambiguous or where I made a deliberate trade-off, so it's not a
surprise when you go looking for something:

- **Sessions don't use the tracker's own WebSocket connection.** The tracker stays dependency-light and only
  ever does `fetch`/`sendBeacon` to the events endpoint. The backend queries MongoDB for recently active
  sessions and broadcasts counts and new events over Socket.IO to dashboard clients.
- **The heatmap renders a normalized grid, not a screenshot of the real page.** Click coordinates are captured
  and normalized against the viewport they happened in, then bucketed so they line up across screen sizes — but
  the "page" underneath is a placeholder, not a pixel-accurate render. Getting an actual screenshot under there
  would mean standing up a headless-browser capture service; noted under future improvements.
- **Dead click detection is a heuristic**, not a guarantee — it flags clicks on non-interactive elements where
  no DOM mutation or navigation happened within ~600ms. Good for spotting patterns, not airtight.
- **Retention is computed from raw session timestamps at request time**, not a precomputed cohort table. Fine at
  demo scale; at real scale you'd materialize this with a scheduled job instead of recomputing it live.
- **Custom events** (`Analytics.track("whatever", {...})`) aren't restricted to the built-in event types — the
  validator accepts names from 1 to 64 characters and checks the event envelope. The dashboard's prebuilt charts are built around the standard
  set, but custom events still land in Mongo and you can query them directly.

## Known limitations & what I'd do differently at scale

Being upfront about this since it's the kind of thing that comes up in a project defense:

- **Event ingestion runs one transaction per request.** It attempts the project-scoped event insert first. Each new event updates its session and visitor. Replays skip those updates. Writes for a batch run sequentially. Fine for a demo's worth of traffic; for real volume I'd push events
  onto a queue (Redis Streams / Kafka / SQS) and have a worker batch-write with `bulkWrite`, so the ingestion
  endpoint stays a thin, fast write to a queue instead of doing the aggregation work inline.
- **No Redis cache layer**, even though the original brief mentioned it as optional. The aggregation queries
  (overview, page stats) hit Mongo directly every time. Caching the overview response for 30-60s per project
  would cut load a lot for not much complexity.
- **Session replay** (actual pixel-level playback, vs. the event timeline this has) wasn't attempted — it's a
  genuinely large feature on its own and was called out as "future improvements" rather than core scope in the
  original brief.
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

Configure a separate random token for each project in the backend's `DASHBOARD_PROJECT_TOKENS` JSON
object. Generate a token with `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`.
Use `DASHBOARD_PROJECT_TOKENS='{"demo-project":"<generated token>"}'` in the local backend environment,
replacing the placeholder with your token. Restart the backend after configuration and enter the token in the dashboard after selecting that project. Keep tokens in backend configuration and use
HTTPS outside localhost. Public tracker snippets use the project ID alone. The tracker can send events
while the dashboard is locked. An empty token mapping leaves private API routes locked.

## Dashboard sign-in

Set `NEXTAUTH_URL` to the dashboard's URL and generate `NEXTAUTH_SECRET` with
`openssl rand -base64 32`. Set `AUTH_MONGO_URI` to the MongoDB database for dashboard
accounts. Visitors can create an account with an email and password. They still need the
selected project's token to access its analytics.

To enable Google sign-in, create a Web application OAuth client in Google Cloud.
Add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI for local
development. Use the deployed dashboard URL with the same path for production. Set
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the frontend environment and restart it.

### Demo mode

Set `DASHBOARD_DEMO_TOKEN` in the backend to a separate random token. Leave
`demo-project` out of `DASHBOARD_PROJECT_TOKENS` when public demo mode is enabled. Use
`demo-project` only for data you are comfortable sharing publicly. After signing in,
choose **Enter demo mode** on that project's token form to fill the token, then select
**Unlock dashboard**. Visitors can browse demo analytics. Generating new Gemini insights
requires a private project's token.

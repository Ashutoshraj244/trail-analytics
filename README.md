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

![Agentic Insights](docs/images/insights.png)

### Overview Dashboard
Real-time snapshot of total users, sessions, events, page views, average
session duration, and bounce rate, with time-range filtering and a live
breakdown of activity by event type.

![Overview](docs/images/overview.png)

### Heatmaps
Visualizes where users are clicking on your pages, normalized across screen sizes. Includes both dot and density (glow) modes.

![Heatmaps](docs/images/heatmap.png)

### Funnels
Build custom multi-step funnels (e.g. homepage → pricing → checkout) and
visualize per-step drop-off — this is the underlying data the Agentic Insights
engine reasons over.

![Funnels](docs/images/funnels.png)

### Sessions
Full session-level detail — entry page, device, duration, event count, and
status — searchable and filterable by device, browser, and recency.

![Sessions](docs/images/sessions.png)

### Page Analytics
Per-page breakdown of views, unique visitors, click volume, and average time
on page, with raw event export.

![Pages Analytics](docs/images/pages.png)

## What's in here

```
trail-analytics/
├── backend/        Express + TypeScript API, MongoDB/Mongoose, Socket.io
├── tracker-sdk/     The vanilla JS snippet sites embed (tracker.js + a demo page)
└── frontend/        Next.js 15 dashboard
```

Each folder is its own npm project with its own `package.json` — there's no monorepo tooling, just three
things that talk to each other over HTTP/WebSocket.

## Tech stack

- **Backend:** Node.js, Express, TypeScript, Mongoose, Zod for validation, Socket.io for the live feed, Helmet +
  rate limiting for basic hardening
- **Tracker:** zero-dependency vanilla JS, no build step
- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind, TanStack Query, Recharts, socket.io-client

## Quickstart

You'll want three terminals: one for the backend, one for the frontend, and a browser tab for the demo page
that has the tracker installed.

### 1. MongoDB

Easiest path: a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster. If you already have a shared
Atlas cluster from another project, you don't need a new one — just point `MONGO_URI` at a fresh database name
on the same cluster (e.g. `.../trail-analytics?retryWrites=true...`) and Mongo will create it on first write.
Running Mongo locally with `mongod` works exactly the same way, just swap the connection string.

### 2. Backend

```bash
cd backend
cp .env.example .env       # then edit MONGO_URI if you're not using the default local one
npm install
npm run dev
```

This starts the API on `http://localhost:4000`. Check `http://localhost:4000/api/health` — you should get
`{ "success": true, "status": "ok" }`.

### 3. Frontend

```bash
cd frontend
cp .env.local.example .env.local   # defaults already point at localhost:4000, edit if needed
npm install
npm run dev
```

Dashboard's now at `http://localhost:3000`. It'll be empty until some events come in — that's what the next
step is for.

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
| `MONGO_URI` | `mongodb://127.0.0.1:27017/trail-analytics` | Atlas connection string works the same way |
| `CLIENT_ORIGIN` | `http://localhost:3000` | comma-separated if you need more than one |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | `60000` / `300` | applies to the dashboard-facing API; ingestion gets 4x this ceiling |
| `SESSION_IDLE_TIMEOUT_MIN` | `30` | how long a session can go quiet before it's swept as ended |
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
        │                          upserts User + Session,
        │                          inserts Event, emits Socket.io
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
  Next.js dashboard (React Query polling + Socket.io for the live tab)
```

Backend folder structure follows a fairly standard layered split — `routes → controllers → services →
repositories → models` — so validation, business logic, and the actual Mongoose queries stay in their own
lanes. It's more ceremony than a project this size strictly needs, but it's the structure I wanted to be able to
talk through in an interview.

## Design decisions / assumptions worth knowing about

A few places where the original spec was ambiguous or where I made a deliberate trade-off, so it's not a
surprise when you go looking for something:

- **Sessions don't use the tracker's own WebSocket connection.** The tracker stays dependency-light and only
  ever does `fetch`/`sendBeacon` to the events endpoint. The backend itself maintains an in-memory map of
  recently-active sessions per project and broadcasts that over Socket.io to *dashboard* clients. Simpler, and
  it means the tracker never needs an open socket just sitting on a visitor's page.
- **The heatmap renders a normalized grid, not a screenshot of the real page.** Click coordinates are captured
  and normalized against the viewport they happened in, then bucketed so they line up across screen sizes — but
  the "page" underneath is a placeholder, not a pixel-accurate render. Getting an actual screenshot under there
  would mean standing up a headless-browser capture service; noted under future improvements.
- **Dead click detection is a heuristic**, not a guarantee — it flags clicks on non-interactive elements where
  no DOM mutation or navigation happened within ~600ms. Good for spotting patterns, not airtight.
- **Retention is computed from raw session timestamps at request time**, not a precomputed cohort table. Fine at
  demo scale; at real scale you'd materialize this with a scheduled job instead of recomputing it live.
- **Custom events** (`Analytics.track("whatever", {...})`) aren't restricted to the built-in event types — the
  validator just checks for a non-empty string. The dashboard's prebuilt charts are built around the standard
  set, but custom events still land in Mongo and you can query them directly.

## Known limitations & what I'd do differently at scale

Being upfront about this since it's the kind of thing that comes up in a project defense:

- **Event ingestion does a few sequential upserts per event** (touch user → upsert session → insert event) rather
  than batching everything into one write. Fine for a demo's worth of traffic; for real volume I'd push events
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

Runs against an in-memory MongoDB instance (`mongodb-memory-server`), so it doesn't touch your real database.
Heads up: the first run downloads a small `mongod` binary, so it needs internet access once.
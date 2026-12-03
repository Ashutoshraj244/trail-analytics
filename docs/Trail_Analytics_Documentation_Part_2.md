# Trail Analytics technical supplement

This supplement covers changes made after `c82ce8b`. It is based on the checked-in repository. The original private documentation was unavailable.

## 01 — Test entry point

Run `npm test` in `backend/` to discover the committed JavaScript suites. The suites use isolated MongoDB. In Codex Cloud, a preinstalled compatible `mongod` can be supplied through `MONGOMS_SYSTEM_BINARY` and the matching `MONGOMS_VERSION`. The dashboard uses TanStack Query for HTTP data and Socket.IO for live updates. The live count is queried from MongoDB.

## 02 — HTTP request validation

Events accept parseable date strings or numeric epoch milliseconds up to five minutes ahead of the API clock. Older timestamps remain valid for historical imports. On session starts, device, browser, OS, referrer and standard UTM values are checked before the transaction. Project IDs and event identifiers must fit within 128 characters. Event and heatmap page paths accept up to 2,048 characters. Funnel requests accept 1–20 comma-separated nonempty steps within 8,192 characters, with days from 1–90 and a default of 30. Overview, pages and event distribution default to seven days. Retention and exports require a project ID. List bounds cap page at 10,000 and page size at 100. Malformed request input returns 400 and bodies above the 1 MiB JSON limit return 413. Expected client errors use the common `{ success: false, message, details? }` shape.

## 03 — Atomic ingestion and project indexes

`POST /api/events` accepts an event or up to 200 events. Within one MongoDB transaction, each previously unseen `(projectId, eventId)` inserts its event and updates the project-scoped visitor and session. The response remains HTTP 202 and supplies `accepted` for newly committed events and `duplicates` for already recorded events. A session associated with a different user yields 409 and rolls back the batch. A session counts once toward the user's total even when its first delivered record is a page view. Broadcasts run after commit. They are best effort and can be missed if the process stops after commit.

**Existing installations.** Use an Atlas database or configure a replica set before startup. Stop writers and back up the target database. Set `MONGO_URI` explicitly for the operator command. It verifies transaction topology before index DDL. From `backend/`, run `npm run migrate:project-indexes` once for that database, then start the new API. The script establishes unique compound indexes on events and sessions before dropping legacy single-field unique indexes. It does not rewrite documents and is safe to rerun while writers are stopped. Startup detects legacy constraints and fails with migration instructions. Once projects reuse an identifier, rolling back to globally unique indexes would require resolving those records first. Historical counters inflated by past retries are not recomputed by this migration.

## 04 — Tracker delivery

The browser serializes each event once, then puts it in a 500-event in-memory queue that includes the active request. One request is in flight at a time. Each batch is bounded to 200 events and 48 KiB of UTF-8 JSON. Network errors, timeouts, HTTP 408, 429 and 5xx retain the same records for a later flush, with capped exponential backoff and a visible `Retry-After` honored if it is longer. HTTP 400, 409, 413 and 422 on a multi-event batch split the original records into two independent groups for subsequent flushes. A permanently rejected singleton is discarded. Other permanent HTTP failures discard the submitted batch. Oversized records are dropped at capture. Cross-origin unload uses credentialless keepalive fetch. A same-origin unload can use a beacon first. This queue does not survive tab termination, and beacon acceptance confirms browser queueing only.

## 05 — Session lifecycle

The tracker checks time since activity before ordinary events, starts a new session at the configured threshold, and emits its start before the triggering event. Visibility and page-leave notifications do not initiate a new session. Transactional projections retain minimum start and first-seen times and maximum end and last-seen times. The exit page tracks the latest page-view time independently of the session end. On the next page view, a legacy exit with a missing field clock recovers its URL and timestamp together from history when available. The same transaction consults the earliest and latest events to repair the observed interval. Visitor device fields have independent observation times. Existing field values without clocks use the stored last-seen time as a conservative fallback. The API computes reported inactivity when reading sessions and preserves explicit end status. An explicit session end permanently closes that ID, including when the end arrives late. Session duration is the elapsed first-to-last event span, including gaps between events.

## 06 — Ordered funnel evaluation

MongoDB filters relevant project page views, then orders them by session ID, event time, and event ID. The cursor streams rows to a per-session step pointer. Each event can advance one step, and each session contributes at most once to each step. Equal times use event ID as a tie-breaker. A previous step with zero sessions has zero reported drop-off.

## 07 — Browser observations

A page observation retains its path, entry time and session ID. It emits one leave before the next SPA page view or on pagehide. Restoring from the back-forward cache starts a new page observation. Tracker IDs fall back to in-memory storage if browser storage is inaccessible. New click records use `clientX/Y` and declare `coordinateSpace: "viewport"`. Older records remain visible using the legacy normalization because their original scroll offsets were not stored.

## 08–09 — Viewer authentication and project isolation

The deployment operator configures `DASHBOARD_PROJECT_TOKENS` as a JSON object mapping project IDs to distinct random base64url tokens. Generate 32 bytes of entropy per token. Enter the selected project's token at the unlock screen. The browser keeps it in memory and sends it in the Authorization header. Use HTTPS and WSS on untrusted networks. An empty mapping leaves all private routes locked. Token changes require a backend restart and clear existing Socket.IO connections. This is a shared project credential model suitable for an operator-managed dashboard. It has no individual identities or per-person revocation.

Health and ingestion remain public. Authenticated responses are marked no-store. The viewer check returns 401 for an absent or invalid token and 403 for an explicit project mismatch. Session detail uses the authenticated project for both session and timeline; missing records within that project return 404. Socket.IO authenticates on handshake and joins the server-selected room. Exports use an authenticated download request. Gemini project scope comes from the HTTP operation, even if the model supplies another project. Tracker IDs are now stored under project-specific keys. The first load after upgrade starts new browser identities because the old keys had no known project owner.

## 10 — Insights execution and cost

Configure `GEMINI_API_KEY` only to enable live Insights. An authenticated request reserves a five-minute cooldown in MongoDB before contacting Gemini, including runs that later fail. A unique project index coordinates all backend processes, and a TTL index removes expired reservations. HTTP 429 includes Retry-After for cooldown. Provider failures use 502, temporary unavailability 503, and a provider deadline 504. Saving requires a validated result and at least one successful tool call. Factual accuracy still depends on the model. Each run permits six provider calls, up to twelve tool calls, and a 75-second client-side deadline. Provider cancellation does not guarantee cancellation of remote work or charges. Tool reads receive the shared abort signal and a MongoDB execution-time budget. Page stats limit the provider query to 50 rows, heatmaps stream a projected cursor and return up to 25 buckets, and retention computes the three milestones in MongoDB. Tool responses sent to Gemini include stored page labels, which can contain historical or explicitly allowlisted query values. Enabling the provider authorizes that transfer. Review the stored telemetry before enabling this feature.

## 11 — Collection and exports

SDK paths omit query strings by default. `queryAllowlist` retains specifically chosen names in stable order, and standard UTM fields are captured separately. Referrer URLs omit credentials, queries and fragments. `trackClickText` defaults to false. Custom event data, path segments and historical records retain their supplied values.

Ingestion handles public cross-origin POST with no credentials. Dashboard CORS still depends on `CLIENT_ORIGIN`. Each route family has a separate in-process IP budget, with ingestion receiving four times the dashboard budget. Logs omit full URLs and referers.

Exports use fixed CSV columns, ISO date strings, JSON for nested fields, and neutralized formula-leading strings. JSON preserves raw field values. Downloads contain at most 5,000 rows and 16 MiB of encoded data, ordered newest first. `X-Export-Truncated` and `X-Export-Row-Limit` inform callers. The dashboard displays a truncation message.

## 12 — Live dashboard and failure states

Live counts query MongoDB with `countDocuments` over project, stored active flag and recency. The session model supplies a compound index on those fields. Each polling pass finishes before scheduling the next. A failed query is logged and future polls continue. The server derives Socket.IO room membership from the configured token. The dashboard clears displayed project state on switch and disconnects replaced sockets. Analytics pages show API failures separately from empty data and provide a retry action.

For an existing local database, follow the [backup, restore rehearsal, migration and startup procedure](Trail_Analytics_Integration.md#upgrade-an-existing-local-installation). The [R01–R12 decision and test guide](Trail_Analytics_Review_Corrections.md#alternatives-and-code-to-test-guide) maps the independent findings to the implementation.

## Deployment and API checklist

| Step | What to configure |
| --- | --- |
| Runtime | Use Node.js 22 or newer and run `npm ci` separately in `backend/` and `frontend/`. A local MongoDB replica set or Atlas supplies transactions. |
| Existing database | Follow the operator-run migration in group 03 with writers stopped. Startup also ensures declared model indexes, so the startup database identity needs index creation privileges. |
| Transport | Serve HTTPS/WSS for a deployed dashboard. Set `CLIENT_ORIGIN` to its exact origin and build Next with the intended `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCKET_URL`. |
| Viewer access | Generate a unique 32-byte random credential per project. Set the mapping on the backend only. Unlock in the dashboard after selecting the corresponding project. |
| Optional AI | Configure the backend provider key and approved access to Gemini if desired. Provider availability is separate from the dashboard health endpoint. |
| First check | Check health, send a synthetic page view to a test project, unlock and confirm the overview. Review the active-connection and export paths before granting external access. |

| HTTP operation | Authority | Notable response |
| --- | --- | --- |
| `GET /api/health` | Public | 200 when the process serves requests after successful startup |
| `POST /api/events` | Public | 202 with committed and duplicate counts; 400 for invalid input; 409 for inconsistent session ownership |
| `GET /api/dashboard/access?projectId=…` | Project token | 200 verifies the supplied token for the selected project |
| `GET /api/sessions/:id` | Project token | 200 with scoped session and timeline; 404 within that project |
| `GET /api/export` | Project token | 200 attachment with truncation metadata |
| `POST /api/insights/analyze` | Project token | 200 with saved finding, 429 with cooldown or distinct provider error |

```mermaid
sequenceDiagram
    participant S as Browser tracker
    participant A as Express API
    participant M as MongoDB replica set
    participant D as Dashboard
    S->>A: POST event batch with stable IDs
    A->>A: Validate payload and apply ingestion quota
    A->>M: Transaction checks identity and updates events, sessions and users
    M-->>A: Commit or roll back
    A-->>D: Best-effort event notifications in authenticated project room
    A-->>S: Accepted and duplicate counts after commit
    D->>A: Bearer-authenticated read scoped to project
    A->>M: Query project records
    M-->>D: Data returned through API
```

See the [independent review corrections](Trail_Analytics_Review_Corrections.md) for the regression fixtures and repeatable browser check.

## Known boundaries

Tracker delivery and live notifications are best effort when browsers or processes close. Ingestion quotas are in-process and public tracker writes can be imitated. Use a production ingress policy appropriate for your deployment before trusting analytical signals on public sites. Historic duplicates and old coordinate data are preserved, so prior distortions can remain in historical reports. Migration verification used disposable fixtures. Gemini behavior was checked with a mock provider, and full throughput and database failover benchmarks were outside this cycle.

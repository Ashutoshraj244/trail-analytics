# Trail Analytics integration report

The comparison base is `c82ce8bc55d7bf8cb5b5174dd4e9764ab665aa4e`. The change combines the twelve engineering groups and the independent review corrections. Existing dashboards now require their project credential. Ingestion requires a transaction-capable database. Upgrading the SDK creates a new browser identity per project because the previous storage keys had no project owner.

## Upgrade an existing local installation

These commands use Bash on Linux, macOS, or WSL. Run each block in the indicated terminal. The example database is `trail-analytics`. Substitute the database and project IDs **already used by your installation**. Have Node.js 22 or newer, npm, Git, `mongosh`, and MongoDB Database Tools (`mongodump` and `mongorestore`) available. The standalone path also requires a compatible local `mongod`. Use the same supported MongoDB major for the source and restore rehearsal.

### 1. Record the source and pause writes

From your existing clone, record the current commit, local edits, existing API port, tracker project ID, and database name. Preserve the values in `backend/.env` and `frontend/.env.local` privately. Stop your current API, dashboard, seed processes and other writers, leaving MongoDB running. For a development server launched in a terminal, use Ctrl+C in its terminal.

```bash
git rev-parse HEAD
git status --short
node --version
npm --version
mongodump --version
mongorestore --version
mongosh --version
```

### 2. Back up the existing application database

In terminal A, set the source URI to the current application database. For an authenticated database, enter the actual URI privately using `read -rs -p 'Source MongoDB URI: ' trail_source; echo`. On a shared computer use your normal protected MongoDB Tools configuration or password prompt to keep credentials out of process arguments. Keep the archive outside the repository, with restricted permissions.

```bash
trail_db='trail-analytics'
trail_source='mongodb://127.0.0.1:27017/trail-analytics'
umask 077
mkdir -p "$HOME/trail-backups"
trail_backup=$(mktemp -d "$HOME/trail-backups/upgrade.XXXXXX")
trail_archive="$trail_backup/database.archive.gz"
mongosh "$trail_source" --quiet --eval 'printjson({database: db.getName(), replicaSet: db.hello().setName, topology: db.hello().msg})'
```

Check the printed database name against `trail_db` before continuing. Save the list of source collection counts and the archive. Continue only after the dump succeeds and the archive passes the checks. An existing TTL collection can change count as records expire even when application writers are stopped.

```bash
trail_counts='for (const n of db.getCollectionNames().sort()) print(n, db.getCollection(n).countDocuments({}))'
mongosh "$trail_source" --quiet --eval "$trail_counts" > "$trail_backup/source-counts.txt"
mongodump --uri="$trail_source" --archive="$trail_archive" --gzip &&
  test -s "$trail_archive" && gzip -t "$trail_archive"
printf 'Backup directory: %s\n' "$trail_backup"
```

### 3. Restore into an isolated replica set and choose the upgrade target

For an existing standalone installation, the restored copy becomes the new local database. This keeps your old database and its indexes available. For an existing replica set or Atlas deployment, use the restore as a rehearsal. You can then migrate the existing database itself during the same maintenance window.

In **terminal B**, start a fresh local replica set on an unused port. This example uses 27018 and a new empty directory. Keep the server running. A single local member provides transactions for development. High availability requires a separate deployment design.

```bash
mkdir -p "$HOME/trail-mongo"
trail_data=$(mktemp -d "$HOME/trail-mongo/replica.XXXXXX")
printf 'Keep this database directory for subsequent restarts: %s\n' "$trail_data"
mongod --dbpath "$trail_data" --bind_ip localhost --port 27018 --replSet trail-local
```

In **terminal A**, initialize this new set once. Confirm the member becomes writable before restoring.

```bash
mongosh 'mongodb://localhost:27018/admin?directConnection=true' --quiet \
  --eval 'rs.initiate({_id:"trail-local",members:[{_id:0,host:"localhost:27018"}]})'
mongosh 'mongodb://localhost:27018/admin?directConnection=true' --quiet \
  --eval 'if (!db.hello().isWritablePrimary) { print("Waiting for primary"); quit(1) }'
```

Rerun the second command until it succeeds. Restore only the application database into this **fresh** set. With MongoDB authentication enabled on the original server, the application database dump does not provision target server users. Use credentials appropriate for the chosen target.

```bash
trail_cluster='mongodb://localhost:27018/?replicaSet=trail-local'
trail_restored="mongodb://localhost:27018/$trail_db?replicaSet=trail-local"
mongorestore --uri="$trail_cluster" --archive="$trail_archive" --gzip \
  --nsInclude="$trail_db.*" --stopOnError
mongosh "$trail_restored" --quiet --eval "$trail_counts" > "$trail_backup/restored-counts.txt"
diff -u "$trail_backup/source-counts.txt" "$trail_backup/restored-counts.txt"
```

Resolve any unexpected restore errors or count differences first. For the standalone upgrade, use `trail_target="$trail_restored"`. For an existing named replica set or compatible Atlas deployment you intend to update in place, use `trail_target="$trail_source"` after the rehearsal. Keep the exact target URI for step 5.

### 4. Obtain the reviewed code and install both lockfiles

Before merge, fetch the PR branch and create a sibling worktree. This also works if the original clone has uncommitted edits. The following commands assume the destination does not exist. After the PR is merged, you can instead update a clean local `main` with `git switch main && git pull --ff-only origin main`.

```bash
trail_old=$(git rev-parse --show-toplevel)
git fetch origin refs/heads/codex/trail-engineering-improvements
git worktree add --detach "${trail_old}-review" FETCH_HEAD
cd "${trail_old}-review"
test ! -f "$trail_old/backend/.env" || cp "$trail_old/backend/.env" backend/.env
test ! -f "$trail_old/frontend/.env.local" || cp "$trail_old/frontend/.env.local" frontend/.env.local
test -f backend/.env || cp backend/.env.example backend/.env
test -f frontend/.env.local || cp frontend/.env.local.example frontend/.env.local
(cd backend && npm ci)
(cd frontend && npm ci)
```

### 5. Set credentials and runtime configuration

Edit `backend/.env` privately. Set `MONGO_URI` to the **actual value** chosen in step 3. Generate a different viewer token for each existing project with the following command in a private terminal and save it in your password manager.

```bash
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

The example below uses the restored local replica set. Replace the token placeholder before startup. Keep any existing intentional rate-limit and session settings.

```dotenv
PORT=4000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27018/trail-analytics?replicaSet=trail-local
CLIENT_ORIGIN=http://localhost:3000
DASHBOARD_PROJECT_TOKENS='{"demo-project":"<paste-generated-token>"}'
GEMINI_API_KEY=
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=300
SESSION_IDLE_TIMEOUT_MIN=30
LIVE_VISITOR_WINDOW_SEC=60
```

For an existing provider-enabled installation, retain the backend's Gemini key only if you intend paid analysis and sharing project tool results with Gemini. Review the data boundary in [the corrections report](Trail_Analytics_Review_Corrections.md#provider-migration-and-runtime).

Set `frontend/.env.local` as follows for the local API. Next embeds these public addresses during the build. The viewer token and Gemini key belong in backend configuration only. If shell or service variables already set the same keys, align them with the intended files because they take precedence over dotenv values.

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
```

### 6. Migrate and verify indexes with writers paused

Confirm that terminal A still has `trail_target` set to the selected URI and that the migration identity can create and drop indexes. Passing it to this one command explicitly selects the database. The API startup identity also needs index creation privileges. Use the backup and stopped-writer window for every existing database being migrated.

```bash
mongosh "${trail_target:?Set trail_target in step 3}" --quiet --eval 'printjson({database:db.getName(),set:db.hello().setName,topology:db.hello().msg})'
(cd backend && MONGO_URI="$trail_target" npm run migrate:project-indexes)
mongosh "$trail_target" --quiet --eval '
  for (const [name,id] of [["events","eventId"],["sessions","sessionId"]]) {
    const indexes = db.getCollection(name).getIndexes();
    printjson({collection:name,indexes:indexes.map(i=>({key:i.key,unique:i.unique===true}))});
    const scoped = indexes.some(i=>i.unique && Object.keys(i.key).join(",")==="projectId,"+id && i.key.projectId===1 && i.key[id]===1);
    const globalId = indexes.some(i=>i.unique && Object.keys(i.key).length===1 && i.key[id]===1);
    if (!scoped || globalId) quit(1);
  }'
```

The expected migration message is `Project-scoped session and event indexes are ready.` If an index build fails, keep writers paused and inspect the reported MongoDB error code and existing indexes. The script builds both replacement constraints before removing either legacy constraint. Repeating it after the underlying error is resolved is supported.

### 7. Start the applications and verify the existing project

Use two terminals rooted at the updated checkout. Keep terminal B running if it hosts the chosen database.

```bash
# API terminal
cd backend
npm start
```

```bash
# Dashboard terminal
cd frontend
npm run build
npm start
```

In terminal A, check health and access controls. An unauthenticated private read should return 401.

```bash
curl -fsS http://localhost:4000/api/health
curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:4000/api/sessions?projectId=demo-project'
```

Open `http://localhost:3000`, select your existing project ID and unlock it with its viewer token. Confirm a known session and its timeline, the existing visitor and page counts for a known date range, an authenticated export, and the live connection. On the tracked site replace the served `tracker.js` with the updated `tracker-sdk/tracker.js` and keep its project ID and ingestion URL. Check a fresh page view on the Live page. Resume normal writers after these checks. A new browser visitor ID after the first SDK upgrade is expected. Keep the recorded database directory, backup and old checkout until you accept the upgrade.

**Rollback.** For the side-by-side upgrade, stop the new API and restore the old API and tracker configuration against the untouched source. Writes received only by the new target require separate reconciliation. For an in-place migration, restore the verified pre-upgrade archive to a separate compatible database and point the previous application at that database. The previous global indexes cannot represent identifiers reused across projects. Retain the upgraded database for reconciliation before retiring either copy.

## Integration evidence

| Area | Pre-PR check and result |
| --- | --- |
| Checkout and features | Compared the full candidate with the original commit, including new files. All original dashboard routes, tracker collectors, exports and backend route families remain available. Viewer authentication, transaction topology, collection privacy defaults and browser identity rollover are intentional compatibility changes. |
| Persistence and isolation | 64 Jest tests passed across five suites, including duplicate replay, concurrent and aborted transactions, migration conflicts, scoped HTTP and socket access, chronological funnels and Gemini cancellation. The provider was mocked. |
| Compiled dashboard | Next production build and Chromium smoke passed. Covered unlock and denial, overview retry, encoded session detail, authenticated export, users, pages, heatmaps, repeated-step funnels, live project switching, Insights errors, mixed rejection recovery and cross-origin unload persistence. |
| Tooling | Both lint scripts passed, SDK syntax passed and Git whitespace checks passed. The backend build script reports that no compilation step is required. Both complete lockfiles and the production-only backend installation were exercised in the [corrections verification](Trail_Analytics_Review_Corrections.md#verification-results). |
| Publication hygiene | Reviewed tracked changes and additions, filenames, file types, dependency lockfile URLs, credential patterns and assignments. Examples contain placeholders and tests use synthetic credentials. Local secrets, backups, MongoDB binaries, package installations, Next output and scratch browser artifacts are excluded. Lockfiles and the repeatable browser test are intentional deliverables. |
| Limits | Cloud verification used Chromium, Node 24 and disposable MongoDB 7.0.24. Live Gemini billing, multi-node failover, large-scale throughput and the owner's actual backup/restore remain unverified. The local backup procedure is an operator runbook. |

## Complete changed-file inventory

Paths are relative to the repository root. “Add” and “Edit” describe the difference from the original commit.

91 files: 69 edited and 22 added. No original file was deleted.

| Change | Path | Purpose |
| --- | --- | --- |
| Edit | `README.md` | Setup, replica-set prerequisite, credential configuration and upgrade guide. |
| Edit | `backend/.env.example` | Local replica-set URI and backend-only viewer and provider configuration. |
| Add | `backend/eslint.config.mjs` | Recommended JS lint rules for source, scripts and Jest. |
| Edit | `backend/jest.config.js` | Discover the JavaScript regression suites. |
| Edit | `backend/package-lock.json` | Pin backend runtime, test, lint and browser dependency resolutions. |
| Edit | `backend/package.json` | Runtime dependencies, lint scope, test tools and migration commands. |
| Add | `backend/scripts/browserSmoke.cjs` | Repeatable Chromium checks against real local API, socket and replica-set fixtures. |
| Add | `backend/scripts/migrateProjectIndexes.js` | Explicit offline operator entry point for project-scoped indexes. |
| Edit | `backend/scripts/seed.js` | Remove unused declaration found by expanded lint. |
| Edit | `backend/scripts/testModels.js` | Simplify dotenv initialization flagged by lint. |
| Edit | `backend/scripts/testTools.js` | Exercise tools with explicit project scope and propagate failures to the shell. |
| Edit | `backend/scripts/toyAgent.js` | Remove unused catch binding found by lint. |
| Edit | `backend/src/app.js` | Separate public and private middleware, CORS, quotas, parsers and safe request logging. |
| Edit | `backend/src/config/db.js` | Check topology and index readiness before serving requests. |
| Edit | `backend/src/config/env.js` | Load the project credential map from backend configuration. |
| Add | `backend/src/config/eventTime.js` | Share the five-minute future-clock allowance. |
| Add | `backend/src/config/projectIndexes.js` | Preflight topology, detect legacy keys and build replacements before dropping globals. |
| Edit | `backend/src/controllers/analytics.controller.js` | Use validated range and funnel arguments. |
| Edit | `backend/src/controllers/export.controller.js` | Return stable attachment metadata and truncation headers. |
| Edit | `backend/src/controllers/insight.controller.js` | Use authenticated project and common async error handling. |
| Edit | `backend/src/controllers/session.controller.js` | Scope detail lookup to the authenticated project. |
| Edit | `backend/src/index.js` | Start the configured services and stop live polling on shutdown. |
| Add | `backend/src/middleware/dashboardAccess.js` | Validate project tokens and enforce scoped viewer access. |
| Edit | `backend/src/middleware/errorHandler.js` | Classify parser failures, expose retry timing and redact internal errors. |
| Edit | `backend/src/middleware/rateLimiter.js` | Separate ingestion and dashboard request budgets. |
| Edit | `backend/src/middleware/validateRequest.js` | Report structured Zod validation issues. |
| Edit | `backend/src/models/Event.model.js` | Scope event uniqueness and add chronological project/session index. |
| Add | `backend/src/models/InsightRun.model.js` | Store per-project cooldown reservations with unique and TTL indexes. |
| Edit | `backend/src/models/Session.model.js` | Scope session identity, track projection clocks and index live/retention queries. |
| Edit | `backend/src/models/User.model.js` | Persist private per-field observation times for sparse device metadata. |
| Edit | `backend/src/repositories/event.repository.js` | Idempotent insert, scoped timelines, ordered funnels and bounded analytics reads. |
| Edit | `backend/src/repositories/insight.repository.js` | Atomically reserve analysis windows and persist project findings. |
| Edit | `backend/src/repositories/session.repository.js` | Apply event-time projections, recover legacy state and query scoped session activity. |
| Edit | `backend/src/repositories/user.repository.js` | Update visitor state transactionally with independent observation clocks. |
| Edit | `backend/src/routes/analytics.routes.js` | Validate range, retention and ordered funnel queries. |
| Edit | `backend/src/routes/event.routes.js` | Use the public ingestion quota and parser mounted by the app. |
| Edit | `backend/src/routes/export.routes.js` | Validate project, export type and format. |
| Edit | `backend/src/routes/index.js` | Mount public health and protected dashboard route families. |
| Edit | `backend/src/routes/insight.routes.js` | Validate analysis bodies and enforce project scope for insight history. |
| Edit | `backend/src/routes/user.routes.js` | Validate scoped detail and list queries. |
| Edit | `backend/src/services/agentTools.js` | Declare bounded Gemini tools with validated arguments and server-supplied project scope. |
| Edit | `backend/src/services/analytics.service.js` | Compute ordered funnel metrics, page aggregates and exact elapsed-day retention. |
| Edit | `backend/src/services/event.service.js` | Commit event, session and visitor updates together and publish after commit. |
| Edit | `backend/src/services/export.service.js` | Bound export size, encode stable columns and neutralize spreadsheet formulas. |
| Edit | `backend/src/services/heatmap.service.js` | Stream projected clicks and normalize current and legacy coordinates. |
| Edit | `backend/src/services/insight.service.js` | Reserve cooldown before paid work and save validated successes. |
| Edit | `backend/src/services/llmClient.js` | Validate model output and enforce provider, tool and deadline budgets. |
| Edit | `backend/src/services/session.service.js` | Retrieve scoped sessions and their timelines. |
| Edit | `backend/src/services/user.service.js` | Retrieve only the selected visitor’s sessions within a project. |
| Edit | `backend/src/sockets/liveVisitors.js` | Authenticate sockets, join server-selected rooms and serialize active-count polls. |
| Add | `backend/src/utils/escapeRegExp.js` | Treat user-entered search text as literal input. |
| Edit | `backend/src/validators/common.validator.js` | Bound and normalize dashboard query parameters. |
| Edit | `backend/src/validators/event.validator.js` | Validate event envelopes, reserved metadata, timestamps and batch size. |
| Edit | `backend/tests/event.test.js` | Integration tests for ingestion, recovery, isolation, migration, analytics and exports. |
| Add | `backend/tests/liveVisitors.test.js` | Real socket authorization and deterministic polling recovery tests. |
| Edit | `backend/tests/llmClient.test.js` | Mock provider failures, authorization, cooldown races and deadline handling. |
| Add | `backend/tests/tracker.test.js` | Exercise SDK transport, retry, storage, clocks, navigation and privacy. |
| Add | `backend/tests/validation.test.js` | Check invalid input, parser statuses, public CORS and independent quotas. |
| Add | `docs/CODEX_WORKFLOW.md` | Preserve the requested engineering workflow and validation requirements. |
| Add | `docs/Trail_Analytics_Documentation_Part_2.md` | Technical supplement covering the current runtime and operational contracts. |
| Add | `docs/Trail_Analytics_Engineering_Improvements.md` | Design alternatives, historical behavior, decisions and teaching examples. |
| Add | `docs/Trail_Analytics_Improvement_Progress.md` | Implementation checkpoints, regressions, verification and review status. |
| Add | `docs/Trail_Analytics_Integration.md` | Local upgrade instructions, integration evidence and this inventory. |
| Add | `docs/Trail_Analytics_Review_Corrections.md` | Review findings R01–R12, corrections, alternatives, tests and limitations. |
| Edit | `frontend/app/funnels/page.js` | Bound the builder, support repeated steps and expose query recovery. |
| Edit | `frontend/app/heatmaps/page.js` | Keep selection valid and handle page-list and heatmap request errors. |
| Edit | `frontend/app/insights/page.js` | Distinguish cooldown, provider and history errors and offer retry. |
| Edit | `frontend/app/layout.js` | Use packaged fonts for reproducible production builds. |
| Edit | `frontend/app/live/page.js` | Distinguish socket denial from connection progress. |
| Edit | `frontend/app/page.js` | Expose retry on overview failure. |
| Edit | `frontend/app/pages-analytics/page.js` | Authenticated raw export and recoverable query errors. |
| Edit | `frontend/app/sessions/[id]/page.js` | Decode one route segment, scope reads and distinguish missing records from outages. |
| Edit | `frontend/app/sessions/page.js` | Safely encode session links, authenticate exports and handle query errors. |
| Edit | `frontend/app/users/page.js` | Handle visitor/retention errors and authenticated session download. |
| Add | `frontend/components/dashboard/ExportButton.js` | Download with authorization and surface truncation or failure. |
| Edit | `frontend/components/layout/AppShell.js` | Gate dashboard content by selected project. |
| Add | `frontend/components/layout/DashboardGate.js` | Verify, hold and clear the selected viewer credential and query state. |
| Edit | `frontend/components/providers/ProjectProvider.js` | Handle unavailable browser storage and validate saved date ranges. |
| Edit | `frontend/components/ui/EmptyState.js` | Support an action such as retry. |
| Add | `frontend/components/ui/QueryError.js` | Provide a reusable query failure and retry control. |
| Add | `frontend/eslint.config.mjs` | Enable Next recommended, Core Web Vitals and React Hooks rules. |
| Edit | `frontend/hooks/useLiveVisitors.js` | Scope feed and count state to the active project and clean up sockets. |
| Edit | `frontend/hooks/useSessions.js` | Include project identity in detail queries and cache keys. |
| Edit | `frontend/package-lock.json` | Pin the frontend runtime, font and tooling dependency resolutions. |
| Edit | `frontend/package.json` | Declare local fonts, lint tooling and compatible patched dependency constraints. |
| Edit | `frontend/services/api.js` | Authorize dashboard requests and downloads and encode resource identifiers. |
| Add | `frontend/services/dashboardAccess.js` | Keep project viewer tokens in tab memory. |
| Edit | `frontend/services/socket.js` | Authenticate new live connections with the selected credential. |
| Edit | `frontend/tailwind.config.js` | Use the packaged font family names. |
| Edit | `tracker-sdk/README.md` | Document capture defaults, privacy configuration, unload and lifecycle behavior. |
| Edit | `tracker-sdk/tracker.js` | Bound delivery, preserve retry IDs and collect project-scoped, privacy-aware browser events. |

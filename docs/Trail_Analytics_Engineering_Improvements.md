# Trail Analytics engineering improvements

The original implementation references commit `c82ce8b`. Each entry records the source evidence, decision and verification for an implementation group. See [progress](Trail_Analytics_Improvement_Progress.md) for current status and [technical supplement](Trail_Analytics_Documentation_Part_2.md) for the operational contract.

The initial twelve checkpoints below retain their original evidence. The follow-up review found cross-origin unload loss, arrival-dependent visitor attributes, legacy projection errors and dashboard routing failures. The current decisions and regression evidence are in [Independent review corrections](Trail_Analytics_Review_Corrections.md).

## G01 — Test discovery and baseline

**A. Background.** Jest first builds a set of files matching its configured globs. Test execution and test discovery are separate steps. An integration suite can test HTTP middleware and persistence by constructing the Express app in-process and connecting to a temporary database.

**B. Original implementation.** In `backend/jest.config.js`, `testMatch: ['**/tests/**/*.test.ts']` targeted TypeScript. The committed suites were `tests/event.test.js` and `tests/llmClient.test.js`. The README described both applications as TypeScript and described live counts as an in-memory map.

**C. Root cause.** The configuration and documentation no longer matched the checked-in files. The original default invocation reported zero matches. An earlier invocation with an explicit JavaScript glob discovered both suites.

**D. Consequences.** A developer following the README could not run the regression baseline. Suppressing Jest's zero-test exit would hide the missing coverage. The live-count discrepancy also obscured the database's role in serving connected dashboards.

**E. Alternatives.** A CLI override was useful during diagnosis but imposed a special command on every contributor. Moving all tests to TypeScript would add scope without correcting any application behavior. Matching both extensions could help a mixed-language repository, but inspection found JavaScript tests only.

**F. Selected solution.** Match the committed JavaScript convention and correct verified README statements. Keep a nonzero outcome for missing tests.

**G. Implementation.** `testMatch: ['**/tests/**/*.test.js']` replaces the old glob. `npm test` now discovers both suites, then Jest runs the request tests with temporary MongoDB and the rate-limit test with a mocked provider. The MongoDB override in Cloud supplies a verified local executable.

**H. Decision G01-D01.** Align the test runner and docs with checked-in source. Accepted. No application build system or language conversion was required.

**I. Verification.** The default script discovered seven tests and all passed with the staged MongoDB executable. The backend lint command lacked ESLint, frontend lint prompted for configuration, and the production build failed at Google Fonts. The [progress tracker](Trail_Analytics_Improvement_Progress.md) records the commands and follow-up. This baseline does not cover concurrent ingestion or real Gemini behavior.

**J. Transferable knowledge.** Why is a successful command insufficient evidence of a working suite? A runner may execute zero tests, select the wrong project, or skip fixtures. Verify discovered suites and assertions, preserve exit codes, and use a known fixture or regression case that would fail under the original implementation.

## G02 — Validate at the HTTP boundary

**A. Background.** Express parses bytes before routing. Zod validates a decoded JavaScript value before business logic runs. A Date object can exist with an invalid numeric value, so checking the source's JavaScript type does not validate an instant.

**B. Original implementation.** The event schema was `timestamp: z.union([z.string(), z.number()])`. The service passed `new Date(evt.timestamp)` into database operations. The funnel controller split `stepsRaw` and used `Number(days) || 30`. The error handler had a typed `ApiError` branch followed by an unconditional 500.

**C. Root cause.** Validation was incomplete and inconsistent. An invalid string reached persistence as an invalid date. An excessive day count and a comma-only steps string reached aggregation. Express's parser supplied known error types, but the formatter dropped those classifications.

**D. Consequences.** Clients could receive retryable-looking server errors for permanently invalid data. Unbounded steps or deep pages could make expensive database requests. Logging the entire parser exception can include the offending body.

**E. Alternatives.** Controller-by-controller validation would repeat project and range rules. Restricting time to ISO strings would simplify parsing but break the existing numeric form. Forwarding arbitrary exception status codes would couple the public contract to unrelated internals.

**F. Selected solution.** Reuse Zod and recognize known parser errors explicitly. Preserve valid numeric and string timestamps, and keep response bodies free of raw parser data. Date parsing follows JavaScript Date semantics for compatibility.

**G. Implementation.** The router validates request data once and replaces it with typed values before the controller. Funnel input transforms a bounded CSV-like string into a trimmed array, then bounds both step count and path length. The formatter checks whether headers were sent, preserves public parser statuses, and logs limited metadata for unknown failures.

**H. Decision G02-D01.** Centralize validation where data enters the application. Accepted. Existing dashboard controls fit the bounds. Very large direct-client inputs now get documented 400 responses.

**I. Verification.** Supertest exercised invalid strings and numeric dates, missing project IDs, blank steps, out-of-range days and pagination, malformed JSON and the 1 MiB cap. All ten new cases and seven existing cases passed. Tests call the actual Express middleware stack.

**J. Transferable knowledge.** Why distinguish 400, 413, and 500? They represent invalid request semantics or syntax, a payload that exceeds policy, and an unexpected server failure. Correct classifications let clients correct input, resize requests, or retry appropriately.

## G03 — Transactional ingestion and identity

**A. Background.** A uniquely indexed event ID is an idempotency key. Retrying the same logical event should have the same persistent effect as delivering it once. A MongoDB transaction groups writes across collections under one commit decision. Replica sets and compatible sharded deployments supply the required transaction support.

**B. Original implementation.** The ingestion loop performed `touchUser`, `incrementSessionCount`, `upsertOnEvent` and `broadcastNewEvent`, then called `eventRepository.insertMany(docs)`. That repository used unordered insertion and suppressed errors containing `writeErrors`. `accepted: docs.length` described input size. Both session and event models used global single-ID uniqueness despite project-scoped session upserts.

**C. Root cause.** Unique event insertion occurred outside and after the projections. If one delivery committed but its response was lost, the next delivery repeated counters and broadcasts even though the event collection rejected the duplicate. A write failure midway left projections inconsistent. A globally unique session identifier also prevented two projects on one site from reusing an SDK identifier.

**D. Consequences.** Session counts and raw events could disagree. Live clients could see uncommitted activity. Numeric KPIs and funnel or AI interpretations could be skewed. Concurrent first deliveries could compete for the same visitor or session document.

**E. Evaluated alternatives.** Reordering insertion before projections closes the ordinary duplicate path but opens a crash window between the insert and the projections. A durable outbox and idempotent projection worker could recover asynchronously, at the cost of worker orchestration and eventual consistency. Deriving every session read directly from raw events could remove duplicated state but would substantially change query costs and application structure. A multi-document transaction fits the existing synchronous API and project scale. An external queue was outside this improvement cycle.

**F. Selected solution.** Keep each input batch atomic and use project-scoped unique keys. The user approved the replica-set prerequisite and an operator-run migration. An unsuccessful batch leaves neither event records nor projections. A successful commit can lose a live notification on process exit because Socket.IO delivery is outside MongoDB. Replayed events do not emit again. Large batches hold locks longer and can contend on popular sessions. No throughput improvement is claimed.

**G. Implementation.** For each valid event, `insertIfNew` runs an indexed upsert with set-on-insert fields. A zero upsert count skips its projections. New events update their session and visitor within the same driver session. Projections derive new session count from session creation, including sessions first observed through a page view. Driver transaction retries handle transient conflicts and uncertain commit results. A bounded outer retry on duplicate-key conflicts gets a fresh transaction snapshot. A committed array returned by the callback supplies both response counts and Socket.IO messages. The index migration creates all replacements before removing legacy constraints and does not modify data. Startup checks the server topology and refuses the incompatible legacy index state.

**H. Decisions.** G03-D01 accepted atomic batch transactions over standalone compatibility after approval. G03-D02 accepted compound unique indexes and an explicit migration that preserves data. G03-D03 accepted best-effort post-commit notifications and kept durable broadcast delivery outside scope. G03-D04 treats the existing event under the same scoped ID as the authoritative first delivery, even if a later payload differs.

**I. Verification.** Three simultaneous identical batches added one set of events, counters and messages. Concurrent distinct deliveries preserved all records. An injected second-projection failure returned 500, left zero events, visitors and sessions, and emitted zero messages. Retrying the same batch after removing the test fault succeeded. The legacy-index fixture preserved records, allowed the same ID across projects, and rejected duplicates within a project after two migration runs. The suite passed 21/21. Process termination between commit and notification, MongoDB primary failover and repair of historical projections were not tested.

**J. Transferable knowledge.** Why does an idempotency key alone fail? It protects the record on which uniqueness is enforced. Every associated side effect must participate in the same commit or be independently recoverable and idempotent. How would you guarantee eventual publishing? Write an outbox record in the same transaction, have a worker retry publishing, and have subscribers deduplicate messages by identifier.

## G01-D02 — Reproducible frontend build and lint

**A–D.** `next/font/google` fetched Inter, Space Grotesk and JetBrains Mono at build time. The Cloud proxy denied Google Fonts. This was an environment-dependent baseline build failure. Both lint scripts separately failed because the backend lacked ESLint and the frontend lacked a configuration. After configuration, the backend's unused catch parameter reproduced on the original source.

**E–H.** Adding network grants could help one Cloud configuration, but leaves a remote build dependency. Replacing the fonts would change the design. The chosen Fontsource packages provide the same families and weights through the lockfile, with CSS served by Next. Explicit ESLint flat configs use recommended JavaScript rules on the backend and Next and Hooks rules on the frontend. Removed one unused catch parameter using the language's optional catch binding. No build or test gate was turned off.

**I.** Both explicit lint commands passed. A production build finished and served every application route with HTTP 200. CSS referenced all three font families and the production server returned a nonempty WOFF2 asset. The current check validates assets and routing. It does not establish pixel-identical typography between upstream font releases.

**J.** A reproducible build declares its asset inputs and versions. Browser font loading can remain networked to the application origin while the build itself uses assets already installed by the package manager.

## G04 — Bounded delivery and retries

**A. Background.** Fetch rejects on transport errors but resolves normally for HTTP error responses. A beacon's Boolean return reports whether its payload was queued. Browser keepalive requests have a small body budget. Count bounds alone cannot constrain UTF-8 payload bytes.

**B. Original implementation.** `flush` took `queue.splice(0, queue.length)`, treated every fulfilled fetch as delivered, called `sendBeacon` without using its return, and unconditionally prepended rejected fetches. There was no in-flight request gate.

**C–D. Root cause and consequences.** Moving records out of the queue before choosing a transport made failure handling responsible for retaining them. HTTP 429 therefore dropped events, and repeated network failures accumulated larger batches. A later request could exceed both frontend transport and API schema limits. Retrying with new IDs would inflate analytics.

**E. Alternatives.** A persistent IndexedDB outbox would survive reload but adds privacy, lifecycle and eviction work. A queue without retries drops short outages. Multiple in-flight requests improve throughput but complicate memory bounds and backoff. A bounded single sender fits this SDK's traffic volume.

**F–G. Solution and flow.** Serialize once at capture time, count UTF-8 bytes and queue at most 500 records including in-flight records. A flush selects up to the configured count and 48 KiB. Successful responses clear retry state. Network failure and retryable statuses prepend the same records and delay the next send. A 15-second abort bounds a normal stalled request. A rejected beacon falls through to keepalive fetch. API idempotency permits retry when the first outcome is uncertain.

**H. Decision G04-D01.** Keep the queue memory-only and bounded. Preserve queued work when the cap is reached by dropping new records. Allow a longer server Retry-After. Avoid guaranteed delivery claims for tab closure.

**I. Verification.** The VM tests received the same serialized batch across failures, waited through a controlled Retry-After, fell back when beacon returned false, and sent no more than 500 queued records with each multibyte payload below the cap. Full Jest run passed 24/24. Real-browser keepalive limits and abrupt termination remain browser-dependent.

**J. Interview question.** Why isn't client retry enough for reliability? When a response is lost, the sender cannot tell if the server committed. A retry is only safe if it preserves the idempotency key and the receiving system deduplicates the full logical effect.

## G05 — Event time and session lifetime

**A.** Event time is when the browser observed an action. Arrival time is when the server received it. A retry, multiple tabs, or network delay can reverse the order. Idle expiration is a policy derived from an elapsed interval.

**B.** `getOrCreateSessionId()` ran at SDK initialization. Later `track()` called `touchSession()`. The session upsert assigned `endTime` to the last processed request and saved duration separately. The repository defined `closeIdleSessions` without a caller.

**C–D.** On a long-lived tab, updating the activity time hid the expired session. Late page views could move timestamps backward and overwrite the exit. An otherwise idle API record remained active indefinitely.

**E–F.** A scheduled database sweep would require job coordination and a choice about reactivation. Deriving status on read avoids these writes. Within the transaction, conditional metadata updates can safely use the document snapshot because a competing write conflicts and retries. An update pipeline could reduce round trips, at the cost of moving the event-type policy into MongoDB expressions.

**G.** The tracker checks expiry before activity, supplies a new ID and queues its start before the action. The server separates first, latest, and latest page-view timestamps. Session status uses the stored explicit-close flag and idle cutoff at read time. Existing exit timestamps are recovered from page-view history when available. A session's duration measures event span in seconds, so an event near unload can include an idle gap.

**H. Decisions.** G05-D01 uses transactional event-time comparisons and lazy compatibility for existing projections. G05-D02 derives status at read time. An initial `items.map(withActivityStatus)` passed the array index into its optional time parameter and produced a false active result. The explicit callback corrected the binding.

**I.** Controlled clock rollover, out-of-order batch, and expired-session presentation tests passed in the 27-test suite after that correction. Equal event timestamps are compared at millisecond resolution and may retain arrival-dependent page labels.

**J.** How does a system handle late updates? Compare event time before replacing latest values, update the associated metadata together, and design a tie-breaker where equal timestamps can affect domain decisions. Keep storage-level expiry separate from a user-facing status that can be derived at read time.

## G06 — Ordered funnels

**A–B.** An ordered funnel is subsequence matching over session events. The original `Event.distinct('sessionId', match)` loop intersected sets. Because those sets had no timestamps, visiting checkout before pricing counted the same as the intended order.

**C–D.** Filtering sets proves membership only. One occurrence also satisfied identical consecutive steps. As a result conversion could be overstated in both dashboard and Gemini outputs.

**E–F.** A MongoDB pipeline that groups arrays per session can express sequence matching, but large sessions would allocate arrays. Separate queries with earliest qualifying times per session add round trips and large intermediate state. A server-sorted cursor reads once and keeps one step index plus the result array in application memory.

**G–H.** G06-D01 uses ordered streaming. On session change reset the step pointer. For a matching page advance one position and increment its counter. Greedily consuming the earliest match is correct because it leaves the longest possible suffix for subsequent steps. Sort uses event ID to resolve equal milliseconds. MongoDB may use disk for sorting. No benchmark was run.

**I.** A fixture with four sessions expected counts `[4, 2, 1]` for `/a,/a,/b`, including one fully reversed or incomplete path, and observed those counts. Lint and 28 tests passed.

**J.** When is a greedy algorithm appropriate? Here every later condition depends only on events after the selected match, so choosing the earliest match cannot make later matches less possible. A time-between-steps condition could change that proof and would need separate analysis.

## G07 — Coordinate systems, SPA attribution, and storage

**A–B.** Document coordinates include scrolling offset. Viewport coordinates are relative to the visible browser area. The old collector wrote `x: e.pageX, y: e.pageY` and the service divided by viewport width and height. SPA history callbacks emitted a new view without a departure. IDs were generated in initialization but every event read them back from browser storage.

**C–D.** Mixing coordinate systems collapsed many scrolled clicks onto a grid edge. A changed URL could make a leave use the wrong path, and absent leaves meant absent dwell samples. If storage was blocked, a failed write followed by a read yielded null and invalidated an otherwise sound batch.

**E–F.** A full-document heatmap would need document dimensions and a different presentation. Rewriting historical events would be speculative without scroll offset, so keep their old approximation. For SPA tracking, snapshot path, session and time locally instead of instrumenting every router framework. In-memory ID caching gives stable identity for the current page lifetime without extra persistence.

**G–H.** G07-D01 tags viewport values and preserves the legacy branch. G07-D02 emits leave against the stored snapshot, then updates it on a changed path. Identical paths produce no extra view. G07-D03 makes storage best-effort with local fallback. Restored pages start a new observation from pageshow.

**I.** SDK VM tests sent one departure with four seconds on the original path, even with inaccessible storage, and verified that a scrolled click used viewport coordinates. The API returned distinct bins for legacy and current observations. All 31 tests passed. Full browser lifecycle behavior and late-loading navigation integrations remain browser-specific.

**J.** What is the safe way to change telemetry semantics? Include a version or explicit coordinate-space field, handle both formats in consumers, and preserve historical uncertainty where the attributes needed for conversion were never collected.

## G08–G09 — Viewer authentication and object authorization

**A.** Authentication establishes a principal. Authorization checks the action and its target against that principal. An ID visible in a public SDK config cannot serve as a secret. CORS affects browser access to responses and is independent of server-side authorization. A composite key makes identity unique within a project.

**B.** The original router mounted `/analytics`, `/sessions`, `/export` and `/insights` directly. The socket accepted `subscribe(projectId)` and joined the requested room. `findById(sessionId)` and `timelineForSession(sessionId)` used an unscoped key. The model dispatcher accepted `args.projectId`. Browser keys such as `trail_sid` had no namespace.

**C–D.** The initial implementation treated knowledge of a project identifier as sufficient access. That assumption conflicted with embedding the identifier in a public tracker. Multiple projects could also reuse stored session IDs, creating database conflicts or ambiguous object lookups. Deployments reachable by untrusted clients could expose visitor data and model usage.

**E.** Evaluated a full user and membership system, an external authentication gateway, and backend-configured project bearer tokens. Individual accounts add rotation, recovery, identity storage and session management. A gateway is attractive for team deployments but needs cross-service identity propagation to HTTP, sockets and project queries. Project tokens supply a single simple role with less operational overhead for the portfolio's self-hosted deployment model.

**F–G.** A cryptographically random token maps to one configured project. The server compares fixed-length digests and stores the authority on the request or socket. Controller inputs can narrow scope only to the authenticated project. Session and event timeline reads include the project in the query. Socket clients cannot request arbitrary rooms after connecting. Frontend requests use an Authorization header, and a verified credential lives in application memory. Exports fetch a blob with that same header. Public POST ingestion does not use any viewer credential. Tool dispatch overrides model project input with server scope. The SDK uses namespaced storage keys and starts new identities on upgrade because project attribution for legacy storage is unknown.

**H. Decisions.** G08-D01 selects project tokens and fails closed; HTTP clients and socket handshakes must supply them. G08-D02 puts tokens neither in URLs nor persistent browser storage. G09-D01 carries token-derived project scope into object lookups. G09-D02 preserves historical database records and scopes new SDK storage without assigning old browser IDs to an arbitrary project. G09-D03 fixes user detail coverage and filters its sessions before limiting results. G03's removal of the old read helper was a regression found here and repaired.

**I.** HTTP tests cover anonymous denial, public writes, mismatched projects, user detail and two records with colliding IDs. Socket integration verifies denied anonymous connection, project-derived room membership and isolated message delivery. Both lints and the production build passed. Shared credentials have no per-person audit and remain valid until deployment rotation. The project token does not attest to the origin or integrity of public tracker events.

**J.** Why check object scope in the database query? A route-level permission can still leave ambiguity about the object requested. Querying by tenant and object identity ensures a lookup cannot return an otherwise valid object owned by another tenant. Keep this authority distinct from caller-supplied project labels and model-generated tool args.

## G10 — Typed failures, bounded tools, and cooldown

**A.** Model output is external data. Function declarations guide the provider, while server validation defines what the application accepts. A concurrency limit must claim a shared resource before doing the expensive work.

**B.** The old service read `getLatestInsightForProject(projectId)` before calling the model and created a record later. Rate limiting returned a fabricated insight with `isFallback`. The client refetched persisted history and ignored that transient object. The loop used `functionCalls[0]` even when model history contained multiple calls.

**C–D.** Read-check-write separated coordination from the paid call. Two simultaneous requests could both pass the check. Fallback objects did not represent analytics evidence, and malformed responses could enter the history as findings. Partial tool responses could leave provider history inconsistent.

**E–F.** An in-memory cooldown is easy but resets on process restart and fails across instances. An external distributed limiter would add infrastructure. A MongoDB reservation with a unique project identifier reuses the existing datastore. A timestamp claim retains a cooldown across failure or process exit. The cost is a cooldown even when a run fails. Set the client deadline well below this cooldown.

**G.** The repository updates a reservation only when its expiry is at or before the current time. Upsert creates the first reservation. A concurrent request that has no eligible record attempts insert and loses the unique-key race. It returns remaining seconds. TTL cleanup is asynchronous and independent of the rule. For each model response, the dispatcher validates bounded arguments and uses the authorized project. It answers each tool call, bounds output collections, and supplies a schema on the final provider round. Zod validates the returned strings before persistence. The UI uses public error messages and retries history reads independently.

**H. Decisions.** G10-D01 persists only structured results with observed tool evidence. G10-D02 uses a unique reservation plus TTL and keeps the cooldown on failures. G10-D03 disables provider automatic retries for this flow, caps calls and sets a client deadline. G10-D04 avoids leaking provider error payloads or tool exceptions to the browser.

**I.** Mock tests recorded one provider attempt on an upstream 429, no stored fallback, successful handling of both parallel tool calls, and rejection of missing output fields. Three concurrent HTTP operations yielded one persisted result and two cooldowns. Both lints and 37 tests passed. Live Gemini format compatibility and actual usage charges remain outside the isolated test.

**J.** How does a conditional upsert avoid a race? The database evaluates the predicate and update together. A unique index prevents multiple inserts when the first record is absent or ineligible. Correctness relies on that index being present before processing requests.

## G11 — Data minimization, request budgets, and safe exports

**A.** The telemetry payload determines what a site discloses. A rate limiter counts requests in a window under its configured key, normally the client IP. CSV is a text format, but spreadsheet applications interpret some cell text as formulas.

**B.** The tracker concatenated `pathname + search` and captured click text. Express applied the global limiter before the specialized tracker limiter. CSV derived headers from the first record and called `String(val)` for every value, silently cutting off results at 5,000.

**C–D.** Full URLs fragmented page metrics and could retain sensitive inputs. HTML text may include visitor-specific content. A request must pass both stacked gates, so the smaller quota became the effective tracker ceiling. First-row headers omitted later optional values, String converted nested objects into an opaque label, and ordinary CSV quoting did not prevent a spreadsheet from treating a dangerous-looking cell as a formula.

**E–F.** Entire-query removal is the safe default, with an opt-in allowlist when the operator needs a query dimension. Historical normalization would change stored data and is outside scope. Independent limiters express the documented separate budgets. A fully streaming export loses the ability to send accurate truncation metadata after headers. A bounded in-memory encoded response keeps a simple download contract while a cursor avoids reading the full result set.

**G–H.** G11-D01 limits ambient collection and keeps UTM as explicit campaign data. G11-D02 applies public CORS and its own limiter before ingestion parsing, and retains dashboard origin rules for viewer routes. G11-D03 fixes CSV columns, includes structured JSON, prefixes spreadsheet-sensitive text and preserves raw values in JSON. The encoder maintains count and UTF-8 totals and closes its cursor on exit. Truncation is surfaced in headers and the dashboard.

**I.** Browser-API tests verified default exclusion and explicit query retention. A low-limit isolated Express app proved four ingestion requests reach validation, the fifth is rejected, and dashboard health still gets a separate request. CSV preserved nested metadata and neutralized formula-like text. A 5,001-row fixture verified export truncation and newest-row ordering. Backend lint and 42 tests passed. This project uses process-local quotas and does not establish the authenticity of public event writers.

**J.** Why can data be safe in JSON yet unsafe in CSV? The consumer defines interpretation. Treat downloaded analytics as text, serialize nested values with an explicit contract, and neutralize syntax that the spreadsheet may execute or resolve.

## G12 — Polling, UI states, and dependency verification

**A.** An asynchronous function scheduled by `setInterval` can still be running when the timer fires again. Server-side counting can often use an index without materializing documents. Independent UI states matter because an empty data set is a valid response while an HTTP failure is an operational event.

**B.** The old timer loaded an array with `sessionRepository.activeSince` and emitted `active.length`. It had no rejection handling. The frontend updated its project subscription while its count and event array remained from the previous selection. Some queries used a missing data value to render an empty screen or permanent skeleton.

**C–D.** A slow datastore allowed overlapping polling passes and avoidable data transfer. An uncaught asynchronous error could interrupt the process. Unscoped client state could display events from the previous selection. A failed query rendered as a business outcome and obscured incident diagnosis.

**E–F.** A push-only count would need timers for idle expiry or materialized counter state. For this deployment a serial poll and indexed count preserve the design and bound concurrency. Frontend query components use the existing TanStack Query error/refetch contract. A project-tagged state and keyed project gate prevent reuse of a previous project view.

**G.** The timer schedules only after all pending project queries complete. Per-project errors do not stop other rooms. A stop function clears future polls. The frontend disconnects replaced sockets, filters current-project payloads and ignores stale state. Query pages explicitly handle request failures, and heatmap selection is checked against the current page list.

**H. Decisions.** G12-D01 uses indexed counts and nonoverlapping polls. G12-D02 renders error, empty and loading separately. G12-D03 keeps the current Next, Express and Socket.IO major versions where compatible fixes suffice. Zod moved from v3 to v4 for the patched collection validator and keeps the request surface consistent. The audit tool's forced recommendations would have upgraded Next and downgraded Socket.IO client. Same-major transitive overrides patched WebSocket and PostCSS instead. npm initially kept a stale nested PostCSS resolution despite the override. A temp lockfile regeneration removed only the conflicting resolution and selected the patched shared version. Clean lockfile installation and dependency-tree checks are the authoritative verification.

**I.** A fake-clock test holds one poll open across multiple intervals, rejects it, observes a subsequent count, and verifies the stop function. The first 43-test run passed after Zod adaptation. Final clean-install, audit and browser results are recorded below when complete.

**J.** How would you decide between polling and push for state that expires with time? Push handles writes well, but elapsed-time transitions need a scheduled computation or expiration mechanism. At low load serial polling is simple. Larger deployments can precompute windows or use change-driven updates with an expiry scheduler. How should you interpret a clean npm audit? It reflects advisories known to the registry for those lockfiles at the time. It does not cover application logic, package provenance, browser environment, or all possible vulnerabilities.

## Worked engineering examples

### An event reaches the server twice

Consider a batch with page view `E` for session `S`, initially absent.

| Point of failure or concurrency | Old outcome | Transactional outcome |
| --- | --- | --- |
| Database rejects a projection after an earlier event in the batch | Earlier writes remain and may have already been emitted | The batch aborts. An identical valid retry can still commit all its new events |
| The API commits, but the response is lost | A retry increments the session projection again before discovering duplicate `E` | The retry sees the existing scoped key, returns a duplicate count and skips the projection |
| Two transactions simultaneously observe no `E` | Event uniqueness still allows both requests to change projections | One transaction wins. The other conflicts or encounters the unique key, then rechecks from a new transaction |
| The process exits after the commit and before Socket.IO emission | The old broadcast might have happened regardless of whether the event was written | Durable analytics remains correct. The live feed can miss the update |

The invariant is one persistent effect per **project and event ID**, assuming every app process uses the same compatible indexes. This is a database effect guarantee. End-to-end exactly-once handling would require coordinating downstream live notifications and consumer acknowledgments as well.

### An analytics clock and a browser clock disagree

A session has page views at 10:00:00 on `/home` and 10:00:20 on `/checkout`. The checkout view arrives first. Earlier code set the session's start to the first arrival, then moved the end back to the later-arriving home event and clamped duration to zero. The revised update takes the minimum and maximum timestamps, marks home as entry, and retains checkout as the most recent page view. The next delayed `page_leave` can affect observed event duration but cannot replace the exit page.

This approach assumes an event timestamp reflects when the collector observed it. If exact global time is required, a production system may need server clock calibration, event-time watermarking, or explicit event sequence numbers. For newly tracked sessions with distinct timestamps, these comparisons preserve the time extrema and latest page view. Sparse visitor attributes and historical projection recovery required further corrections after independent review. Equal-millisecond metadata and page-label ties can still depend on arrival order.

### Two clients request the same paid analysis

Both requests are authenticated for `demo-project`. The first process creates or updates the project reservation. The second sees an active reservation, so its condition fails. Upsert attempts insertion and the project's unique index rejects a duplicate. The application returns remaining time without contacting Gemini. If the winning process dies or the provider rejects the request, the reservation still limits spending until expiry. MongoDB TTL deletion is cleanup. The timestamp predicate determines eligibility immediately at expiry.

The reservation does not enforce an account-wide budget across many projects. A larger deployment could add organization-wide quotas or a rate-limited job queue. Neither is required to resolve the original per-project race.

## Improvement and learning index

| Group | Main code | Concepts and decisions |
| --- | --- | --- |
| 01 | Jest config, README, ESLint configs, Next layout | Test discovery, regression baselines, reproducible fonts and tooling. G01-D01 and D02. |
| 02 | API middleware, shared schemas, analytics and export routes | Boundary validation, semantic HTTP responses, size limits. G02-D01. |
| 03 | Event service, repositories, models, migration command | Idempotency, optimistic transaction retry, partial write recovery, compound indexes. G03-D01 through D04. |
| 04 | SDK queue and transport | HTTP fallback, retry budgets, byte accounting, browser lifecycle. G04-D01. |
| 05 | SDK lifetime, session and user projections | Event versus arrival time, read-time status, late events. G05-D01 and D02. |
| 06 | Event repository, analytics service, funnel page | Ordered subsequences, streaming cursors, deterministic tie-breaking. G06-D01. |
| 07 | SDK navigation and clicks, heatmap service | Coordinate systems, equivalent path detection, legacy format compatibility. G07-D01 through D03. |
| 08–09 | Dashboard gate, viewer middleware, socket and scoped reads | Authentication, authorization, tenant keys, memory-only credential, browser namespace. G08-D01 and D02, G09-D01 through D03. |
| 10 | Insights controller, reservation model, provider and tools | Validation of external output, atomic cooldowns, cancellation and quotas. G10-D01 through D04. |
| 11 | SDK privacy options, app routes, CSV/JSON encoder | Data minimization, independent budgets, pagination and data interpretation. G11-D01 through D03. |
| 12 | Socket scheduler, page queries and dependency manifests | Poll lifecycle, explicit UI errors, deterministic installs and advisory review. G12-D01 through D03. |

### Additional compatibility notes

- Literal search escapes regular-expression syntax in both visitor and session filters. It keeps the existing case-insensitive substring search. A fixture includes both literal punctuation and a false positive that would match an unescaped character class.
- The funnel chart's React key now includes the step position. Repeated URLs are separate observations and cannot share sibling component identities. The builder caps inputs at the API's 20-step maximum.
- Session details differentiate a scoped 404 from an API outage. Only the 404 uses the existing missing-session message.
- During the clean dependency check, the audit update removed the MongoDB driver's optional GCP metadata peer while the Gemini SDK still installed its incompatible newer metadata major at the root. Restoring old lockfile entries alone did not survive `npm ci`. G12-D03 now explicitly supplies the driver's supported metadata version as an optional package and lets npm resolve the Gemini SDK's separate version. This preserves library compatibility with a clean dependency tree.

## Final verification evidence

The release candidate passed 45 tests in five Jest suites using Node 24 and a local MongoDB 7.0.24 binary. The default test configuration pins that version. Cloud's package registry was reachable while the MongoDB download endpoint was not, so the final command supplied the existing local binary. Both applications installed from their lockfiles, passed lint and returned zero known advisories from full and production-only npm audits. The production Next build completed with local fonts.

A headless Chromium run exercised the production dashboard against isolated MongoDB and real Express and Socket.IO processes. It passed project unlock, wrong-token denial, overview, session detail, authenticated download, visitors, pages, heatmaps, repeated funnel steps, real tracker delivery, a project switch, and an Insights error-state retry. Provisional attempts failed when the browser test selected an export control by format or selected an untruncated visitor ID. The API was healthy and the corrected UI selectors passed. Gemini was disabled for this run, and provider responses in Jest were mocked.

The checks establish ordinary feature preservation and the targeted correctness properties covered by the fixtures. They do not measure throughput or verify production failover, compromised browser scripts, historic data correction, provider charging, or extension of rate limits across multiple processes.

## Independent review decision index

Read G03–G05 alongside R01–R05 and R08 for delivery, session ordering and migration compatibility. G07 and G09 connect to R06–R07 for encoded identifiers and historical heatmaps. G10 connects to R09 for database cancellation. G01, G03 and G12 connect to R10–R12 for migration preflight, packaging and validation coverage. The [R01–R12 comparison table](Trail_Analytics_Review_Corrections.md#alternatives-and-code-to-test-guide) names the alternatives, implementation points and regression fixtures. The [integration report](Trail_Analytics_Integration.md) lists the complete change set and local upgrade commands.

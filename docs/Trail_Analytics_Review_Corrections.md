# Independent review corrections

These changes follow the independent review of the twelve implementation groups based on `c82ce8b`. They preserve the replica-set transaction, project-scoped authorization, ordered funnel and operator-run migration. All database fixtures described here are disposable.

## Delivery and collection

| ID | Observed failure | Correction and trade-off |
| --- | --- | --- |
| R01 | Chromium queued a cross-origin JSON beacon and subsequently blocked its preflight. The API received the earlier flush but missed the last action and page leave. | Cross-origin page hide sends credentialless keepalive fetch. Same-origin page hide retains beacon support and its fetch fallback. The public endpoint keeps its wildcard CORS policy. The existing 48 KiB cap leaves headroom for browser keepalive limits. |
| R02 | Malformed session-start device data reached a typed MongoDB update. Its 500 response caused the SDK to repeat the same permanently invalid batch. A 400 could instead drop valid neighbors. | Validate fields used by the session projection before writes. Preserve arbitrary metadata on custom events. For record-related 400, 409, 413 or 422 responses, the SDK halves the batch, queues both groups in order and preserves their serialized IDs. Stop splitting at one record. Genuine transient errors retain the entire attempted group with backoff. |
| R03 | A page leave received after a close marked the session active again. | Explicit closure is terminal for that session ID. Later observations can advance the event span and counters. Activity after a new SDK session starts uses its new ID. |
| R04 | A metadata-free click could prevent an earlier-delivered-late page view from populating the visitor’s browser. | Track observation time separately for each of the six visitor device fields. A newer click only advances the clocks of fields it actually supplies. Internal clocks are excluded from normal visitor reads. For an existing value with no field clock, use the historical last-seen time until a new observation replaces it. |
| R05 | Lazy legacy recovery assigned the timestamp of the latest view to an older exit URL. | Recover both values from the same project-scoped history record, then compare the incoming view. The transaction also looks up time extrema when recovering a legacy exit, since old writers could move the stored end backwards. This adds indexed reads on the affected lazy recovery path. |
| R06 | A session ID with a space and slash appeared in the list, then opened a 404. | Encode the list link as one path segment, decode that segment once in the detail view, and encode the resulting ID for the HTTP API request. The browser fixture includes a space, slash and literal percent sequence in one ID. |
| R07 | Historical width-only clicks fell back to 1,440 px even when a real viewport width was stored. | Legacy records use each valid dimension independently. New viewport-tagged records require both. Raw click totals include observations unsuitable for plotting. |
| R08 | A visitor clock one day ahead could keep a session in live counts. | Ingestion admits timestamps up to five minutes ahead of the API clock. Live counts and session status use the same upper bound for previously stored records. Historical imports keep their event times and have no new minimum age. Accurate server clocks matter across replicas. |

Each submitted HTTP batch is still atomic. Splitting happens on later client submissions only after a permanent record-related rejection. With an original batch of N records and only permanent responses, the complete binary split tree contains at most 2N−1 submissions. One split group is sent per flush opportunity. An offline client may still lose the queue on close. No persistent visitor outbox or broadly credentialed ingestion origin was introduced.

The server’s event time and field clocks remain millisecond-resolution values. At a tie, some labels still depend on arrival order. Recovery can use only the historical events still present. There is no background rewrite of old counters.

## Provider, migration and runtime

| ID | Decision | Effect and limits |
| --- | --- | --- |
| R09 | Pass one 75-second cancellation signal through the provider loop and all four MongoDB tools. Each tool receives the remaining server-side query budget. | An expired database query terminates analysis with HTTP 504. The paid-call reservation remains in effect. Page stats compute dwell and counts in one aggregation, with a 50-row provider limit. Retention tests existence of a session in each eligible visitor’s exact day window using the project/user/start index. Heatmaps stream clicks into a bounded grid. Dashboard page analytics still returns its full result. |
| R10 | Require an explicit migration URI and share the same replica-set or sharded-topology check with API startup. | A missing URI or standalone target fails before index changes. All replacement uniqueness constraints are built before removing the originals. Operators still select the correct database, stop writers and take the backup. |
| R11 | Install `tsx` as a runtime dependency. | Production-only installs can run the API and migration. Playwright Core is a dev dependency for the repeatable browser check. |
| R12 | Enable the full recommended Next plugin rule set alongside Core Web Vitals and Hooks checks. Extend backend lint to scripts and tests. | The four prior script lint findings were corrected. Overview failures now have a Retry action. The provider-tool diagnostic exits unsuccessfully when a tool fails. |

**Provider data boundary.** Enabling Gemini sends tool results for the authorized project to the configured external provider. Page labels can include historical query strings, allowlisted parameters and identifying path segments. The SDK’s collection defaults operate at capture time. They do not redact existing records during an analysis. Review the site’s stored labels and data-sharing requirements before enabling the key. A successful tool call and a valid output schema establish execution and shape. The operator must assess the factual content of a finding.

The deadline covers provider calls and tool reads during the analysis loop. Reserving the cooldown and saving the result are separate database operations. Remote cancellation and actual billing are controlled by the provider. Public ingestion still accepts imitated events, and IP quotas remain process-local.

## Alternatives and code-to-test guide

These comparisons explain the trade-offs in the shipped corrections. They describe design alternatives, not additional performance experiments.

| IDs | Alternative and decision | Implementation and regression evidence |
| --- | --- | --- |
| R01 | Reflecting arbitrary origins with credentialed CORS would couple public collection to ambient credentials. Cross-origin keepalive works with the existing credentialless HTTP contract. Queuing success alone cannot establish delivery. | `tracker-sdk/tracker.js` (`flush`), `backend/src/app.js`; the real navigation test in `backend/scripts/browserSmoke.cjs` checks MongoDB after departure. |
| R02 | Dropping a whole rejected batch loses good neighbors. Retrying it unchanged repeats a deterministic failure. Server-side partial acceptance would change the atomic HTTP contract. Client-side splitting preserves that contract at the cost of extra round trips on bad input. | `event.validator.js`, SDK `flush`, `validation.test.js`, `tracker.test.js`, and the mixed-batch browser fixture. |
| R03–R04 | Using the last event to define every field conflates activity, explicit closure and device observations. A separate closure timestamp could support reopening policies, but terminal closure only needs the existing flag. A single visitor clock cannot order sparse attributes independently. Field clocks cost extra storage and preserve later observations. | `session.repository.js` and `user.repository.js` (`applyEvent`), `User.model.js`; `event.test.js` exercises delayed closure and multiple permutations of sparse inputs. |
| R05 | An eager rewrite would require a separate backfill window and complete historical records. Lazy recovery reads history for an affected legacy session during its next page-view transaction. Sessions with incomplete histories have limited recoverability. | `session.repository.js` (`applyEvent`); the legacy exit fixture checks the URL, both bounds and duration together. |
| R06–R07 | Restricting session IDs to URL-safe characters would break existing IDs. Encoding at each transport boundary preserves them. Requiring both dimensions for every heatmap would discard useful historical measurements. Separate fallback per axis preserves available data. | `frontend/app/sessions/[id]/page.js`, `frontend/services/api.js`, `heatmap.service.js`; Chromium list-to-detail test and partial-viewport API fixture. |
| R08 | Server arrival time would move historical imports into the present. Clamping a bad timestamp would silently rewrite it. Rejecting excessive future skew gives the sender an explicit error and retains legitimate old event times. A live-query upper bound also protects reads from pre-existing future rows. | `eventTime.js`, `event.validator.js`, `session.repository.js`; regression covers old imports, small skew, tomorrow's event and a stored future session. |
| R09 | Racing a database promise against a timer could return promptly while the query continues. A shared abort signal reaches driver operations, and remaining execution time bounds work on the database. Server-side aggregation and cursor processing reduce application memory. Exact results still depend on the size of the underlying data. | `llmClient.js`, `agentTools.js`, analytics and heatmap services; tests cover in-flight cancellation, the HTTP timeout outcome, three retention milestones and the 50-row model result. |
| R10–R11 | An implicit localhost fallback is convenient for development but can select the wrong migration target. Sharing the topology check with startup catches an unusable target before index DDL. Moving the existing runner to runtime dependencies avoids adding a second build pipeline. | `migrateProjectIndexes.js`, `projectIndexes.js`, `backend/package.json`; standalone refusal, failed second replacement, missing URI and production-only install checks. |
| R12 | Counting only the lint script's exit status hid unchecked files and plugin rules. Applying the configured rule base and fixing four findings made the scope explicit. A committed browser smoke test makes earlier manual claims repeatable at the cost of a local Chromium prerequisite. | Both ESLint configurations, backend scripts, `frontend/app/page.js`; lint, production build, overview retry and browser smoke checks. |

## Reproduce verification

Use Node 22 or newer and install both applications with `npm ci` in their respective directories. Run from the repository root in a POSIX shell:

```sh
(cd backend && npm run lint && npm test -- --runInBand && npm run build)
(cd frontend && npm run lint && NEXT_PUBLIC_API_URL=http://127.0.0.1:4100/api NEXT_PUBLIC_SOCKET_URL=http://127.0.0.1:4100 npm run build)
(cd backend && CHROMIUM_PATH=/usr/bin/chromium npm run test:browser)
node --check tracker-sdk/tracker.js
git diff --check
```

MongoDB Memory Server uses the configured MongoDB 7.0.24 binary. To use a matching local executable, export `MONGOMS_SYSTEM_BINARY` with its absolute path first. The browser check starts the compiled dashboard on a temporary loopback port, reserves loopback port 4100 for the fixture API, creates its own replica set and credentials, and disables Gemini. Build the dashboard with the two loopback URLs shown above, and rebuild with the intended URLs for any other environment. Supply the path to a compatible Chromium installation with `CHROMIUM_PATH`.

## Verification results

| Check | Evidence |
| --- | --- |
| Backend Jest | 64 tests passed in five suites on Node 24 and MongoDB 7.0.24. The pre-correction baseline was 45. New cases cover reserved fields, split batches and stable IDs, individual byte limits, closure, legacy recovery, field clocks, future timestamps, partial viewports, retention windows and provider page limits. |
| Transaction and migration failures | MongoDB failpoints forced a transient write error and an uncertain commit result. Each request produced one stored effect and one broadcast. A failed second replacement index left the first legacy constraint intact. A standalone target retained its original indexes. |
| Insights cancellation | All four tools rejected an aborted signal. Another fixture aborted an aggregate after driver dispatch while MongoDB held the command open. A mocked database time-limit error returned 504, made one provider call and saved zero findings. |
| Compiled dashboard in Chromium | Wrong-project denial, unlock, overview retry, encoded session detail, authenticated download, visitors, heatmap, repeated-step funnel, live project switching and Insights retry passed. Chromium also exercised mixed-batch recovery. A real navigation away from a separate origin left exactly one valid neighbor, the last action and the page leave in the fixture database. |
| Packaging | A clean backend `npm ci --omit=dev` installed `tsx`. The operator command rejected an absent migration URI. On a disposable replica set, the same production-only installation migrated indexes, served health and ingested an event. |
| Static checks | Both lint commands passed. Next 15.5.29 produced a production build. The backend build script prints that no compilation is needed. Runtime startup was exercised separately. SDK syntax and Git whitespace checks passed. |
| Dependencies | Full and production-only npm audits reported zero known advisories in both applications at the time of the run. |

A second run from a temporary source copy installed both complete lockfiles with `npm ci`, passed `npm ls --all` in the backend, repeated all 64 tests, rebuilt the dashboard, and passed the browser check. The working checkout also passed a production build with its normal API configuration.

While adapting the old smoke script, an assertion depended on the initial order of equally viewed pages. The fixture now selects the page that actually contains the click. A second harness issue tried to open another tab from Playwright’s single-page convenience context. The departure test now opens its own page. Both flows then passed against the real API.

**Remaining verification limits.** These fixtures exercise Chromium, a single-node replica set, and mocked Gemini responses. A multi-node primary election, an actual paid-provider interaction, browser termination under OS pressure, and deployment-scale load remain unverified. The review did not access production data.

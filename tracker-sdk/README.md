# Trail tracker

The script every tracked site embeds. It's a single dependency-free file —
no build step, no npm install on the consumer's side, just drop it on a page.

## Usage

```html
<script src="tracker.js"></script>
<script>
  Analytics.init({
    projectId: "demo-project",
    apiUrl: "http://localhost:4000/api/events"
  });
</script>
```

That's it. From here it tracks, in the background, without any more code:

- page views, page leaves, and tab visibility changes
- clicks (coordinates, target element, trimmed text) — this is what powers the heatmap
- scroll depth at 25/50/75/100%
- rage clicks (3+ clicks in the same spot within a second)
- dead clicks (clicks on non-interactive elements that don't visibly do anything — heuristic, not perfect)
- page load time, DOMContentLoaded, first paint, first contentful paint, largest contentful paint
- session start/end with referrer + UTM params
- basic device info: browser, OS, screen size, viewport, language, timezone

Events are batched in memory and flushed every 5 seconds (or sooner, once 15
events pile up), and again on page unload via `navigator.sendBeacon` so you
don't lose the last few clicks before someone closes the tab.

## Config options

| Option | Default | What it does |
|---|---|---|
| `projectId` | — | required, identifies the site in the dashboard |
| `apiUrl` | `http://localhost:4000/api/events` | where events get POSTed |
| `flushInterval` | `5000` | ms between automatic flushes |
| `batchSize` | `15` | flush early once the queue hits this size |
| `sessionIdleMinutes` | `30` | inactivity window before a new session starts |
| `trackClicks` / `trackScrollDepth` / `trackPerformance` / `trackRageClicks` / `trackDeadClicks` | `true` | toggle individual collectors |
| `debug` | `false` | logs every queued/flushed event to the console |

## Custom events

```js
Analytics.track("signup_completed", { plan: "pro" });
```

These aren't restricted to the built-in event types — anything you name gets
stored. The dashboard's prebuilt charts only visualize the standard event
types out of the box, but custom events still land in the `events`
collection and you can query them directly.

## Known limitations (read before you call this "production ready")

- **Dead click detection is a heuristic.** It flags clicks on non-interactive
  elements where nothing visibly changed in 600ms. CSS-only hover effects,
  delayed animations, or elements outside `document.body`'s mutation
  observer scope can produce false positives/negatives. Good enough to spot
  patterns, not a guarantee.
- **No IE11 support.** Uses `URLSearchParams`, `fetch`, arrow-free but modern
  syntax. Evergreen browsers only.
- **localStorage-dependent.** In private/incognito modes where storage is
  blocked, user/session IDs regenerate on every page load — tracking still
  works, just without persistent identity.
- **SPA route tracking** patches `history.pushState`/`replaceState` to catch
  client-side navigation. If a framework uses something more exotic to manage
  routing, you may need to call `Analytics.track('page_view', ...)` manually
  on route change.

## Testing it locally

Open `example/index.html` in a browser (with the backend running on
`localhost:4000`) and click around. Open the network tab to watch events
flush, or pass `debug: true` to `init()` to log everything to the console.

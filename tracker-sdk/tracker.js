/*!
 * Trail — lightweight visitor analytics tracker
 * Drop this on any page:  <script src="tracker.js"></script>
 * Then:  Analytics.init({ projectId: "demo-project" });
 *
 * No dependencies. Targets evergreen browsers (Chrome/Firefox/Safari/Edge).
 * Everything below lives in one closure so it doesn't leak globals besides
 * `window.Analytics`.
 */
(function (window, document) {
  'use strict';

  // ---------------------------------------------------------------------
  // Config & state
  // ---------------------------------------------------------------------

  var DEFAULTS = {
    apiUrl: 'http://localhost:4000/api/events',
    flushInterval: 5000, // ms between automatic flushes
    batchSize: 15, // flush early once the queue hits this size
    sessionIdleMinutes: 30, // inactivity window before a session is considered over
    trackClicks: true,
    trackClickText: false,
    queryAllowlist: [],
    trackScrollDepth: true,
    trackPerformance: true,
    trackRageClicks: true,
    trackDeadClicks: true,
    debug: false,
  };

  var config = null;
  var queue = [];
  var MAX_QUEUE = 500;
  var MAX_BATCH_BYTES = 48 * 1024;
  var inFlight = 0;
  var retryAt = 0;
  var failures = 0;
  var encoder = new TextEncoder();
  var flushTimer = null;
  var currentPage = null;
  var fallbackStorage = {};
  var failedStorageWrites = new Set();
  var maxScrollDepth = 0;
  var scrollMilestonesFired = {};
  var recentClicks = []; // for rage click detection
  var lastSessionTouch = 0;

  function log() {
    if (config && config.debug && window.console) {
      var args = ['[trail]'].concat(Array.prototype.slice.call(arguments));
      console.log.apply(console, args);
    }
  }

  // ---------------------------------------------------------------------
  // IDs & storage
  // ---------------------------------------------------------------------

  function uuid() {
    // RFC4122-ish v4, good enough for client-generated ids
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function storageKey(key) {
    return 'trail:' + config.projectId.length + ':' + config.projectId + ':' + key;
  }

  function safeGet(key) {
    key = storageKey(key);
    if (failedStorageWrites.has(key)) return fallbackStorage[key];
    try {
      return window.localStorage.getItem(key) || fallbackStorage[key] || null;
    } catch (e) {
      return fallbackStorage[key] || null;
    }
  }

  function safeSet(key, value) {
    key = storageKey(key);
    fallbackStorage[key] = value;
    try {
      window.localStorage.setItem(key, value);
      failedStorageWrites.delete(key);
    } catch (e) {
      failedStorageWrites.add(key);
    }
  }

  function getOrCreateUserId() {
    var id = safeGet('trail_uid');
    if (!id) {
      id = uuid();
      safeSet('trail_uid', id);
    }
    return id;
  }

  function ensureSession() {
    var now = Date.now();
    var existing = safeGet('trail_sid');
    var lastActive = Number(safeGet('trail_sid_last_active')) || 0;
    var idleMs = config.sessionIdleMinutes * 60 * 1000;

    if (!existing || now - lastActive >= idleMs) {
      var sessionId = uuid();
      safeSet('trail_sid', sessionId);
      if (currentPage && currentPage.path === pagePath()) {
        currentPage = { path: currentPage.path, enteredAt: now, sessionId: sessionId };
        maxScrollDepth = 0;
        scrollMilestonesFired = {};
      }
      safeSet('trail_sid_last_active', String(now));
      lastSessionTouch = now;
      enqueue('session_start', Object.assign({
        referrer: safeReferrer(),
        utm: getUtmParams()
      }, getDeviceInfo()));
    } else if (now - lastSessionTouch >= 1000) {
      safeSet('trail_sid_last_active', String(now));
      lastSessionTouch = now;
    }
  }

  // ---------------------------------------------------------------------
  // Device / environment
  // ---------------------------------------------------------------------

  function detectBrowser(ua) {
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\//.test(ua)) return 'Opera';
    if (/Chrome\//.test(ua) && !/Chromium/.test(ua)) return 'Chrome';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Safari\//.test(ua) && /Version\//.test(ua)) return 'Safari';
    return 'Other';
  }

  function detectOS(ua) {
    if (/Windows/.test(ua)) return 'Windows';
    if (/Mac OS X/.test(ua)) return 'macOS';
    if (/Android/.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Other';
  }

  function detectDeviceType() {
    var w = window.innerWidth;
    if (w < 768) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  }

  function getDeviceInfo() {
    var ua = navigator.userAgent || '';
    return {
      browser: detectBrowser(ua),
      os: detectOS(ua),
      device: detectDeviceType(),
      screenSize: screen.width + 'x' + screen.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }

  function getUtmParams() {
    var params = new URLSearchParams(window.location.search);
    var utm = {
      source: params.get('utm_source') || undefined,
      medium: params.get('utm_medium') || undefined,
      campaign: params.get('utm_campaign') || undefined,
      term: params.get('utm_term') || undefined,
      content: params.get('utm_content') || undefined,
    };
    var hasAny = Object.keys(utm).some(function (k) {
      return utm[k];
    });
    return hasAny ? utm : undefined;
  }

  // ---------------------------------------------------------------------
  // Event queue
  // ---------------------------------------------------------------------

  function safeReferrer() {
    if (!document.referrer) return undefined;
    try {
      var url = new URL(document.referrer);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.origin + url.pathname;
    } catch (err) {
      log('referrer was not a valid URL', err);
    }
  }

  function pagePath() {
    var kept = new URLSearchParams();
    if (config.queryAllowlist.length) {
      var params = new URLSearchParams(window.location.search);
      config.queryAllowlist.forEach(function (name) {
        params.getAll(name).forEach(function (value) { kept.append(name, value); });
      });
      kept.sort();
    }
    var query = kept.toString();
    var suffix = query && query.length < 512 ? '?' + query : '';
    return (window.location.pathname || '/').slice(0, 2048 - suffix.length) + suffix;
  }

  function buildEvent(eventType, metadata, page) {
    return {
      eventId: uuid(),
      projectId: config.projectId,
      sessionId: page?.sessionId || safeGet('trail_sid'),
      userId: safeGet('trail_uid'),
      eventType: eventType,
      pageUrl: page?.path || pagePath(),
      timestamp: new Date().toISOString(),
      metadata: metadata || {},
    };
  }

  function track(eventType, metadata, deferFlush) {
    if (!config || typeof eventType !== 'string' || !eventType || eventType.length > 64) return;
    if (eventType !== 'page_leave' && eventType !== 'visibility_change') ensureSession();
    enqueue(eventType, metadata);
    if (!deferFlush && queue.length >= config.batchSize) flush();
  }

  function enqueue(eventType, metadata, page) {
    if (queue.length + inFlight >= MAX_QUEUE) {
      log('queue full, discarding new event');
      return;
    }
    var json;
    try {
      json = JSON.stringify(buildEvent(eventType, metadata, page));
    } catch (err) {
      log('event could not be serialized', err);
      return;
    }
    var bytes = encoder.encode(json).length;
    if (bytes + 2 > MAX_BATCH_BYTES) {
      log('event exceeds payload size limit');
      return;
    }
    queue.push({ json: json, bytes: bytes });
  }

  function retry(batch, response) {
    failures++;
    var backoff = Math.min(30000, 1000 * Math.pow(2, Math.min(failures - 1, 5)));
    var header = response && response.headers.get('Retry-After');
    if (header) {
      var seconds = Number(header);
      var delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
      if (Number.isFinite(delay)) backoff = Math.max(backoff, delay);
    }
    retryAt = Date.now() + backoff;
    queue = batch.concat(queue);
  }

  async function flush(useBeacon) {
    if (inFlight || queue.length === 0 || Date.now() < retryAt) return;
    var size = 2; // array delimiters
    var count = 0;
    while (count < queue.length && count < config.batchSize && queue[count].group === queue[0].group) {
      var nextSize = size + queue[count].bytes + (count ? 1 : 0);
      if (nextSize > MAX_BATCH_BYTES) break;
      size = nextSize;
      count++;
    }
    var batch = queue.splice(0, count);
    var payload = '[' + batch.map(function (event) { return event.json; }).join(',') + ']';
    inFlight = count;
    var timeout;
    try {
      if (useBeacon && navigator.sendBeacon &&
          new URL(config.apiUrl, window.location.href).origin === new URL(window.location.href).origin) {
        try {
          if (navigator.sendBeacon(config.apiUrl, new Blob([payload], { type: 'application/json' }))) {
            return;
          }
        } catch (err) {
          log('beacon unavailable', err);
        }
      }
      var controller = new AbortController();
      if (!useBeacon) timeout = setTimeout(function () { controller.abort(); }, 15000);
      var response = await fetch(config.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        credentials: 'omit',
        keepalive: Boolean(useBeacon),
        signal: controller.signal
      });
      if (!response.ok && (response.status >= 500 || response.status === 429 || response.status === 408)) {
        retry(batch, response);
      } else {
        failures = 0;
        retryAt = 0;
        if ([400, 409, 413, 422].includes(response.status) && batch.length > 1) {
          // Both halves retain their IDs and cannot be recombined by the next flush.
          var middle = Math.ceil(batch.length / 2);
          var left = {};
          var right = {};
          batch.forEach(function (record, index) { record.group = index < middle ? left : right; });
          queue = batch.concat(queue);
        } else if (!response.ok) {
          log('server permanently rejected delivery', response.status);
        }
      }
    } catch (err) {
      retry(batch);
      log('delivery failed, retaining batch', err);
    } finally {
      clearTimeout(timeout);
      inFlight = 0;
    }
  }

  // ---------------------------------------------------------------------
  // Collectors
  // ---------------------------------------------------------------------

  function trackPageView() {
    track('page_view', getDeviceInfo());
    currentPage = { path: pagePath(), enteredAt: Date.now(), sessionId: safeGet('trail_sid') };
    maxScrollDepth = 0;
    scrollMilestonesFired = {};
  }

  function trackPageLeave() {
    if (!currentPage) return;
    var timeOnPage = Math.round((Date.now() - currentPage.enteredAt) / 1000);
    enqueue('page_leave', { timeOnPageSeconds: timeOnPage, maxScrollDepth: maxScrollDepth }, currentPage);
    currentPage = null;
  }

  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    var parts = el.tagName.toLowerCase();
    if (el.id) return parts + '#' + el.id;
    if (el.className && typeof el.className === 'string') {
      var firstClass = el.className.trim().split(/\s+/)[0];
      if (firstClass) parts += '.' + firstClass;
    }
    return parts;
  }

  function attachClickTracking() {
    document.addEventListener(
      'click',
      function (e) {
        var target = e.target;
        if (!target || target.nodeType !== 1) return;
        var metadata = {
          x: e.clientX,
          y: e.clientY,
          coordinateSpace: 'viewport',
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          tagName: target.tagName ? target.tagName.toLowerCase() : '',
          selector: buildSelector(target),
        };

        if (config.trackClickText) metadata.text = (target.textContent || '').trim().slice(0, 80);
        track('click', metadata);

        if (config.trackRageClicks) detectRageClick(e, target);
        if (config.trackDeadClicks) detectDeadClick(target);
      },
      true
    );
  }

  function detectRageClick(e, target) {
    var now = Date.now();
    recentClicks.push({ time: now, x: e.pageX, y: e.pageY, target: target });
    // keep only the last second of clicks
    recentClicks = recentClicks.filter(function (c) {
      return now - c.time < 1000;
    });

    var cluster = recentClicks.filter(function (c) {
      return Math.abs(c.x - e.pageX) < 40 && Math.abs(c.y - e.pageY) < 40;
    });

    if (cluster.length === 3) {
      // fire once per cluster, right as it crosses the threshold
      track('rage_click', {
        x: e.pageX,
        y: e.pageY,
        clicksInWindow: cluster.length,
        selector: buildSelector(target),
      });
    }
  }

  var INTERACTIVE_TAGS = ['a', 'button', 'input', 'select', 'textarea', 'label'];

  function detectDeadClick(target) {
    var tag = target.tagName ? target.tagName.toLowerCase() : '';
    var isInteractive =
      INTERACTIVE_TAGS.indexOf(tag) !== -1 ||
      target.onclick != null ||
      target.getAttribute('role') === 'button' ||
      target.closest('a,button,[role="button"],[onclick]');

    if (isInteractive) return; // only flag clicks on elements that look inert

    var urlBefore = window.location.href;
    var observer = new MutationObserver(function () {
      observed = true;
    });
    var observed = false;
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    setTimeout(function () {
      observer.disconnect();
      if (!observed && window.location.href === urlBefore) {
        track('dead_click', { selector: buildSelector(target), tagName: tag });
      }
    }, 600);
  }

  function attachScrollTracking() {
    var ticking = false;
    window.addEventListener(
      'scroll',
      function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
          var doc = document.documentElement;
          var scrollable = doc.scrollHeight - doc.clientHeight;
          var depth = scrollable > 0 ? Math.min(100, Math.round((window.scrollY / scrollable) * 100)) : 100;
          maxScrollDepth = Math.max(maxScrollDepth, depth);

          [25, 50, 75, 100].forEach(function (milestone) {
            if (depth >= milestone && !scrollMilestonesFired[milestone]) {
              scrollMilestonesFired[milestone] = true;
              track('scroll_depth', { depth: milestone });
            }
          });

          ticking = false;
        });
      },
      { passive: true }
    );
  }

  function attachPerformanceTracking() {
    window.addEventListener('load', function () {
      // give layout/paint a tick to settle before reading timing data
      setTimeout(function () {
        var nav = performance.getEntriesByType('navigation')[0];
        var paintEntries = performance.getEntriesByType('paint');
        var firstPaint = paintEntries.find(function (p) {
          return p.name === 'first-paint';
        });
        var fcp = paintEntries.find(function (p) {
          return p.name === 'first-contentful-paint';
        });

        var metadata = {
          pageLoadMs: nav ? Math.round(nav.duration) : undefined,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : undefined,
          firstPaintMs: firstPaint ? Math.round(firstPaint.startTime) : undefined,
          firstContentfulPaintMs: fcp ? Math.round(fcp.startTime) : undefined,
        };

        if (window.PerformanceObserver) {
          try {
            var po = new PerformanceObserver(function (list) {
              var entries = list.getEntries();
              var lastEntry = entries[entries.length - 1];
              if (lastEntry) {
                track('performance', {
                  pageLoadMs: metadata.pageLoadMs,
                  domContentLoadedMs: metadata.domContentLoadedMs,
                  firstPaintMs: metadata.firstPaintMs,
                  firstContentfulPaintMs: metadata.firstContentfulPaintMs,
                  largestContentfulPaintMs: Math.round(lastEntry.startTime),
                });
              }
              po.disconnect();
            });
            po.observe({ type: 'largest-contentful-paint', buffered: true });
          } catch (e) {
            track('performance', metadata);
          }
        } else {
          track('performance', metadata);
        }
      }, 0);
    });
  }

  function attachVisibilityTracking() {
    document.addEventListener('visibilitychange', function () {
      track('visibility_change', { state: document.visibilityState });
    });
  }

  function attachUnloadTracking() {
    window.addEventListener('pagehide', function () {
      trackPageLeave();
      flush(true);
    });
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) trackPageView();
    });
  }

  function attachSpaNavigationTracking() {
    var fire = function () {
      if (currentPage?.path === pagePath()) return;
      trackPageLeave();
      trackPageView();
    };
    var wrap = function (type) {
      var original = history[type];
      return function () {
        var result = original.apply(this, arguments);
        fire();
        return result;
      };
    };
    history.pushState = wrap('pushState');
    history.replaceState = wrap('replaceState');
    window.addEventListener('popstate', fire);
  }

  // ---------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------

  var Analytics = {
    init: function (userConfig) {
      if (!userConfig || !userConfig.projectId) {
        console.error('[trail] Analytics.init requires a projectId');
        return;
      }

      if (config) return;
      if (typeof userConfig.projectId !== 'string' || !userConfig.projectId.trim() || userConfig.projectId.length > 128) return;
      config = Object.assign({}, DEFAULTS, userConfig);
      config.queryAllowlist = Array.isArray(config.queryAllowlist)
        ? Array.from(new Set(config.queryAllowlist.filter(function (name) { return typeof name === 'string' && name; })))
        : [];
      config.batchSize = Math.max(1, Math.min(200, Math.floor(Number(config.batchSize)) || DEFAULTS.batchSize));
      config.flushInterval = Math.max(250, Number(config.flushInterval) || DEFAULTS.flushInterval);

      getOrCreateUserId();
      config.sessionIdleMinutes = Math.max(1 / 60, Number(config.sessionIdleMinutes) || DEFAULTS.sessionIdleMinutes);

      trackPageView();

      if (config.trackClicks) attachClickTracking();
      if (config.trackScrollDepth) attachScrollTracking();
      if (config.trackPerformance) attachPerformanceTracking();
      attachVisibilityTracking();
      attachUnloadTracking();
      attachSpaNavigationTracking();

      flushTimer = setInterval(function () {
        flush(false);
      }, config.flushInterval);

      log('initialized', config);
    },

    track: function (eventName, metadata) {
      // escape hatch for custom, app-specific events
      track(eventName, metadata);
    },

    flush: function () {
      return flush(false);
    },
  };

  window.Analytics = Analytics;
})(window, document);

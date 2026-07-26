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
    trackScrollDepth: true,
    trackPerformance: true,
    trackRageClicks: true,
    trackDeadClicks: true,
    debug: false,
  };

  var config = null;
  var queue = [];
  var flushTimer = null;
  var pageEnteredAt = null;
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

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      /* storage disabled (private mode, etc) — tracking degrades silently */
    }
  }

  function getOrCreateUserId() {
    var id = safeGet('trail_uid');
    if (!id) {
      id = uuid();
      safeSet('trail_uid', id);
      safeSet('trail_uid_first_seen', String(Date.now()));
    }
    return id;
  }

  function getOrCreateSessionId() {
    var now = Date.now();
    var existing = safeGet('trail_sid');
    var lastActive = parseInt(safeGet('trail_sid_last_active') || '0', 10);
    var idleMs = config.sessionIdleMinutes * 60 * 1000;

    var isNewSession = !existing || now - lastActive > idleMs;
    var sid = isNewSession ? uuid() : existing;

    safeSet('trail_sid', sid);
    safeSet('trail_sid_last_active', String(now));

    return { sessionId: sid, isNewSession: isNewSession };
  }

  function touchSession() {
    var now = Date.now();
    // avoid hammering localStorage on every mousemove-adjacent event
    if (now - lastSessionTouch < 1000) return;
    lastSessionTouch = now;
    safeSet('trail_sid_last_active', String(now));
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

  function buildEvent(eventType, metadata) {
    return {
      eventId: uuid(),
      projectId: config.projectId,
      sessionId: safeGet('trail_sid'),
      userId: safeGet('trail_uid'),
      eventType: eventType,
      pageUrl: window.location.pathname + window.location.search,
      timestamp: new Date().toISOString(),
      metadata: metadata || {},
    };
  }

  function track(eventType, metadata) {
    if (!config) return;
    touchSession();
    var evt = buildEvent(eventType, metadata);
    queue.push(evt);
    log('queued', eventType, evt);
    if (queue.length >= config.batchSize) flush();
  }

  function flush(useBeacon) {
    if (queue.length === 0) return;
    var batch = queue.splice(0, queue.length);
    var payload = JSON.stringify(batch.length === 1 ? batch[0] : batch);

    if (useBeacon && navigator.sendBeacon) {
      var blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(config.apiUrl, blob);
      log('flushed via beacon', batch.length, 'events');
      return;
    }

    fetch(config.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    })
      .then(function () {
        log('flushed', batch.length, 'events');
      })
      .catch(function (err) {
        log('flush failed, re-queueing', err);
        queue = batch.concat(queue);
      });
  }

  // ---------------------------------------------------------------------
  // Collectors
  // ---------------------------------------------------------------------

  function trackPageView() {
    pageEnteredAt = Date.now();
    maxScrollDepth = 0;
    scrollMilestonesFired = {};
    track('page_view', getDeviceInfo());
  }

  function trackPageLeave() {
    var timeOnPage = pageEnteredAt ? Math.round((Date.now() - pageEnteredAt) / 1000) : 0;
    track('page_leave', { timeOnPageSeconds: timeOnPage, maxScrollDepth: maxScrollDepth });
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
        var text = (target.textContent || '').trim().slice(0, 80);

        var metadata = {
          x: e.pageX,
          y: e.pageY,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          tagName: target.tagName ? target.tagName.toLowerCase() : '',
          selector: buildSelector(target),
          text: text,
        };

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
    // some browsers fire beforeunload more reliably than pagehide
    window.addEventListener('beforeunload', function () {
      flush(true);
    });
  }

  function attachSpaNavigationTracking() {
    var fire = function () {
      trackPageView();
    };
    var wrap = function (type) {
      var original = history[type];
      return function () {
        var result = original.apply(this, arguments);
        window.dispatchEvent(new Event('trail:locationchange'));
        return result;
      };
    };
    history.pushState = wrap('pushState');
    history.replaceState = wrap('replaceState');
    window.addEventListener('popstate', fire);
    window.addEventListener('trail:locationchange', fire);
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

      config = Object.assign({}, DEFAULTS, userConfig);

      getOrCreateUserId();
      var session = getOrCreateSessionId();

      if (session.isNewSession) {
        track('session_start', Object.assign({ referrer: document.referrer || undefined, utm: getUtmParams() }, getDeviceInfo()));
      }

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
      flush(false);
    },
  };

  window.Analytics = Analytics;
})(window, document);

/*!
 * error-reporter.js — 3D 월드 실시간 오류 수집기 (7개 3D 월드 공용 · 경량 · 0원)
 *
 * 기존 4대 사이트(영고·말문클릭·플레이온·배틀링고)의 errorReporter.js 와 같은 Firestore
 * `runtime_errors` 컬렉션에 '똑같은 필드 형식'으로 보냅니다. (playon-academy · REST API · 익명 세션)
 *   site · site_label · route · message · stack_top · source · ts · ua · status:'new'
 *
 * 가볍게 하는 일
 *   · window 'error' + 'unhandledrejection' 두 가지만 후킹 (기존 게임·카메라·UI·번역 코드는 그대로)
 *   · Three.js 앱이 직접 부른 오류(예: WebGL 화면 생성 실패)도 window.BMNErrorReporter.report(...) 로 보낼 수 있음
 *
 * 안전장치 (스팸·요금 0원)
 *   · localhost · 127.0.0.1 · *.local · file: 에서는 전송하지 않음 (개발 중 소음 0)
 *   · 같은 오류(같은 화면 주소 + 같은 메시지)는 한 세션에 딱 1번 (sessionStorage 중복 차단)
 *   · 한 세션(sessionStorage)에서 자동 전송은 최대 5건까지만
 *   · Firebase SDK 없이 REST 1회 호출 · 실패해도 페이지에는 아무 영향 없음
 *   · Firestore/인증 자체의 네트워크 실패 · 교차 출처 "Script error." · 무해한 푸시 경고는 보내지 않음
 *   · 12/19 대회 문서(6b1656b5a577e5fc7dee2f4e) 등 서비스 데이터는 읽지도 쓰지도 않음
 *
 * 사용법 (index.html)
 *   <script defer src="./js/core/error-reporter.js?v=..." data-bmn-site="playon3d" data-bmn-label="PLAY ON 3D"></script>
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__bmn3dErrorReporter) return;

  var FB = {
    projectId: 'playon-academy',
    apiKey: 'AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ'
  };
  var SITE_LABELS = {
    playon3d: 'PLAY ON 3D',
    malmun3d: '말문클릭 3D',
    younggo3d: '영고 3D 방탈출',
    hangyeore3d: '한겨레 3D 반탈출',
    uyf3d: '의왕시청소년수련관 3D',
    'dokdo-exhibit3d': '독도 3D 전시관',
    animalhunter3d: '🐾 AI 동물 헌터 3D',
    reallife3d: '🏙️ 리얼 라이프 3D 마을',
    aidrive3d: '🚗 AI 드라이브 · 내비게이션 3D'
  };
  var PATH_SITES = {
    'playon-3d': 'playon3d',
    'malmun-3d-town': 'malmun3d',
    'younggo-3d-escape': 'younggo3d',
    'hangyeore-3d-school': 'hangyeore3d',
    'uyf-3d-center': 'uyf3d',
    'dokdo-uiwang-exhibit-3d': 'dokdo-exhibit3d',
    'animal-hunter-3d': 'animalhunter3d',
    'real-life-3d-town': 'reallife3d',
    'ai-drive-3d': 'aidrive3d'
  };
  var MAX_PER_SESSION = 5;
  var TOKEN_KEY = 'bmn_error_token_v1';
  var SENT_PREFIX = 'bmn_3d_err_sent_v1:';
  var NOISE = /firestore|identitytoolkit|net::ERR|Failed to load resource/i;
  var HARMLESS = /Messaging:\s*This browser doesn't support the API's required|messaging\/unsupported-browser|messaging\/indexeddb-unsupported|Service workers are not supported|Notification is not defined|push service error/i;
  var CROSS_ORIGIN = /^Script error\.?$/;

  function readConfig() {
    var s = document.currentScript;
    if (!s) {
      var all = document.querySelectorAll('script[data-bmn-site]');
      if (all.length) s = all[all.length - 1];
    }
    var site = (s && s.getAttribute && s.getAttribute('data-bmn-site')) || window.__BMN_ERROR_SITE__ || '';
    var label = (s && s.getAttribute && s.getAttribute('data-bmn-label')) || window.__BMN_ERROR_LABEL__ || '';
    site = String(site || '').trim();
    label = String(label || '').trim();
    if (!site) {
      try {
        var seg = String(location.pathname || '').split('/').filter(Boolean)[0] || '';
        site = PATH_SITES[seg] || '';
      } catch (e) { /* noop */ }
    }
    if (!site) return null;
    return { site: site, label: label || SITE_LABELS[site] || site };
  }

  var conf = readConfig();
  if (!conf) return;
  var site = conf.site;
  var siteLabel = conf.label;

  var tokenCache = '';
  var tokenExpiry = 0;
  var memSent = [];

  function isLocal() {
    try {
      if (location.protocol === 'file:') return true;
      var h = location.hostname || '';
      return h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '' || /\.local$/i.test(h);
    } catch (e) {
      return true;
    }
  }

  function routeOf() {
    try {
      return (location.pathname + location.search + location.hash).slice(0, 300);
    } catch (e) {
      return '';
    }
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function stackTop(stack) {
    var lines = String(stack || '').split('\n');
    for (var i = 0; i < lines.length; i += 1) {
      if (/at\s|@/.test(lines[i]) && !/error-reporter/.test(lines[i])) return lines[i].trim().slice(0, 200);
    }
    return '';
  }

  function fingerprint(msg) {
    return routeOf() + '|' + String(msg || '').slice(0, 240);
  }

  function loadSent() {
    try {
      var arr = JSON.parse(sessionStorage.getItem(SENT_PREFIX + site) || '[]');
      if (Array.isArray(arr)) return arr.slice(0, MAX_PER_SESSION);
    } catch (e) { /* sessionStorage 차단 환경 */ }
    return memSent.slice();
  }

  function saveSent(arr) {
    memSent = arr.slice(0, MAX_PER_SESSION);
    try {
      sessionStorage.setItem(SENT_PREFIX + site, JSON.stringify(memSent));
    } catch (e) { /* noop */ }
  }

  function getIdToken() {
    if (tokenCache && Date.now() < tokenExpiry) return Promise.resolve(tokenCache);
    try {
      var saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
      if (saved && saved.token && Date.now() < saved.exp) {
        tokenCache = saved.token;
        tokenExpiry = saved.exp;
        return Promise.resolve(tokenCache);
      }
    } catch (e) { /* noop */ }
    return fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + FB.apiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true })
    }).then(function (res) {
      return res && res.ok ? res.json() : null;
    }).then(function (json) {
      var token = (json && json.idToken) || '';
      if (token) {
        tokenCache = token;
        tokenExpiry = Date.now() + 50 * 60 * 1000;
        try {
          sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: token, exp: tokenExpiry }));
        } catch (e) { /* noop */ }
      }
      return token;
    }).catch(function () { return ''; });
  }

  function toFields(obj) {
    var fields = {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var v = obj[k];
      if (v == null || v === '') continue;
      if (k === 'ts' || k === 'created_at') fields[k] = { timestampValue: String(v) };
      else fields[k] = { stringValue: String(v).slice(0, 4000) };
    }
    return fields;
  }

  function writeDoc(collection, data) {
    return getIdToken().then(function (token) {
      if (!token) return { ok: false, error: 'no-session' };
      var url = 'https://firestore.googleapis.com/v1/projects/' + FB.projectId + '/databases/(default)/documents/' + collection + '?key=' + FB.apiKey;
      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ fields: toFields(data) }),
        keepalive: true
      }).then(function (res) {
        if (res && res.ok) {
          return res.json().catch(function () { return {}; }).then(function (json) {
            return { ok: true, id: String((json && json.name) || '').split('/').pop() };
          });
        }
        if (res && (res.status === 401 || res.status === 403)) {
          tokenCache = '';
          tokenExpiry = 0;
          try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* noop */ }
        }
        var status = res ? res.status : 0;
        return res ? res.text().catch(function () { return ''; }).then(function (b) {
          return { ok: false, error: status + ' ' + String(b || '').slice(0, 120) };
        }) : { ok: false, error: 'network' };
      }).catch(function () { return { ok: false, error: 'network' }; });
    }).catch(function () { return { ok: false, error: 'network' }; });
  }

  /** 런타임 오류 1건 기록 — 기존 4대 사이트와 똑같은 runtime_errors 필드 형식 */
  function reportRuntimeError(message, stack, source) {
    try {
      if (isLocal()) return Promise.resolve({ ok: false, skipped: 'local' });
      var msg = String(message || '').slice(0, 800);
      if (!msg) return Promise.resolve({ ok: false, skipped: 'empty' });
      var st = String(stack || '');
      if (CROSS_ORIGIN.test(msg.trim()) && !st.trim()) return Promise.resolve({ ok: false, skipped: 'cross-origin' });
      if (NOISE.test(msg) || HARMLESS.test(msg)) return Promise.resolve({ ok: false, skipped: 'noise' });
      var fp = fingerprint(msg);
      var sent = loadSent();
      if (sent.indexOf(fp) !== -1) return Promise.resolve({ ok: false, skipped: 'duplicate' });
      if (sent.length >= MAX_PER_SESSION) return Promise.resolve({ ok: false, skipped: 'limit' });
      sent.push(fp);
      saveSent(sent);
      return writeDoc('runtime_errors', {
        site: site,
        site_label: siteLabel,
        route: routeOf(),
        message: msg,
        stack_top: stackTop(st),
        source: source || 'auto',
        ts: nowIso(),
        ua: String(navigator.userAgent || '').slice(0, 300),
        status: 'new'
      });
    } catch (e) {
      return Promise.resolve({ ok: false, error: String((e && e.message) || e) });
    }
  }

  window.addEventListener('error', function (event) {
    try {
      var msg = '';
      if (event && event.message) msg = event.message;
      else if (event && event.target && (event.target.src || event.target.href)) msg = 'resource load failed: ' + (event.target.src || event.target.href);
      if (!msg) return;
      if (NOISE.test(String(msg))) return;
      var stack = (event && event.error && event.error.stack) || '';
      reportRuntimeError(msg, stack, 'auto');
    } catch (e) { /* noop */ }
  });

  window.addEventListener('unhandledrejection', function (event) {
    try {
      var reason = event && event.reason;
      var msg = typeof reason === 'string' ? reason : ((reason && reason.message) || String(reason || ''));
      if (!msg) msg = 'unhandledrejection';
      if (NOISE.test(String(msg)) || /AbortError/i.test(String(msg))) return;
      reportRuntimeError(msg, (reason && reason.stack) || '', 'promise');
    } catch (e) { /* noop */ }
  });

  var api = {
    site: site,
    site_label: siteLabel,
    maxPerSession: MAX_PER_SESSION,
    isLocal: isLocal,
    report: function (message, stack, source) { return reportRuntimeError(message, stack, source || 'manual'); },
    reportRuntimeError: function (opts) {
      opts = opts || {};
      return reportRuntimeError(opts.message, opts.stack, opts.source || 'manual');
    },
    status: function () {
      var sent = loadSent();
      return { site: site, site_label: siteLabel, sent: sent.length, limit: MAX_PER_SESSION, local: isLocal() };
    }
  };
  window.BMNErrorReporter = api;
  window.bmnReportError = function (message) { return reportRuntimeError(message, '', 'manual'); };
  window.__bmn3dErrorReporter = api;
})();

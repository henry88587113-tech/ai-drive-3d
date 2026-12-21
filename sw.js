// 🚗 AI 드라이브 · 내비게이션 3D — 서비스 워커 (network-first: 항상 최신 배포를 먼저 받고, 오프라인이면 캐시!)
// GitHub Pages 하위 경로(/ai-drive-3d/)에서도 스코프가 정확히 맞도록 모든 경로를 상대 경로로 씁니다.
const VERSION = 'ad3d-v3-2026-12-21-muse1';
const CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/core/i18n.js',
  './js/data/i18n-dict.js',
  './js/core/pwa.js',
  './js/core/webgl-fallback.js',
  './js/core/error-reporter.js',
  './js/vendor/three.module.min.js',
  './js/vendor/xlsx.full.min.js',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(CORE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 음성 서버(외부)는 캐시하지 않음
  // network-first: 네트워크에서 최신 파일을 먼저 받아 캐시에 저장하고, 실패(오프라인)하면 캐시에서 꺼내요.
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});

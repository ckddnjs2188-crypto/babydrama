// 오프라인용 서비스 워커 — 공개용 묶음(mode: static)에서만 등록한다.
// build_static.py 가 아래 두 값을 채운다.
const VERSION = "8bce335ac6";
const FILES = ["./", "style.css", "app.js", "engine.js", "manifest.webmanifest", "privacy.html", "terms.html", "legal.css", "icons/icon-192.png", "icons/icon-512.png", "icons/share-card.png", "fonts/jua.woff2", "fonts/gowun-dodum.woff2", "fonts/gowun-batang.woff2", "fonts/gowun-batang-bold.woff2", "fonts/OFL.txt", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png", "config.js", "data/library.6c95980893.json", "data/featured.5ac6d77b3a.json"];
const CACHE = "donghwa-" + VERSION;

self.addEventListener("install", (e) => {
  // cache: "reload" — 브라우저에 남은 예전 파일이 아니라 서버의 새 파일로 채운다 (안 하면 새 버전에 옛 화면이 담김, 2026-12-04 발견)
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// 같은 사이트 파일만: 캐시 먼저, 없으면 받아서 캐시 (글꼴도 사이트 안 fonts/, 2026-12-11)
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: same }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => (req.mode === "navigate" ? caches.match("./") : Response.error())))
  );
});

/* =========================================================
   정호엄마 레시피 — 서비스 워커 (2026-12-06)
   캐시를 만들지 않는 패스스루: 항상 네트워크의 최신 파일을 쓴다.
   새 워커는 waiting 으로 남고, 화면의 [🆕 지금 업데이트] 가
   SKIP_WAITING 을 보낼 때만 넘겨받는다(자동 새로고침 없음).
   ========================================================= */
const VERSION = "20261206b";

self.addEventListener("install", function () {});

self.addEventListener("message", function (event) {
  var data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "GET_VERSION" && event.source && event.source.postMessage) {
    event.source.postMessage({ type: "VERSION", version: VERSION });
  }
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;               /* Firebase 쓰기(POST/PUT)는 건드리지 않는다 */
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; /* Firebase·글꼴 CDN 은 브라우저에 맡긴다 */
  event.respondWith(fetch(req, { cache: "no-store" }));
});

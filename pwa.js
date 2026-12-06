/* =====================================================================
   pwa.js — 홈 화면 설치 + 새 버전 알림 (정호엄마 레시피, 2026-12-06)
   · 설치: beforeinstallprompt 를 잡아 [📲 설치] 한 번으로 설치 창을 띄운다
   · 버전: index.html 의 RC_APP_VERSION ↔ version.json 이 다르면 위쪽 배너
           [🆕 지금 업데이트] 로 새로고침 (자동 새로고침은 하지 않는다)
   ===================================================================== */
(function () {
  "use strict";
  var PAGE_VERSION = window.RC_APP_VERSION || "";
  var BIP = window.__RC_BIP__ || null;
  var reg = null;

  function show(el, on) { if (el) el.hidden = !on; }

  function installChip() {
    var btn = document.getElementById("btnInstall");
    if (!btn) return;
    var standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (standalone) { show(btn, false); return; }
    show(btn, true);
    btn.onclick = function () {
      var e = window.__RC_BIP__ || BIP;
      if (e && e.prompt) {
        e.prompt();
        e.userChoice && e.userChoice.then(function () { show(btn, false); });
        return;
      }
      var ua = navigator.userAgent;
      var msg = /KAKAOTALK|NAVER\(|Instagram|FBAN|Line\//i.test(ua)
        ? "카톡·네이버 앱 안에서는 설치가 안 됩니다. 오른쪽 위 ⋮ → ‘다른 브라우저로 열기’ 후 다시 눌러 주세요."
        : (/iPhone|iPad/i.test(ua)
          ? "아이폰은 Safari 아래 공유 버튼 → ‘홈 화면에 추가’를 누르면 설치됩니다."
          : "크롬 오른쪽 위 ⋮ → ‘앱 설치’(또는 ‘홈 화면에 추가’)를 누르면 됩니다.");
      if (window.RC_TOAST) window.RC_TOAST(msg); else alert(msg);
    };
  }

  function banner() {
    var old = document.getElementById("updBanner");
    if (old) old.remove();
    var div = document.createElement("div");
    div.id = "updBanner";
    div.className = "upd";
    div.innerHTML = '<span>🆕 새 버전이 있습니다</span><button type="button">지금 업데이트</button>';
    div.querySelector("button").onclick = function () {
      try {
        if (reg && reg.waiting && reg.waiting.postMessage) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      } catch (e) {}
      setTimeout(function () { location.reload(); }, 250);
    };
    document.body.appendChild(div);
  }

  function checkVersion() {
    if (!PAGE_VERSION) return;
    fetch("version.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (j && j.version && j.version !== PAGE_VERSION) banner();
      })
      .catch(function () {});
  }

  function start() {
    installChip();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).then(function (r) {
        reg = r;
        if (r.waiting && navigator.serviceWorker.controller) banner();
        r.addEventListener("updatefound", function () {
          var nw = r.installing;
          if (!nw) return;
          nw.addEventListener("statechange", function () {
            if (nw.state === "installed" && navigator.serviceWorker.controller) banner();
          });
        });
      }).catch(function () {});
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (window.__RC_RELOADED__) return;
        window.__RC_RELOADED__ = true;
      });
    }
    /* beforeinstallprompt 가 늦게 와도 버튼이 살아나도록 */
    window.addEventListener("beforeinstallprompt", function () {
      var btn = document.getElementById("btnInstall");
      if (btn) show(btn, true);
    });
    window.addEventListener("appinstalled", function () {
      var btn = document.getElementById("btnInstall");
      if (btn) show(btn, false);
    });
    checkVersion();
    setInterval(checkVersion, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") checkVersion();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

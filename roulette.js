"use strict";
/* =====================================================================
   🎯 먹고싶은 음식 당첨 돌림판 — roulette.js (2026-12-12)
   · 분류 칩으로 후보를 고르고, [돌림판] / [다트 던지기] 두 방식으로 뽑는다
   · 당첨은 오른쪽 1~5번 목록(localStorage)에 차례로 쌓이고,
     하단 ‘과거 당첨 레시피’ 순위는 Firebase
     /board/recipes_v1_kyle/roulette_counts/{recipeId} 의 누적 횟수로 만든다
   · ?mode=view / ?share=1 (조회 전용) 에서는 Firebase 쓰기 없이 로컬만 센다
   app.js 의 S(window.RC_APP.S) 를 읽어 레시피 목록을 가져다 쓴다.
   ===================================================================== */
var RC_ROULETTE = (function () {

  var C = window.RC_CORE;
  var PATH = "board/recipes_v1_kyle";
  var PK = "rc_roulette_picks_v1";    /* 당첨 메뉴 1~5번 */
  var CK = "rc_roulette_counts_v1";   /* 조회 전용·오프라인용 로컬 횟수 */
  var MAXP = 5;
  var VIEW_ONLY = /[?&](?:mode=view|share=1)(?:[=&]|$)/.test(location.search);

  var R = {
    init: false, mode: "wheel", sel: {},
    angle: 0, spinning: false, darting: false,
    picks: [], counts: {}, local: {}, lastId: null,
    sub: false, cand: []
  };

  /* 슬라이스 색 — 민트 바탕에 따뜻한 종이색을 섞는다 */
  var FILLS = ["#e3f7ee", "#fff2da", "#fde9ef", "#e7f0ff", "#eef8e0", "#f4ecff", "#e6f7fa", "#fdf0e3"];
  var HILITE = "#ffd166";

  function $(id) { return document.getElementById(id); }
  function appS() { return (window.RC_APP && window.RC_APP.S) || null; }
  function toast(m) { if (window.RC_TOAST) window.RC_TOAST(m); }
  function num(v) { var n = +v; return isFinite(n) ? n : 0; }
  function f1(v) { return Math.round(v * 10) / 10; }

  /* ================= 저장 ================= */
  function loadLocal() {
    try { var a = JSON.parse(localStorage.getItem(PK) || "[]"); if (Array.isArray(a)) R.picks = a.slice(0, MAXP); } catch (e) {}
    try {
      var c = JSON.parse(localStorage.getItem(CK) || "{}");
      if (c && typeof c === "object") R.local = c;
    } catch (e) {}
  }
  function savePicks() {
    try { localStorage.setItem(PK, JSON.stringify(R.picks.slice(0, MAXP))); } catch (e) {}
  }
  function saveLocal() {
    try { localStorage.setItem(CK, JSON.stringify(R.local)); } catch (e) {}
  }

  /* ================= 자료 ================= */
  function allDocs(S) {
    var out = [];
    Object.keys((S && S.recipes) || {}).forEach(function (id) {
      var r = S.recipes[id];
      if (!r || !r.current || !r.current.doc) return;
      var d = C.normDoc(r.current.doc);
      d.id = id;
      d.title = String(d.title || id);
      out.push(d);
    });
    out.sort(function (a, b) { return a.title.localeCompare(b.title, "ko"); });
    return out;
  }

  function catsOf(list) {
    var nset = {}, kset = {};
    list.forEach(function (d) {
      if (d.nation) nset[d.nation] = 1;
      if (d.kind) kset[d.kind] = 1;
    });
    var n = C.NATIONS.filter(function (v) { return v !== "전체" && nset[v]; });
    var k = C.KINDS.filter(function (v) { return v !== "전체" && kset[v]; });
    return { n: n, k: k };
  }

  function candidates(list) {
    var keys = Object.keys(R.sel).filter(function (k) { return R.sel[k]; });
    if (!keys.length) return list.slice();
    return list.filter(function (d) {
      return keys.indexOf("N:" + d.nation) >= 0 || keys.indexOf("K:" + d.kind) >= 0;
    });
  }

  /* ================= 몫 계산 ================= */
  function sliceIndexAt(angleDeg, n) {
    /* 12시 포인터 — 슬라이스 0 은 12시에서 시작, 회전은 시계방향(양수) */
    var step = 360 / n;
    var phi = ((-angleDeg) % 360 + 360) % 360;
    return Math.min(n - 1, Math.floor(phi / step));
  }

  function polar(cx, cy, r, deg) {
    var a = deg * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  function arcPath(cx, cy, r, a0, a1) {
    var p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1);
    var large = (a1 - a0) > 180 ? 1 : 0;
    return "M" + cx + " " + cy + " L" + f1(p0[0]) + " " + f1(p0[1]) +
      " A" + r + " " + r + " 0 " + large + " 1 " + f1(p1[0]) + " " + f1(p1[1]) + " Z";
  }

  function fitLabel(t, fs, avail) {
    t = String(t || "");
    var max = Math.max(2, Math.floor(avail / (fs * 0.96)));
    return t.length > max ? t.slice(0, Math.max(2, max - 1)) + "…" : t;
  }

  function svgWheel(list, winId, rings) {
    var n = list.length;
    var cx = 200, cy = 200, RAD = 194;
    var step = 360 / n;
    var out = [];
    out.push('<svg class="wsvg" viewBox="0 0 400 400" role="img" aria-label="음식 돌림판">');
    out.push('<circle cx="200" cy="200" r="199" fill="#0d5446"/>');
    if (n === 1) {
      out.push('<circle cx="200" cy="200" r="' + RAD + '" fill="' + (winId === list[0].id ? HILITE : FILLS[0]) + '" stroke="#fff" stroke-width="1.4"/>');
    } else {
      for (var i = 0; i < n; i++) {
        var a0 = -90 + i * step, a1 = a0 + step;
        var win = winId && list[i].id === winId;
        out.push('<path d="' + arcPath(cx, cy, RAD, a0, a1) + '" fill="' + (win ? HILITE : FILLS[i % FILLS.length]) +
          '" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/>');
      }
    }
    /* 이름 — 바퀴 중심에서 바깥으로 읽히게 (왼쪽 반은 뒤집어 세운다) */
    var fs = n <= 5 ? 15 : n <= 8 ? 13.5 : n <= 12 ? 12 : n <= 18 ? 10.8 : n <= 26 ? 9.9 : 9.0;
    var avail = 128;
    var mid = 0.62 * RAD;
    if (n === 1) {   /* 한 조각뿐일 때는 가로로 크게 */
      out.push('<text x="200" y="300" text-anchor="middle" dominant-baseline="middle" font-size="16" font-weight="800"' +
        ' fill="' + (winId ? "#7a4a00" : "#20323a") + '" style="pointer-events:none">' +
        C.esc(fitLabel(list[0].title, 16, 200)) + "</text>");
    }
    for (var j = 0; j < n && n > 1; j++) {
      var m = -90 + (j + 0.5) * step;
      var mm = ((m % 360) + 360) % 360;
      var right = mm < 90 || mm > 270;
      var rot = right ? m : m + 180;
      var p = polar(cx, cy, mid, m);
      var win2 = winId && list[j].id === winId;
      out.push('<text x="' + f1(p[0]) + '" y="' + f1(p[1]) + '" transform="rotate(' + f1(rot) + ' ' + f1(p[0]) + ' ' + f1(p[1]) + ')"' +
        ' text-anchor="middle" dominant-baseline="middle" font-size="' + fs + '" font-weight="' + (win2 ? 900 : 700) +
        '" fill="' + (win2 ? "#7a4a00" : "#20323a") + '" style="pointer-events:none">' +
        C.esc(fitLabel(list[j].title, fs, avail)) + "</text>");
    }
    /* 다트 모드 — 과녁 링 */
    if (rings) {
      out.push('<g fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.4">' +
        '<circle cx="200" cy="200" r="' + (RAD * 0.78) + '" stroke-dasharray="4 6"/>' +
        '<circle cx="200" cy="200" r="' + (RAD * 0.55) + '" stroke-dasharray="4 6"/>' +
        '<circle cx="200" cy="200" r="' + (RAD * 0.30) + '"/>' +
        "</g>");
    }
    out.push('<circle cx="200" cy="200" r="20" fill="#fff" stroke="#d3ece3" stroke-width="2"/>');
    out.push('<circle cx="200" cy="200" r="6" fill="#12b886"/>');
    out.push("</svg>");
    return out.join("");
  }

  /* ================= 화면 ================= */
  function buildChips(S) {
    var list = allDocs(S);
    var g = catsOf(list);
    var box = $("roulChips");
    if (!box) return;
    var any = Object.keys(R.sel).filter(function (k) { return R.sel[k]; }).length > 0;
    var html = '<button class="fchip rall' + (any ? "" : " on") + '" data-cat="">전체 <b>' + list.length + "</b></button>";
    g.n.forEach(function (v) {
      var k = "N:" + v;
      html += '<button class="fchip' + (R.sel[k] ? " on" : "") + '" data-cat="' + C.esc(k) + '">' + C.esc(v) + "</button>";
    });
    if (g.n.length && g.k.length) html += '<span class="rdiv" aria-hidden="true"></span>';
    g.k.forEach(function (v) {
      var k = "K:" + v;
      html += '<button class="fchip' + (R.sel[k] ? " on" : "") + '" data-cat="' + C.esc(k) + '">' + C.esc(v) + "</button>";
    });
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll("[data-cat]"), function (b) {
      b.onclick = function () {
        if (R.spinning || R.darting) return;
        var k = b.getAttribute("data-cat");
        if (!k) { R.sel = {}; }
        else if (R.sel[k]) { delete R.sel[k]; }
        else { R.sel[k] = true; }
        R.lastId = null;
        render();
      };
    });
  }

  function buildWheel(list, winId) {
    var stage = $("wheelStage");
    if (!stage) return;
    var spin = $("wheelSpin");
    var rings = R.mode === "dart";
    if (!list.length) {
      spin.innerHTML = '<div class="wempty"><span>🍽️</span>선택한 분류에 레시피가 없어요.<br>다른 분류를 골라 주세요.</div>';
      stage.classList.add("empty");
      return;
    }
    stage.classList.remove("empty");
    spin.innerHTML = svgWheel(list, winId, rings);
  }

  function renderPicks(S) {
    var ol = $("roulPicks");
    if (!ol) return;
    var rows = [];
    for (var i = 0; i < MAXP; i++) {
      var p = R.picks[i];
      if (p && p.id) {
        var alive = S && S.recipes && S.recipes[p.id];
        var t = (alive && alive.current && alive.current.doc && alive.current.doc.title) || p.title || p.id;
        rows.push('<li class="' + (i === 0 ? "cur" : "") + '" data-id="' + C.esc(p.id) + '" role="button" tabindex="0">' +
          '<span class="no">' + (i + 1) + '</span><span class="nm">' + C.esc(t) + '</span><span class="arw">›</span></li>');
      } else {
        rows.push('<li class="blank"><span class="no">' + (i + 1) + '</span><span class="nm mut">—</span></li>');
      }
    }
    ol.innerHTML = rows.join("");
    Array.prototype.forEach.call(ol.querySelectorAll("li[data-id]"), function (li) {
      var go1 = function () { openDetail(li.getAttribute("data-id")); };
      li.onclick = go1;
      li.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go1(); } };
    });
  }

  function mergedCounts() {
    var m = {};
    Object.keys(R.counts || {}).forEach(function (id) { m[id] = num(R.counts[id]); });
    Object.keys(R.local || {}).forEach(function (id) { m[id] = num(m[id]) + num(R.local[id]); });
    return m;
  }

  function renderRank(S) {
    var box = $("roulRank");
    if (!box) return;
    var m = mergedCounts();
    var ids = Object.keys(m).filter(function (id) { return m[id] > 0 && S && S.recipes && S.recipes[id]; });
    if (!ids.length) {
      box.innerHTML = '<p class="rnone">아직 뽑은 기록이 없어요. 위에서 <b>돌려!</b>를 눌러 첫 당첨을 만들어 보세요.</p>';
      return;
    }
    ids.sort(function (a, b) {
      return (m[b] - m[a]) || String(titleOf(S, a)).localeCompare(String(titleOf(S, b)), "ko");
    });
    var top = ids.slice(0, 10);
    var total = ids.reduce(function (s, id) { return s + m[id]; }, 0);
    var html = top.map(function (id, i) {
      var cls = i === 0 ? "g1" : i === 1 ? "g2" : i === 2 ? "g3" : "";
      return '<div class="rankrow" data-id="' + C.esc(id) + '" role="button" tabindex="0">' +
        '<span class="rk ' + cls + '">' + (i + 1) + "등</span>" +
        '<span class="nm">' + C.esc(titleOf(S, id)) + "</span>" +
        '<span class="ct">' + m[id] + "회</span></div>";
    }).join("");
    if (ids.length > top.length) html += '<p class="rmore">외 ' + (ids.length - top.length) + "종 · 총 " + total + "번 뽑았어요</p>";
    else if (ids.length) html += '<p class="rmore">총 ' + total + "번 뽑았어요</p>";
    box.innerHTML = html;
    Array.prototype.forEach.call(box.querySelectorAll("[data-id]"), function (r) {
      var go1 = function () { openDetail(r.getAttribute("data-id")); };
      r.onclick = go1;
      r.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go1(); } };
    });
  }

  function titleOf(S, id) {
    var r = S && S.recipes && S.recipes[id];
    return (r && r.current && r.current.doc && r.current.doc.title) || id;
  }

  function openDetail(id) {
    if (!id) return;
    var S = appS();
    if (S) S.backTo = "#/roulette";
    location.hash = "#/r/" + encodeURIComponent(id);
  }

  function updateCount(list, S) {
    var el = $("roulCount");
    if (!el) return;
    var total = S ? Object.keys(S.recipes || {}).length : 0;
    if (!list.length) el.innerHTML = "<b>0</b>개 · 조건을 바꿔 보세요";
    else el.innerHTML = "후보 <b>" + list.length + "</b>개" + (list.length < total ? " · 전체 " + total + "장" : "");
  }

  function setMode(m) {
    if (R.spinning || R.darting || R.mode === m) return;
    R.mode = m;
    var stage = $("wheelStage");
    if (stage) stage.classList.toggle("dartmode", m === "dart");
    Array.prototype.forEach.call(($("roulModes") || { children: [] }).children, function (b) {
      b.classList.toggle("on", b.getAttribute("data-mode") === m);
    });
    var spin = $("wheelSpin");
    if (spin) {
      spin.style.transition = "transform .35s ease";
      spin.style.transform = "rotate(0deg)";
      R.angle = 0;
      setTimeout(function () { if (spin) spin.style.transition = ""; }, 380);
    }
    R.lastId = null;
    clearDart();
    buildWheel(R.cand, null);
    setGoLabel();
    var res = $("roulResult");
    if (res) { res.hidden = true; res.innerHTML = ""; }
  }

  function setGoLabel() {
    var b = $("roulGo");
    if (!b) return;
    b.textContent = R.mode === "dart" ? "🏹 다트 던지기!" : "돌려!";
    b.disabled = !R.cand.length;
  }

  function clearDart() {
    var d = $("dartLayer");
    if (d) d.innerHTML = "";
  }

  function showResult(title, extra) {
    var res = $("roulResult");
    if (!res) return;
    res.hidden = false;
    res.innerHTML = "🎉 <b>당첨!</b>" + (extra ? '<span class="ex">' + C.esc(extra) + "</span>" : "") +
      '<span class="t">' + C.esc(title) + "</span>";
  }

  /* ================= 뽑기 ================= */
  function pushPick(id, title) {
    R.picks.unshift({ id: id, title: title, at: Date.now() });
    R.picks = R.picks.slice(0, MAXP);
    savePicks();
  }

  function bump(id) {
    if (!id) return;
    if (VIEW_ONLY) {
      R.local[id] = num(R.local[id]) + 1;
      saveLocal();
      return;
    }
    var S = appS();
    if (!S || !S.db || S.demo) {   /* 오프라인 — 이 기기에만 센다 */
      R.local[id] = num(R.local[id]) + 1;
      saveLocal();
      return;
    }
    S.db.ref(PATH + "/roulette_counts/" + id).transaction(function (cur) {
      return Math.max(0, num(cur)) + 1;
    }, function (err, committed) {
      if (err || !committed) {
        R.local[id] = num(R.local[id]) + 1;
        saveLocal();
        renderRank(S);
      }
    });
  }

  function finish(id, title, note) {
    R.lastId = id;
    pushPick(id, title);
    bump(id);
    buildWheel(R.cand, id);
    showResult(title, note);
    var S = appS();
    renderPicks(S);
    renderRank(S);
    setGoLabel();
  }

  function spinWheel() {
    var list = R.cand;
    if (!list.length || R.spinning) return;
    var n = list.length;
    var step = 360 / n;
    var i = Math.floor(Math.random() * n);
    var jit = (Math.random() * 0.66 - 0.33) * step;
    var desired = -(i + 0.5) * step + jit;
    var cur = R.angle;
    var delta = ((desired - cur) % 360 + 360) % 360;
    var turns = 4 + Math.floor(Math.random() * 3);
    var target = cur + turns * 360 + delta;

    R.spinning = true;
    R.lastId = null;
    clearDart();
    var res = $("roulResult"); if (res) { res.hidden = true; res.innerHTML = ""; }
    buildWheel(list, null);
    var spin = $("wheelSpin");
    var btn = $("roulGo");
    if (btn) btn.disabled = true;

    /* 첫 프레임에 현재 각도를 확정한 뒤 목표 각도로 넘긴다 */
    if (spin) {
      spin.style.transition = "none";
      spin.style.transform = "rotate(" + cur + "deg)";
      void spin.offsetWidth;
      spin.style.transition = "transform 4.3s cubic-bezier(.17,.8,.09,1)";
      spin.style.transform = "rotate(" + target + "deg)";
    }
    R.angle = target;

    var done = false;
    var end = function () {
      if (done) return;
      done = true;
      var w = sliceIndexAt(target, n);
      var d = list[w];
      R.spinning = false;
      finish(d.id, d.title, "");
    };
    if (spin) {
      spin.addEventListener("transitionend", function te(e) {
        if (e.propertyName !== "transform") return;
        spin.removeEventListener("transitionend", te);
        end();
      });
    }
    setTimeout(end, 4700);   /* transitionend 가 오지 않는 경우의 안전장치 */
  }

  function dartThrow() {
    var list = R.cand;
    if (!list.length || R.darting) return;
    var n = list.length;
    var step = 360 / n;
    var i = Math.floor(Math.random() * n);
    var jit = (Math.random() * 0.6 - 0.3) * step;
    var m = -90 + (i + 0.5) * step + jit;       /* 과녁 좌표계(회전 없음) */
    var rr = 0.42 + Math.random() * 0.36;       /* 반지름 비율 */
    var p = polar(200, 200, 194 * rr, m);
    var px = p[0] / 400 * 100, py = p[1] / 400 * 100;
    var ang = m + 90;                            /* 다트 꼬리가 바깥으로 */

    R.darting = true;
    R.lastId = null;
    var res = $("roulResult"); if (res) { res.hidden = true; res.innerHTML = ""; }
    buildWheel(list, null);
    var layer = $("dartLayer");
    var btn = $("roulGo");
    if (btn) btn.disabled = true;

    if (layer) {
      layer.innerHTML = '<i class="hitmark" style="left:' + f1(px) + "%;top:" + f1(py) + '%"></i>' +
        '<div class="dart" style="left:' + f1(px) + "%;top:" + f1(py) + "%;transform:rotate(" + f1(ang) + 'deg)">' + dartSvg() + "</div>";
      var el = layer.querySelector(".dart");
      if (el && el.animate) {
        el.animate([
          { transform: "translate(70px,120px) rotate(" + f1(ang) + "deg) scale(1.35)", opacity: 0.45 },
          { transform: "translate(0,0) rotate(" + f1(ang) + "deg) scale(1)", opacity: 1 }
        ], { duration: 620, easing: "cubic-bezier(.3,.85,.35,1)", fill: "backwards" });
      }
    }
    setTimeout(function () {
      R.darting = false;
      var d = list[i];
      finish(d.id, d.title, "");
      var h = layer && layer.querySelector(".hitmark");
      if (h) h.classList.add("on");
    }, 660);
  }

  function dartSvg() {
    return '<svg viewBox="-6 -9 58 18" width="52" height="17" aria-hidden="true">' +
      '<path d="M0 0 L12 -3.4 L12 3.4 Z" fill="#9aa7ae"/>' +
      '<rect x="11" y="-1.9" width="26" height="3.8" rx="1.4" fill="#5c6b73"/>' +
      '<path d="M36 -1.6 L47 -8 L43 -1.2 L53 0 L43 1.2 L47 8 L36 1.6 Z" fill="#c1272d"/>' +
      "</svg>";
  }

  /* ================= Firebase ================= */
  function subscribe() {
    var S = appS();
    if (R.sub || !S || !S.db) return;
    R.sub = true;
    S.db.ref(PATH + "/roulette_counts").on("value", function (snap) {
      R.counts = snap.val() || {};
      renderRank(appS());
    }, function () {});
  }

  /* ================= 바깥에서 부르는 것 ================= */
  function render() {
    var S = appS();
    if (!S) return;
    if (!R.init) {
      R.init = true;
      loadLocal();
      var st = $("wheelStage"); if (st) st.classList.toggle("dartmode", R.mode === "dart");
      bind();
    }
    subscribe();
    if (R.spinning || R.darting) return;
    buildChips(S);
    var list = candidates(allDocs(S));
    R.cand = list;
    var win = null;
    if (R.lastId) {
      for (var i = 0; i < list.length; i++) if (list[i].id === R.lastId) { win = R.lastId; break; }
    }
    buildWheel(list, win);
    updateCount(list, S);
    renderPicks(S);
    renderRank(S);
    setGoLabel();
  }

  function bind() {
    var back = $("btnRoulBack"); if (back) back.onclick = function () { location.hash = "#/"; };
    var modebar = $("roulModes");
    if (modebar) {
      Array.prototype.forEach.call(modebar.querySelectorAll("[data-mode]"), function (b) {
        b.onclick = function () { setMode(b.getAttribute("data-mode")); };
      });
    }
    var go1 = $("roulGo");
    if (go1) go1.onclick = function () { if (R.mode === "dart") dartThrow(); else spinWheel(); };
    /* 과녁을 눌러도 다트가 날아간다 (돌림판 모드에서는 판을 눌러도 돌린다) */
    var tap = $("wheelTap");
    if (tap) tap.onclick = function () { if (R.mode === "dart") dartThrow(); else spinWheel(); };
    var cl = $("roulClear");
    if (cl) cl.onclick = function () {
      if (!R.picks.length) { toast("비울 당첨 메뉴가 없습니다"); return; }
      R.picks = []; savePicks(); renderPicks(appS()); R.lastId = null;
      var res = $("roulResult"); if (res) { res.hidden = true; res.innerHTML = ""; }
      toast("당첨 메뉴를 비웠습니다");
    };
  }

  return { render: render, mode: function () { return R.mode; } };
})();
if (typeof window !== "undefined") window.RC_ROULETTE = RC_ROULETTE;

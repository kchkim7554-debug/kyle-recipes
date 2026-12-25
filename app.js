"use strict";
/* =====================================================================
   🍲 헵번 레시피 — app.js (2026-12-06)
   저장 위치(Firebase RTDB, grandfirst-board 프로젝트):
     /board/recipes_v1_kyle/recipes/{id}
        original {doc, at}      최초 등록 스냅샷 — 화면에서 고치지 않는다
        current  {doc, at, by}  지금 편집본
        history/{h<ms>} {doc, at, savedAt, action}  수정할 때마다 그 전 본
        createdAt, updatedAt
     /board/recipes_v1_kyle/trash/{id} {node, at}   삭제는 휴지통으로(복원 가능)
   · 기본 모드: 조회 + 추가·수정·삭제
   · ?mode=view 또는 ?share=1 : 조회 전용(편집 UI 자체를 그리지 않는다)
   ===================================================================== */
(function () {
  var C = window.RC_CORE;
  var PATH = "board/recipes_v1_kyle";
  var VIEW_ONLY = /[?&](?:mode=view|share=1)(?:[=&]|$)/.test(location.search);
  var FB_CONFIG = {
    apiKey: "AIzaSyDl9QEY_NSwR4CB4ln71m9vfbF9pbbN7uI",
    authDomain: "grandfirst-board.firebaseapp.com",
    databaseURL: "https://grandfirst-board-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "grandfirst-board",
    storageBucket: "grandfirst-board.firebasestorage.app",
    messagingSenderId: "411291957122",
    appId: "1:411291957122:web:7d1f75d58719c447aa019b"
  };

  var S = {
    db: null, connected: false, loaded: false, demo: false,
    recipes: {}, trash: {}, favs: {}, q: "", nation: "전체", kind: "전체",
    curId: null, draft: null, draftId: null, restored: false,
    lb: { items: [], i: 0 }, view: "list", weather: null, rec: null,
    sort: { key: "title", dir: 1 }, shown: 50, listCache: []
  };

  /* ---------- 정렬 (엑셀처럼 머리글을 눌러 오름/내림) ---------- */
  var SORT_KEY = "rc_sort_v2";
  function loadSort() {
    try {
      var raw = localStorage.getItem(SORT_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && (o.key === "title" || o.key === "category" || o.key === "views")) {
        S.sort = { key: o.key, dir: (o.dir === -1 ? -1 : 1) };
      }
    } catch (e) {}
  }
  function saveSort() {
    try { localStorage.setItem(SORT_KEY, JSON.stringify(S.sort)); } catch (e) {}
  }
  function catKey(d) { return String(d.nation || "") + String(d.kind || ""); }
  function sortList(list) {
    var k = S.sort.key, dir = S.sort.dir;
    return list.slice().sort(function (a, b) {
      var r = 0;
      if (k === "views") r = (+a.views || 0) - (+b.views || 0);
      else if (k === "category") r = catKey(a).localeCompare(catKey(b), "ko");
      if (!r) r = String(a.title || "").localeCompare(String(b.title || ""), "ko");
      return r * dir;
    });
  }
  function renderSortHead() {
    var box = $("lsort");
    if (!box) return;
    var cols = [["title", "음식명"], ["category", "분류"], ["views", "조회"]];
    box.innerHTML = cols.map(function (c) {
      var on = S.sort.key === c[0];
      var ar = on ? (S.sort.dir === 1 ? "▲" : "▼") : "↕";
      return '<button type="button" class="sh' + (on ? " on" : "") + '" data-sort="' + c[0] + '">' +
        C.esc(c[1]) + '<span class="ar">' + ar + "</span></button>";
    }).join("");
    Array.prototype.forEach.call(box.querySelectorAll("[data-sort]"), function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-sort");
        if (S.sort.key === k) S.sort.dir = S.sort.dir === 1 ? -1 : 1;
        else S.sort = { key: k, dir: 1 };
        saveSort(); renderSortHead(); renderList();
      };
    });
  }

  function $(id) { return document.getElementById(id); }
  function nowIso() { return new Date().toISOString(); }
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast"); if (!t) return;
    t.textContent = msg; t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("on"); }, 2800);
  }

  /* ================= 데이터 ================= */
  function recipesArray() {
    var out = [];
    Object.keys(S.recipes).forEach(function (id) {
      var r = S.recipes[id]; if (!r || !r.current || !r.current.doc) return;
      var d = C.normDoc(r.current.doc);
      d.id = id; d.updatedAt = r.updatedAt || (r.current.at || 0); d.createdAt = r.createdAt || (r.original && r.original.at) || 0;
      d.views = Math.max(0, +r.views || 0);
      d.lastViewedAt = +r.lastViewedAt || 0;
      d.fav = !!(S.favs && S.favs[id]);
      out.push(d);
    });
    return out;
  }
  function getRecipe(id) { var r = S.recipes[id]; return r ? r : null; }

  /* ================= 조회수 · 즐겨찾기 ================= */
  /* 같은 기기에서 같은 레시피를 30분 안에 다시 열면 한 번만 센다(새로고침 폭증 방지) */
  var VIEW_GAP = 30 * 60 * 1000;
  function viewCount(id) { var r = S.recipes[id]; return Math.max(0, +((r && r.views) || 0)); }
  function isFav(id) { return !!(S.favs && S.favs[id]); }
  function lastViewAt(id) {
    try { return +localStorage.getItem("rc_view_" + id) || 0; } catch (e) { return 0; }
  }
  function markView(id) {
    if (!S.db || S.demo || !id) return;
    var now = Date.now();
    if (now - lastViewAt(id) < VIEW_GAP) return;
    try { localStorage.setItem("rc_view_" + id, String(now)); } catch (e) {}
    var base = PATH + "/recipes/" + id;
    S.db.ref(base + "/views").transaction(function (cur) {
      return Math.max(0, +cur || 0) + 1;
    }, function (err, committed) {
      if (err || !committed) return;
      S.db.ref(base + "/lastViewedAt").set(now).catch(function () {});
    });
  }
  function toggleFav(id) {
    if (VIEW_ONLY || !S.db || S.demo || !id) return;
    var on = isFav(id);
    var ref = PATH + "/favorites/" + id;
    /* 화면부터 바로 바꾸고 Firebase 에 쓴다 */
    if (on) { delete S.favs[id]; } else { S.favs[id] = { at: Date.now(), by: "카일" }; }
    var p = on ? fbRemove(ref) : fbSet(ref, { at: Date.now(), by: "카일" });
    p.then(function (ok) {
      if (ok === false) {
        /* 저장 실패 → 화면을 원래대로 되돌린다 */
        if (on) S.favs[id] = { at: Date.now(), by: "카일" }; else delete S.favs[id];
        if (S.view === "list") renderList(); else updateFavBtn(id);
        return;
      }
      toast(on ? "♡ 즐겨찾기에서 뺐습니다" : "♥ 즐겨찾기에 담았습니다");
    });
    if (S.view === "list") renderList();
    else updateFavBtn(id);
  }
  function updateFavBtn(id) {
    var b = $("btnFav");
    if (!b) return;
    b.style.display = VIEW_ONLY ? "none" : "";
    b.innerHTML = isFav(id) ? "♥ 즐겨찾기" : "♡ 즐겨찾기";
    if (isFav(id)) b.classList.add("favon"); else b.classList.remove("favon");
  }

  /* ================= 오늘 날씨 (Open-Meteo · 파주 금촌) ================= */
  var WX_CACHE = "rc_weather_v1", WX_TTL = 20 * 60 * 1000;
  var WX_URL = "https://api.open-meteo.com/v1/forecast?latitude=37.7412&longitude=126.7580" +
    "&current=temperature_2m,precipitation,weather_code,is_day&timezone=Asia%2FSeoul";
  function loadWeather() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(WX_CACHE) || "null"); } catch (e) {}
    if (cached && cached.at && typeof cached.temp === "number") {
      S.weather = cached;
      renderHeroArea();
      if (Date.now() - cached.at < WX_TTL) return;
    }
    if (typeof fetch !== "function") { renderHeroArea(); return; }
    fetch(WX_URL, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var c = j && j.current;
        if (!c || typeof c.temperature_2m !== "number") { renderHeroArea(); return; }
        S.weather = {
          temp: c.temperature_2m, precip: +c.precipitation || 0, code: +c.weather_code || 0,
          isDay: c.is_day, at: Date.now(), place: "파주 금촌"
        };
        try { localStorage.setItem(WX_CACHE, JSON.stringify(S.weather)); } catch (e) {}
        renderHeroArea();
      })
      .catch(function () { renderHeroArea(); });
  }

  function fbSet(path, val) {
    if (!S.db) return Promise.resolve(false);
    return S.db.ref(path).set(val).then(function () { return true; })
      .catch(function (e) { toast("저장 실패: " + ((e && e.message) || e)); return false; });
  }
  function fbRemove(path) {
    if (!S.db) return Promise.resolve(false);
    return S.db.ref(path).remove().then(function () { return true; })
      .catch(function (e) { toast("삭제 실패: " + ((e && e.message) || e)); return false; });
  }

  function startFirebase() {
    if (typeof firebase === "undefined" || !firebase || !firebase.initializeApp) { startDemo("Firebase 없음"); return; }
    try { firebase.initializeApp(FB_CONFIG); S.db = firebase.database(); }
    catch (e) { startDemo("연결 실패"); return; }
    S.db.ref(".info/connected").on("value", function (s) { S.connected = !!s.val(); setSync(); });
    S.db.ref(PATH).on("value", function (snap) {
      var v = snap.val() || {};
      S.recipes = v.recipes || {};
      S.trash = v.trash || {};
      S.favs = v.favorites || {};
      S.loaded = true;
      S.demo = false;
      setSync();
      /* 새 시드가 추가되면 그것만 채운다 — 이미 있는 레시피 노드·조회수·즐겨찾기는 건드리지 않는다 */
      if (!VIEW_ONLY && !S.seeding) seed();
      /* 참고 사진 4~5장 정리(schema 2) — 기존 9건도 같은 목록으로 맞춘다. 조회수·즐겨찾기는 그대로. */
      if (!VIEW_ONLY && !S.migrating && (+v.schema || 1) < 2) migrateSamples();
      if (!VIEW_ONLY && !S.docFixing && (+v.schema || 1) === 2) { S.docFixing = true; fixNewDocs(); }
      /* schema 3 → 4 : 손글씨 원본 대조 교정 (2026-12-08) */
      if (!VIEW_ONLY && !S.proofing && (+v.schema || 1) < 4) applyProofread();
      /* schema 4 → 5 : 〈감자 샐러드〉에 참고 사진 4장을 더한다 (2026-12-09) */
      if (!VIEW_ONLY && !S.patching && (+v.schema || 1) < 5) applySamplePatch();
      /* schema 5 → 6 : 2026-12-09 등록한 8종의 손글씨 오독 교정 (2026-12-09 밤) */
      if (!VIEW_ONLY && !S.proofing8 && (+v.schema || 1) < 6) applyProofread8();
      /* schema 6 → 7 : 2026-12-13 등록한 14종을 시드에서 채운다 (2026-12-13) */
      if (!VIEW_ONLY && !S.batch7 && (+v.schema || 1) < 7) applyBatch7();
      /* schema 7 → 8 : 2026-12-15 등록한 25종을 시드에서 채운다 (2026-12-15) */
      if (!VIEW_ONLY && !S.batch8 && (+v.schema || 1) < 8) applyBatch8();
      /* schema 8 → 9 : 〈규가츠〉 손글씨 확대 사진으로 확인한 2곳 교정 (2026-12-16) */
      if (!VIEW_ONLY && !S.proofing9 && (+v.schema || 1) < 9) applyProofread9();
      /* schema 9 → 10 : 확대 사진으로 확인한 〈규가츠〉 규가츠소스·〈꼬들 무생채〉 양념·〈깨소스 연근 무침〉 깨소스·〈날치알 말이 김밥〉 재료·〈꽃게 찜〉 메모·〈김치 밀쌈〉 재료/만들기 교정 (2026-12-16) */
      if (!VIEW_ONLY && !S.proofing10 && (+v.schema || 1) < 10) applyProofread10();
      /* schema 10 → 11 : 원본 스캔을 크롭·확대해 다시 읽은 네 곳 교정 (2026-12-16) */
      if (!VIEW_ONLY && !S.proofing11 && (+v.schema || 1) < 11) applyProofread11();
      /* schema 11 → 12 : 2026-12-23 MYBOX 63장(32건)을 시드에서 채운다 (2026-12-23) */
      if (!VIEW_ONLY && !S.batch12 && (+v.schema || 1) < 12) applyBatch12();
      /* schema 12 → 13 : 2026-12-25 MYBOX 73장(신규 35건, 2쪽 스캔 포함)을 시드에서 채운다 (2026-12-25) */
      if (!VIEW_ONLY && !S.batch13 && (+v.schema || 1) < 13) applyBatch13();
      renderCurrent();
    }, function () { startDemo("읽기 실패"); });
    setTimeout(function () { if (!S.loaded) startDemo("응답 없음"); }, 9000);
  }

  /* schema 1 → 2 : 예전 10~11장짜리 참고 사진을 4~5장으로 줄인다 (사진만 바꾸고 나머지는 그대로) */
  var migrating = false;
  function migrateSamples() {
    if (migrating || !S.db) return;
    migrating = true; S.migrating = true;
    var chain = Promise.resolve(true);
    var changed = 0;
    C.SEEDS.forEach(function (sd) {
      var want = C.SAMPLE_Q && C.SAMPLE_Q[sd.id];
      var node = S.recipes[sd.id];
      if (!want || !want.length || !node || !node.current || !node.current.doc) return;
      var cur = C.normDoc(node.current.doc);
      if ((cur.samples || []).length === want.length) return;
      changed++;
      chain = chain.then(function () { return pushHistory(sd.id, cur, "사진 정리"); })
        .then(function () { return fbSet(PATH + "/recipes/" + sd.id + "/current/doc/samples", want); })
        .then(function () { return fbSet(PATH + "/recipes/" + sd.id + "/original/doc/samples", want); });
    });
    chain.then(function () { return fbSet(PATH + "/schema", 2); }).then(function () {
      migrating = false; S.migrating = false;
      if (changed) toast("참고 사진을 레시피마다 4~5장으로 정리했습니다");
    }, function () { migrating = false; S.migrating = false; });
  }

  /* schema 3 : 새로 올린 6건의 글자 다듬기 (불릿 겹침·'판독 불확실' 표시 제거) */
  function fixNewDocs() {
    if (!S.db) return;
    var id = "galic-seafood";
    var node = S.recipes[id];
    if (!node || !node.current || !node.current.doc) { fbSet(PATH + "/schema", 3); return; }
    var d = C.normDoc(node.current.doc);
    var changed = false;
    d.steps.tips = d.steps.tips.map(function (t) {
      if (t.text === "— 느끼함 잡아줌") { t.text = "느끼함 잡아줌"; changed = true; }
      return t;
    });
    d.ingredients.items = d.ingredients.items.map(function (l) {
      if (l.text === "꽃소스로 씨간 3~4개" && l.note === "판독 불확실") { l.note = ""; changed = true; }
      return l;
    });
    var chain = changed ? pushHistory(id, node.current.doc, "문구 정리").then(function () {
      return fbSet(PATH + "/recipes/" + id + "/current", { doc: d, at: Date.now(), by: "헵번" });
    }) : Promise.resolve(true);
    chain.then(function () { return fbSet(PATH + "/schema", 3); });
  }

  /* schema 4 : 손글씨 원본과 한 줄씩 대조해 잘못 읽은 곳을 바로잡는다 (2026-12-08)
     시드(core.js)만 고치면 이미 Firebase에 들어간 문서는 그대로이므로,
     대조 교정한 레시피만 현재 본을 새 시드로 바꾼다. 수정 전 본은 기록(history)에 남는다. */
  var PROOFREAD_IDS = [
    "gaji-oven", "gimbap-bap", "yaksik", "beef-steak-ganjang", "galic-steak",
    "gambas", "galic-seafood", "galbitang", "strachiatella", "yachae-gui",
    "myeolchi-mareul-bokkeum", "minari-gomtang-topping"
  ];
  var proofing = false;
  function applyProofread() {
    if (proofing || !S.db) return;
    proofing = true; S.proofing = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var chains = [];
    var changed = 0;
    PROOFREAD_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id]) return;
      var cur = C.normDoc(node.current.doc);
      var next = C.normDoc(want[id]);
      if (JSON.stringify(cur) === JSON.stringify(next)) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "원본 대조 교정").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current", { doc: next, at: Date.now(), by: "헵번" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 4);
    }).then(function () {
      proofing = false; S.proofing = false;
      if (changed) toast("손글씨 원본과 대조해 " + changed + "건을 바로잡았습니다");
      renderCurrent();
    }, function () { proofing = false; S.proofing = false; });
  }

  /* schema 4 → 5 : 이미 들어간 레시피의 참고 사진만 새 시드 목록으로 맞춘다 (2026-12-09)
     〈감자 샐러드〉는 사진 1장으로 등록했으므로, 나머지 4장을 더한다. 수정 전 본은 history 에 남는다. */
  var SAMPLE_PATCH_IDS = ["potato-salad"];
  var patching = false;
  function applySamplePatch() {
    if (patching || !S.db) return;
    patching = true; S.patching = true;
    var want = C.SAMPLE_Q || {};
    var chains = [];
    var changed = 0;
    SAMPLE_PATCH_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id] || !want[id].length) return;
      var cur = C.normDoc(node.current.doc);
      if (JSON.stringify(cur.samples) === JSON.stringify(want[id])) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "참고 사진 보강").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current/doc/samples", want[id]);
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/original/doc/samples", want[id]);
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 5);
    }).then(function () {
      patching = false; S.patching = false;
      if (changed) toast("감자 샐러드에 참고 사진을 더했습니다");
      renderCurrent();
    }, function () { patching = false; S.patching = false; });
  }

  /* schema 5 → 6 : 2026-12-09 에 등록한 8종의 손글씨 오독을 바로잡는다 (2026-12-09 밤)
     화면에 보이는 current 와 ↺ 원본 복원의 기준인 original 을 모두 교정본으로 맞춘다.
     수정 전 본은 history 에 남는다. */
  var PROOFREAD8_IDS = [
    "gamja-chae-jeon", "gamja-tang", "gang-doenjang", "gaeseong-jangtteok",
    "dureup-saewoo-salad", "gyeongwa-ssamjang", "goguma-yeongyang-bap", "gochu-doenjang-muchim"
  ];
  var proofing8 = false;
  function applyProofread8() {
    if (proofing8 || !S.db) return;
    proofing8 = true; S.proofing8 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var chains = [];
    var changed = 0;
    PROOFREAD8_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id]) return;
      var cur = C.normDoc(node.current.doc);
      var next = C.normDoc(want[id]);
      if (JSON.stringify(cur) === JSON.stringify(next)) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "원본 대조 교정").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current", { doc: next, at: Date.now(), by: "헵번" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/original", { doc: next, at: Date.now(), note: "손글씨 원본 대조 교정본" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 6);
    }).then(function () {
      proofing8 = false; S.proofing8 = false;
      if (changed) toast("손글씨 원본과 대조해 " + changed + "건을 바로잡았습니다");
      renderCurrent();
    }, function () { proofing8 = false; S.proofing8 = false; });
  }

  /* schema 6 → 7 : 2026-12-13 에 카일 님이 보낸 14종(국물 떡볶이는 2쪽 1세트)을 채운다
     아직 없는 레시피만 시드에서 새로 넣는다 — 이미 있는 노드·조회수·즐겨찾기는 건드리지 않는다. */
  var BATCH7_IDS = [
    "gouda-apple-baguette", "gogi-buchu-mandu", "gogi-bibim-guksu", "scallop-salad",
    "fruit-chutney-bruschetta", "fruit-chicken-salad", "scallop-orange-salad",
    "gwangneung-dwaeji-bulgogi", "gwang-eo-salad", "grilled-veg-caprese",
    "gukmul-tteokbokki", "gukmul-cheese-tteokbokki", "gul-baechu-bap", "gulbi-gosari-jorim"
  ];
  var batch7 = false;
  function applyBatch7() {
    if (batch7 || !S.db) return;
    batch7 = true; S.batch7 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var ts = Date.now();
    var chain = Promise.resolve(true);
    var added = 0;
    BATCH7_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (node && node.current && node.current.doc) return;      /* 이미 반영됨 */
      if (S.trash && S.trash[id]) return;                        /* 지운 것은 되살리지 않는다 */
      if (!want[id]) return;
      added++;
      var doc = C.normDoc(want[id]);
      var base = PATH + "/recipes/" + id;
      chain = chain.then(function () {
        return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
      }).then(function () {
        return fbSet(base + "/current", { doc: doc, at: ts, by: "헵번" });
      }).then(function () {
        return fbSet(base + "/createdAt", ts);
      }).then(function () {
        return fbSet(base + "/updatedAt", ts);
      });
    });
    chain.then(function () {
      return fbSet(PATH + "/schema", 7);
    }).then(function () {
      batch7 = false; S.batch7 = false;
      if (added) toast("새 레시피 " + added + "건을 등록했습니다");
      renderCurrent();
    }, function () { batch7 = false; S.batch7 = false; });
  }

  /* schema 7 → 8 : 2026-12-15 에 카일 님이 보낸 25종(12-13 미등록 3종 포함)을 채운다
     아직 없는 레시피만 시드에서 새로 넣는다 — 이미 있는 노드·조회수·즐겨찾기는 건드리지 않는다. */
  var BATCH8_IDS = [
    "gyugatsu", "gyul-jjam", "kkodeul-musaengchae",
    "greenbean-bokkeum", "kimchi-bokkeumbap", "kimchi-gimbap-teriyaki",
    "kimchi-gimbap-jeoyeom", "kimchi-milssam-dwaeji", "kimchi-kongnamul-bap",
    "calamari-twigim", "kkaesose-yongeun-muchim", "kkaennip-jjim",
    "kkotge-jorim", "kkotge-jjim", "kkotge-tang",
    "kkul-dak", "namul-yangnyeom-gongsik", "nakji-bokkeum-somyeon",
    "nakji-samgyeopsal-chomuchim", "nalchial-mari-gimbap", "naeng-momil",
    "naeng-japchae", "guljeon", "gupne-chicken",
    "gungjung-bibim-somyeon"
  ];
  var batch8 = false;
  function applyBatch8() {
    if (batch8 || !S.db) return;
    batch8 = true; S.batch8 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var ts = Date.now();
    var chain = Promise.resolve(true);
    var added = 0;
    BATCH8_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (node && node.current && node.current.doc) return;      /* 이미 반영됨 */
      if (S.trash && S.trash[id]) return;                        /* 지운 것은 되살리지 않는다 */
      if (!want[id]) return;
      added++;
      var doc = C.normDoc(want[id]);
      var base = PATH + "/recipes/" + id;
      chain = chain.then(function () {
        return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
      }).then(function () {
        return fbSet(base + "/current", { doc: doc, at: ts, by: "헵번" });
      }).then(function () {
        return fbSet(base + "/createdAt", ts);
      }).then(function () {
        return fbSet(base + "/updatedAt", ts);
      });
    });
    chain.then(function () {
      return fbSet(PATH + "/schema", 8);
    }).then(function () {
      batch8 = false; S.batch8 = false;
      if (added) toast("새 레시피 " + added + "건을 등록했습니다");
      renderCurrent();
    }, function () { batch8 = false; S.batch8 = false; });
  }

  /* schema 8 → 9 : 2026-12-16 카일 님이 보낸 확대 사진 2장으로 확인한 〈규가츠〉 3곳
     ① 재료 1 소고기 아래 초록 펜 메모 "한우 or) 미국산 살치살"
     ② 재료 1-a 묶음 라벨 "굽기에서 뿌린다" → "즉석에서 뿌린다"
     ③ 만들기 2번 "2분~2분30초 튀긴다" 아래 핑크 메모 "데리야끼에" → "— 미디엄레어"
     ④ 만들기 3번 "냄비에" → "약불에" (빨간 부분밑줄 "약불에 끓여")
     수정 전 본은 기록(history)에 남긴다. */
  var PROOFREAD9_IDS = ["gyugatsu"];
  var proofing9 = false;
  function applyProofread9() {
    if (proofing9 || !S.db) return;
    proofing9 = true; S.proofing9 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var chains = [];
    var changed = 0;
    PROOFREAD9_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id]) return;
      var cur = C.normDoc(node.current.doc);
      var next = C.normDoc(want[id]);
      if (JSON.stringify(cur) === JSON.stringify(next)) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "원본 대조 교정").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current", { doc: next, at: Date.now(), by: "헵번" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 9);
    }).then(function () {
      proofing9 = false; S.proofing9 = false;
      if (changed) toast("규가츠 판독 3곳을 바로잡았습니다");
      renderCurrent();
    }, function () { proofing9 = false; S.proofing9 = false; });
  }

  /* schema 9 → 10 : 2026-12-16 카일 님이 보낸 확대 사진으로 확인한 여섯 곳
     ① 〈규가츠〉 규가츠소스 — 사과 ¼개·양파 ⅓개, 메이플라스소스→데미글라스소스,
       돈까스소스 "— 황금"→"— 불독"(분홍), 케첩→케쳡, 연결선 라벨 마무리간→마지막간
     ② 〈꼬들 무생채〉 양념 — 새우젓 ½T→식초 ½T(분홍 밑줄)·분홍 메모 "하인즈",
       청장 메모 "참치액"→"or) 참치액", 생강즙 ½t→1t, 원본에 없는 "깨소금" 줄 삭제
     ③ 〈깨소스 연근 무침〉 깨소스 — 통깨 간것→통깨간것, 마순 2t→미소 2t,
       식초 1t에 분홍 밑줄, 물 "1t ~ ½t"→"1t — 꿀"
     ④ 〈날치알 말이 김밥〉 재료 — 분홍 메모 "수분제거후 참기름 3~4방울 + 깨",
       "3. 김밥용 김 — 중장재"→"— ⅔장씩"
     ⑤ 〈꽃게 찜〉 재료 1 — 초록 메모 "전동 꽃게구이"→"선동냉동 꽃게 구매"(초록 밑줄)
     ⑥ 〈김치 밀쌈 과 돼지고기 김치 볶음〉 — "송송 쓴 김치 — 일부 분량"→"송송 썬 김치 — 잎부분",
       메모 "1/4쪽 (양념 걷어내고)"→"국물有 (양념걷어내고)", "오리고기(채끝·우둔)도 ok"→"or) 소고기 (채끝·우둔)",
       원본에 없는 "굴소스 1t" 줄 삭제, "숙성채다"→"수분짠다", "— 오일 살짝 두르고" 줄 추가, 겨자초장 식초 메모 "레몬즙"→"하인즈"(분홍 밑줄),
       만들기 "(⅓T)"→"(⅔T)"·"4~5장 내외"→"40장 내외"·"양쪽에"→"얇게", 밀쌈 팁 문장 정리
     수정 전 본은 기록(history)에 남긴다. */
  var PROOFREAD10_IDS = ["gyugatsu", "kkodeul-musaengchae", "kkaesose-yongeun-muchim", "nalchial-mari-gimbap", "kkotge-jjim", "kimchi-milssam-dwaeji"];
  var proofing10 = false;
  function applyProofread10() {
    if (proofing10 || !S.db) return;
    proofing10 = true; S.proofing10 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var chains = [];
    var changed = 0;
    PROOFREAD10_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id]) return;
      var cur = C.normDoc(node.current.doc);
      var next = C.normDoc(want[id]);
      if (JSON.stringify(cur) === JSON.stringify(next)) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "원본 대조 교정").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current", { doc: next, at: Date.now(), by: "헵번" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 10);
    }).then(function () {
      proofing10 = false; S.proofing10 = false;
      if (changed) toast("규가츠소스·꼬들 무생채·깨소스·날치알 말이·꽃게 찜·김치 밀쌈을 바로잡았습니다");
      renderCurrent();
    }, function () { proofing10 = false; S.proofing10 = false; });
  }

  /* schema 10 → 11 : 2026-12-16 카일이 "스마트 가 확대해서 봐"라고 해,
     원본 스캔을 3~14배로 크롭·확대해 눈으로 다시 읽고 바로잡은 네 곳
     ① 〈나물 반찬들 양념 공식〉 3) 액젓소스 핑크 메모 "삼계피시소스" → "삼게 피시소스"
       (실제 제품은 비엣흐엉 '삼게상표 순멸치액젓 피쉬소스' — '계'가 아니라 '게')
     ② 〈꼬들 무생채〉 만들기 "색이 좋다하면 줄기 (줄기까지 사용)" → "색이 좋다하면 줄기"
       (빨간 펜줄은 '줄기'에서 끊긴다 — 원본에 없는 괄호 설명을 걷어냄)
     ③ 〈김치 밀쌈 과 돼지고기 김치 볶음〉 밀쌈 팁 "김치반죽을 넣어 내고" → "키친타올로 닦아 내고"
     ④ 〈날치알 말이 김밥〉 만들기 1 "냉동실에서 꺼내 찬물을 부어" → "전분을 부어"
     수정 전 본은 기록(history)에 남긴다. */
  var PROOFREAD11_IDS = ["namul-yangnyeom-gongsik", "kkodeul-musaengchae", "kimchi-milssam-dwaeji", "nalchial-mari-gimbap"];
  var proofing11 = false;
  function applyProofread11() {
    if (proofing11 || !S.db) return;
    proofing11 = true; S.proofing11 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var chains = [];
    var changed = 0;
    PROOFREAD11_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (!node || !node.current || !node.current.doc || !want[id]) return;
      var cur = C.normDoc(node.current.doc);
      var next = C.normDoc(want[id]);
      if (JSON.stringify(cur) === JSON.stringify(next)) return;   /* 이미 반영됨 */
      changed++;
      chains.push(pushHistory(id, cur, "원본 대조 교정").then(function () {
        return fbSet(PATH + "/recipes/" + id + "/current", { doc: next, at: Date.now(), by: "헵번" });
      }).then(function () {
        return fbSet(PATH + "/recipes/" + id + "/updatedAt", Date.now());
      }));
    });
    Promise.all(chains).then(function () {
      return fbSet(PATH + "/schema", 11);
    }).then(function () {
      proofing11 = false; S.proofing11 = false;
      if (changed) toast("나물 양념·꼬들 무생채·김치 밀쌈·날치알 말이를 바로잡았습니다");
      renderCurrent();
    }, function () { proofing11 = false; S.proofing11 = false; });
  }

  /* schema 11 → 12 : 2026-12-23 카일 님이 MYBOX에 올린 63장(레시피 32건)을 채운다
     아직 없는 레시피만 시드에서 새로 넣는다 — 이미 있는 노드·조회수·즐겨찾기·trash 는 건드리지 않는다. */
  var BATCH12_IDS = [
    "nogak-muchim", "nokdu-jeon", "danmuji-muchim",
    "danhobak-goguma-salad", "danhobak-sagwa-soup", "danhobak-sikhye",
    "dalgyal-mari", "dalgyal-bacon-gamja", "dalgyal-haem-bokkeumbap",
    "dakgangjeong", "dakgogi-yeongyangbap", "dakgogi-chijeu-springroll",
    "dakkkochi", "daknalgae-twigim", "dakbong-jorim",
    "dakbulgogi-yachae-muchim", "dakhanmari-guksu-jeongol", "daejeo-tomato-marinate",
    "daechu-jat-dakgangjeong", "deodeok-gochujang-gui", "deodeok-gochujang-yangnyeom-muchim",
    "deodeok-heugimja-dressing-salad", "deodeok-muchim", "temaki-sushi",
    "demiglace-moksal-steak", "doraji-ojingeochae-muchim", "doenjang-kalguksu",
    "arancini", "jangajji-muchim", "chardol-goguma-misoguk",
    "gomchwi-ssambap", "mini-omurice"
  ];
  var batch12 = false;
  function applyBatch12() {
    if (batch12 || !S.db) return;
    batch12 = true; S.batch12 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var ts = Date.now();
    var chain = Promise.resolve(true);
    var added = 0;
    BATCH12_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (node && node.current && node.current.doc) return;      /* 이미 반영됨 */
      if (S.trash && S.trash[id]) return;                        /* 지운 것은 되살리지 않는다 */
      if (!want[id]) return;
      added++;
      var doc = C.normDoc(want[id]);
      var base = PATH + "/recipes/" + id;
      chain = chain.then(function () {
        return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
      }).then(function () {
        return fbSet(base + "/current", { doc: doc, at: ts, by: "헵번" });
      }).then(function () {
        return fbSet(base + "/createdAt", ts);
      }).then(function () {
        return fbSet(base + "/updatedAt", ts);
      });
    });
    chain.then(function () {
      return fbSet(PATH + "/schema", 12);
    }).then(function () {
      batch12 = false; S.batch12 = false;
      if (added) toast("새 레시피 " + added + "건을 등록했습니다");
      renderCurrent();
    }, function () { batch12 = false; S.batch12 = false; });
  }

  /* schema 12 → 13 : 2026-12-25 카일 님이 MYBOX에 올린 73장(신규 35건, 2쪽 스캔 〈라이스페이퍼 말이찜〉 포함)을 채운다
     아직 없는 레시피만 시드에서 새로 넣는다 — 이미 있는 노드·조회수·즐겨찾기·trash 는 건드리지 않는다. */
  var BATCH13_IDS = [
    "dogani-seuji-gomtang", "dotorimuk-kimchi-muchim", "dotorimuk-naengguk",
    "donkkaseu-kimchinabe", "dwaeji-galbi-biji-jjigae", "dwaeji-gogi-naengchae-salad",
    "dwaejimoksal-steak", "dwaeji-tteokgalbi", "doenjang",
    "doenjang-sose-saesongi-chadol", "doenjang-sose-yachae-muchim", "dureup-naengi-bap",
    "dubu-gui-1", "dubu-gui-2", "dubujeon-salad",
    "dureup-muneo-chomuchim", "deulkkae-sose-saewoo-haepari-naengchae", "deulkkae-jeonbokjuk",
    "deunggalbi-siraegi-jjim", "ttalgi-banana-jyuseu", "ttalgi-broccoli-salad",
    "ttalgi-syampein-seobet", "ttalgi-saendeuwichi", "ttalgi-pija",
    "ttalgi-jjaem", "ttalgi-cheong", "tteokgalbi",
    "rabendeo-sireop-gwail", "ricepaper-mari-jjim", "raclette",
    "lemon-chicken", "ricotta-chijeu-salad", "rugolla-salad-with-tortilla",
    "ma-gamjajeon", "maneul-gochujang"
  ];
  var batch13 = false;
  function applyBatch13() {
    if (batch13 || !S.db) return;
    batch13 = true; S.batch13 = true;
    var want = {};
    C.SEEDS.forEach(function (s) { want[s.id] = s.doc; });
    var ts = Date.now();
    var chain = Promise.resolve(true);
    var added = 0;
    BATCH13_IDS.forEach(function (id) {
      var node = S.recipes[id];
      if (node && node.current && node.current.doc) return;      /* 이미 반영됨 */
      if (S.trash && S.trash[id]) return;                        /* 지운 것은 되살리지 않는다 */
      if (!want[id]) return;
      added++;
      var doc = C.normDoc(want[id]);
      var base = PATH + "/recipes/" + id;
      chain = chain.then(function () {
        return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
      }).then(function () {
        return fbSet(base + "/current", { doc: doc, at: ts, by: "헵번" });
      }).then(function () {
        return fbSet(base + "/createdAt", ts);
      }).then(function () {
        return fbSet(base + "/updatedAt", ts);
      });
    });
    chain.then(function () {
      return fbSet(PATH + "/schema", 13);
    }).then(function () {
      batch13 = false; S.batch13 = false;
      if (added) toast("새 레시피 " + added + "건을 등록했습니다");
      renderCurrent();
    }, function () { batch13 = false; S.batch13 = false; });
  }

  function startDemo(reason) {
    if (S.demo) return;
    /* 연결이 늦어 예시 화면으로 떨어져도 S.db 는 그대로 둔다 —
       뒤늦게 Firebase 가 붙으면 그때부터 저장(즐겨찾기·수정·당첨 횟수)이 다시 된다 */
    S.demo = true; S.loaded = true;
    var d = C.normDoc(C.HWANGTAE); d.id = C.SEED_ID;
    S.recipes[C.SEED_ID] = { current: { doc: d, at: Date.now() }, original: { doc: d, at: Date.now() }, createdAt: Date.now(), updatedAt: Date.now() };
    setSync(reason);
    renderCurrent();
  }

  function setSync(reason) {
    var badge = $("modeBadge"), note = $("syncNote");
    if (VIEW_ONLY) {
      badge.innerHTML = "👀 <b>조회 전용</b> · 친구 공유 화면";
    } else if (S.demo) {
      badge.innerHTML = "📴 <b>오프라인</b> 보기";
    } else if (S.connected) {
      badge.innerHTML = "🟢 <b>실시간 연결</b>";
    } else {
      badge.innerHTML = "⏳ 연결 중…";
    }
    note.textContent = S.demo ? ("이 기기에만 보이는 예시 화면입니다" + (reason ? " (" + reason + ")" : "")) : "";
  }

  /* 최초 1회 시드 — original 은 이때 한 번만 쓴다 */
  var seeding = false;
  function seed() {
    if (seeding || VIEW_ONLY || !S.db) return;
    var todo = C.SEEDS.filter(function (s) {
      if (S.recipes[s.id] && S.recipes[s.id].original) return false;   /* 이미 등록됨 */
      if (S.trash && S.trash[s.id]) return false;                      /* 사용자가 지운 것은 되살리지 않는다 */
      return true;
    });
    if (!todo.length) return;
    seeding = true;
    var ts = Date.now();
    var chain = Promise.resolve(true);
    todo.forEach(function (s) {
      var doc = C.normDoc(s.doc);
      var base = PATH + "/recipes/" + s.id;
      chain = chain.then(function () {
        return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
      }).then(function () {
        return fbSet(base + "/current", { doc: doc, at: ts, by: "헵번" });
      }).then(function () {
        return fbSet(base + "/createdAt", ts);
      }).then(function () {
        return fbSet(base + "/updatedAt", ts);
      });
    });
    chain.then(function () {
      seeding = false;
      toast("헵번의 레시피 원본을 등록했습니다");
    });
  }

  /* ================= 화면 전환 ================= */
  function showView(name) {
    /* 목록을 떠날 때 보던 위치를 기억했다가 돌아오면 그 자리로 */
    if (S.view === "list" && name !== "list") LIST_Y = window.pageYOffset || document.documentElement.scrollTop || 0;
    S.view = name;
    $("viewList").hidden = name !== "list";
    $("viewDetail").hidden = name !== "detail";
    $("viewEdit").hidden = name !== "edit";
    $("viewHistory").hidden = name !== "history";
    if ($("viewRoulette")) $("viewRoulette").hidden = name !== "roulette";
    $("fabNew").hidden = VIEW_ONLY || name !== "list";
    document.body.classList.toggle("viewonly", VIEW_ONLY);
    if (name !== "list") window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }
  var LIST_Y = 0;

  function parseHash() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    if (/^roulette(?:\/|$)/.test(h)) return { view: "roulette" };
    var m = /^r\/([^/]+)(?:\/(edit|history))?$/.exec(h);
    if (!m) return { view: "list" };
    return { view: m[2] || "detail", id: decodeURIComponent(m[1]) };
  }

  function go(hash) { location.hash = hash; }
  /* 이미 같은 주소(#/r/id)면 hashchange 가 안 나므로 직접 다시 그린다 */
  function toDetail(id) {
    var h = "#/r/" + encodeURIComponent(id);
    if (location.hash === h) route(); else location.hash = h;
  }

  function route() {
    var r = parseHash();
    if (VIEW_ONLY && (r.view === "edit" || r.view === "history")) {
      go("#/r/" + encodeURIComponent(r.id)); return;
    }
    if (r.view === "list") {
      var back = S.view !== "list" && LIST_Y > 0;
      S.curId = null; S.backTo = null; showView("list"); renderList();
      if (back) requestAnimationFrame(function () { window.scrollTo(0, LIST_Y); });
      return;
    }
    if (r.view === "roulette") {
      S.curId = null; showView("roulette");
      if (window.RC_ROULETTE) window.RC_ROULETTE.render();
      return;
    }
    var node = getRecipe(r.id);
    if (!node) {
      if (!S.loaded) { S.curId = r.id; return; }
      toast("레시피를 찾지 못했습니다");
      go("#/"); return;
    }
    S.curId = r.id;
    if (r.view === "detail") { renderDetail(r.id); showView("detail"); syncBackLabel(); }
    else if (r.view === "edit") { if (S.draftId !== r.id) { S.draft = JSON.parse(JSON.stringify(C.normDoc(node.current.doc))); S.draftId = r.id; } renderEditor(); showView("edit"); }
    else if (r.view === "history") { renderHistory(r.id); showView("history"); }
  }
  /* 돌림판에서 상세로 들어왔으면 ‘← 돌림판’ 으로 돌려보낸다 */
  function syncBackLabel() {
    var b = $("btnBack"); if (!b) return;
    b.textContent = S.backTo === "#/roulette" ? "← 돌림판" : "← 목록";
  }
  function renderCurrent() {
    if (S.view === "edit") return;   /* 편집 중에는 다시 그리지 않는다 */
    route();
  }

  /* ================= 목록 ================= */
  function renderFilters() {
    var n = $("fnation"), k = $("fkind");
    n.innerHTML = C.NATIONS.map(function (v) {
      return '<button class="fchip' + (S.nation === v ? " on" : "") + '" data-nation="' + C.esc(v) + '">' + C.esc(v) + "</button>";
    }).join("");
    k.innerHTML = C.KINDS.map(function (v) {
      return '<button class="fchip' + (S.kind === v ? " on" : "") + '" data-kind="' + C.esc(v) + '">' + C.esc(v) + "</button>";
    }).join("");
    Array.prototype.forEach.call(n.children, function (b) {
      b.onclick = function () { S.nation = b.getAttribute("data-nation"); renderFilters(); renderList(); };
    });
    Array.prototype.forEach.call(k.children, function (b) {
      b.onclick = function () { S.kind = b.getAttribute("data-kind"); renderFilters(); renderList(); };
    });
  }

  /* 카드 대표 사진: 음식 사진(참고 사진 첫 장)을 먼저, 없을 때만 손글씨 원본 스캔 */
  function thumbOf(d) {
    if (d.samples && d.samples.length && d.samples[0] && d.samples[0].src) return d.samples[0].src;
    if (d.originalScan) return d.originalScan;
    return "";
  }

  /* ========== 첫 화면 히어로: 오늘의 추천 · 많이 본 즐겨찾기 ========== */
  function thumbHtml(d) {
    var t = thumbOf(d);
    return t ? '<img src="' + C.esc(t) + '" alt="" loading="lazy">' : '<span class="ph">🍲</span>';
  }
  function recHtml(rec) {
    var d = rec.main, m = rec.mood;
    var why = m.hasWeather
      ? "날씨: Open-Meteo 실시간 (파주 금촌) " + m.sky + " " + Math.round(m.temp) + "℃"
      : "날씨를 받지 못해 " + m.label + " 기준으로 골랐습니다";
    var v = +d.views || 0;
    return '<div class="hero-head"><span class="hero-t">🌤️ 오늘의 추천 음식</span>' +
      '<span class="hero-band">' + C.esc(rec.band) + " 추천</span></div>" +
      '<a class="rec" href="#/r/' + encodeURIComponent(d.id) + '">' +
      '<span class="rec-thumb">' + thumbHtml(d) + "</span>" +
      '<span class="rec-b"><b class="rec-title">〈 ' + C.esc(d.title) + " 〉</b>" +
      '<span class="rec-meta">' + C.esc(d.nation) + " · " + C.esc(d.kind) +
      (v ? ' · <span class="meta-v">조회 ' + v + "회</span>" : "") + "</span></span>" +
      '<span class="rec-go">›</span></a>' +
      '<p class="rec-why" title="' + C.esc(why) + '">' + C.esc(rec.reason) + "</p>" +
      (rec.second ? '<a class="rec-sec" href="#/r/' + encodeURIComponent(rec.second.id) + '">＋ 같이 곁들이면 <b>〈 ' + C.esc(rec.second.title) + " 〉</b></a>" : "");
  }

  function favsHtml(all) {
    var byId = {}, i;
    for (i = 0; i < all.length; i++) byId[all[i].id] = all[i];
    /* ♥ 직접 찜한 즐겨찾기 — 누른 순서(최근 먼저) */
    var hearts = Object.keys(S.favs || {}).map(function (id) {
      var d = byId[id];
      if (!d) return null;
      return { d: d, at: +((S.favs[id] && S.favs[id].at) || 0) };
    }).filter(Boolean).sort(function (a, b) { return b.at - a.at; }).slice(0, 10);
    var heartIds = {};
    hearts.forEach(function (x) { heartIds[x.d.id] = 1; });
    /* 🔥 조회수 상위 — 찜한 것과 겹치지 않게 따로 */
    var hot = all.filter(function (d) { return (+d.views || 0) > 0 && !heartIds[d.id]; })
      .sort(function (a, b) {
        if ((+b.views || 0) !== (+a.views || 0)) return (+b.views || 0) - (+a.views || 0);
        return (b.lastViewedAt || 0) - (a.lastViewedAt || 0);
      }).slice(0, 8);

    if (!hearts.length && !hot.length) return "";
    var out = '<div class="favhead"><span class="ft">⭐ 많이 본 즐겨찾기</span>' +
      '<span class="fh">♥ 직접 찜 · 🔥 조회순</span></div>';
    if (hearts.length) {
      out += '<div class="favgrp"><span class="fgt">♥ 내 즐겨찾기 <b>' + hearts.length + '</b></span><div class="favrow">' +
        hearts.map(function (x) { return chipHtml(x.d, "heart"); }).join("") + "</div></div>";
    }
    if (hot.length) {
      out += '<div class="favgrp"><span class="fgt">🔥 많이 본</span><div class="favrow">' +
        hot.map(function (d) { return chipHtml(d, "hot"); }).join("") + "</div></div>";
    }
    return out;
  }

  function chipHtml(d, kind) {
    var v = +d.views || 0;
    return '<a class="favchip ' + kind + '" href="#/r/' + encodeURIComponent(d.id) + '">' +
      '<b>' + (kind === "heart" ? '<span class="hi">♥</span> ' : '<span class="fi">🔥</span> ') + C.esc(d.title) + "</b>" +
      '<span class="vn">' + (v ? "조회 " + v + "회" : "아직 안 봄") + "</span></a>";
  }

  function renderHeroArea() {
    var recBox = $("recBox"), favBox = $("favBox");
    if (!recBox || !favBox) return;
    var all = (S.view === "list" && S.loaded) ? recipesArray() : [];
    if (!all.length) {
      recBox.hidden = true; recBox.innerHTML = "";
      favBox.hidden = true; favBox.innerHTML = "";
      return;
    }
    var rec = C.recommend(all, { weather: S.weather, now: new Date() });
    S.rec = rec;
    if (rec) { recBox.hidden = false; recBox.innerHTML = recHtml(rec); }
    else { recBox.hidden = true; recBox.innerHTML = ""; }
    var fh = favsHtml(all);
    favBox.hidden = !fh;
    favBox.innerHTML = fh;
  }
  /* 한 줄 = 썸네일 44 · 음식명 · 분류 · 조회 · 하트 — 500장까지 촘촘하게 보이도록 */
  function rowHtml(d) {
    var t = thumbOf(d);
    var v = +d.views || 0;
    return '<div class="card" data-id="' + C.esc(d.id) + '">' +
      '<a class="cardlink" href="#/r/' + encodeURIComponent(d.id) + '">' +
      '<span class="thumb' + (t && t === d.originalScan ? " scan" : "") + '">' + (t ? '<img src="' + C.esc(t) + '" alt="" loading="lazy">' : "") + "</span>" +
      '<h3>〈 ' + C.esc(d.title) + " 〉</h3>" +
      '<span class="cat">' + C.esc(d.nation) + "·" + C.esc(d.kind) + "</span>" +
      '<span class="vw">' + (v ? v + "회" : "") + "</span>" +
      "</a>" +
      '<button type="button" class="cstar edit-only' + (d.fav ? " on" : "") + '" data-star="' + C.esc(d.id) + '" title="' +
      (d.fav ? "즐겨찾기에서 빼기" : "즐겨찾기에 담기") + '" aria-label="' + (d.fav ? "즐겨찾기에서 빼기" : "즐겨찾기에 담기") + '">' +
      (d.fav ? "♥" : "♡") + "</button></div>";
  }
  function appendRows() {
    var grid = $("grid");
    var list = S.listCache || [];
    var next = list.slice(S.shown, S.shown + 50);
    if (!next.length) return;
    S.shown += next.length;
    grid.insertAdjacentHTML("beforeend", next.map(rowHtml).join(""));
  }
  function onScrollMore() {
    if (S.view !== "list") return;
    if (window.innerHeight + window.pageYOffset < document.body.offsetHeight - 500) return;
    if (S.shown >= (S.listCache || []).length) return;
    appendRows();
  }
  window.addEventListener("scroll", onScrollMore, { passive: true });

  function renderList() {
    if (S.view !== "list") return;
    var all = recipesArray();
    if (!S.loaded) {
      $("grid").innerHTML = "";
      $("empty").hidden = false;
      $("empty").innerHTML = '<span class="big">🫧</span>레시피를 불러오는 중…';
      $("count").textContent = "";
      return;
    }
    var list = sortList(all.filter(function (d) {
      return C.matches(d, { q: S.q, nation: S.nation, kind: S.kind });
    }));
    S.listCache = list;
    var grid = $("grid");
    S.shown = 0;
    grid.innerHTML = "";
    appendRows();
    renderHeroArea();
    $("empty").hidden = list.length > 0;
    if (!list.length && all.length) {
      $("empty").innerHTML = '<span class="big">🔍</span>조건에 맞는 레시피가 없어요.<br>검색어나 분류를 바꿔 보세요.';
      $("empty").hidden = false;
    } else if (!all.length) {
      $("empty").innerHTML = '<span class="big">🍲</span>아직 담긴 레시피가 없어요.<br>' +
        (VIEW_ONLY ? "헵번의 첫 레시피를 기다리는 중입니다." : "아래 <b>＋ 새 레시피</b>로 첫 장을 올려 주세요.");
    }
    var total = all.length;
    $("count").innerHTML = "전체 <b>" + total + "</b>장 중 <b>" + list.length + "</b>장" +
      (S.q ? " · ‘" + C.esc(S.q) + "’" : "");
    $("footCount").textContent = String(total);
    renderTrashLink();
  }

  function renderTrashLink() {
    var box = $("trashBox");
    if (!box) return;
    var ids = Object.keys(S.trash || {});
    if (VIEW_ONLY || !ids.length) { box.innerHTML = ""; box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<div class="sec"><h3>🗑 휴지통 <span class="n" style="background:#fdecec;color:#a3341f;font-size:10px;padding:2px 6px;border-radius:999px">' + ids.length + "</span></h3>" +
      ids.map(function (id) {
        var t = (S.trash[id] && S.trash[id].node && S.trash[id].node.current && S.trash[id].node.current.doc && S.trash[id].node.current.doc.title) || id;
        return '<div class="hrow"><span class="when">' + C.esc(C.fmtTime(S.trash[id] && S.trash[id].at)) + "</span>" +
          '<span class="what">' + C.esc(t) + "</span>" +
          '<button data-restore="' + C.esc(id) + '">복원</button>' +
          '<button data-purge="' + C.esc(id) + '">완전삭제</button></div>';
      }).join("") + "</div>";
    box.querySelectorAll("[data-restore]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-restore");
        var node = S.trash[id] && S.trash[id].node;
        if (!node) return;
        fbSet(PATH + "/recipes/" + id, node).then(function () { return fbRemove(PATH + "/trash/" + id); }).then(function () { toast("복원했습니다"); });
      };
    });
    box.querySelectorAll("[data-purge]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-purge");
        if (!confirm("완전히 지웁니다. 되돌릴 수 없습니다.\n계속할까요?")) return;
        fbRemove(PATH + "/trash/" + id).then(function () { toast("지웠습니다"); });
      };
    });
  }

  /* ================= 상세 ================= */
  function lineHtml(l, cls) {
    var ul = l.underline && l.underline !== "none" ? "u u-" + l.underline : "";
    return '<p class="' + (cls || "sline") + " c-" + l.color + '">' +
      '<span class="' + ul + '">' + C.inlineHtml(l.text, l.pu, l.pu2) + "</span></p>" +
      (l.note ? '<p class="' + (cls === "sline" ? "sline-note" : "note") + " c-" + l.noteColor + '">' + C.esc(l.note) + "</p>" : "");
  }
  function stepText(s, text) {
    var ul = s.underline && s.underline !== "none" ? "u u-" + s.underline : "";
    return '<span class="' + ul + '">' + C.inlineHtml(text, s.pu, s.pu2) + "</span>";
  }

  /* 아래 팁: 색·강조가 담긴 형식도 그린다 (예전에는 글자만) */
  function tipsHtml(tips) {
    return '<ul class="tips">' + tips.map(function (t) {
      var o = (typeof t === "string") ? { text: t, color: "green", pu: null, pu2: null, plain: false } : t;
      return '<li class="c-' + (o.color || "green") + (o.plain ? " plain" : "") + '">' +
        C.inlineHtml(o.text, o.pu, o.pu2) + "</li>";
    }).join("") + "</ul>";
  }

  /* 관련 레시피: 서로의 제목이 재료·만들기 글에 나오면 잇는다 (예: 육전 ↔ 다마리 간장) */
  function normKey(s) { return String(s || "").replace(/\s+/g, ""); }
  function relatedList(id) {
    var me = getRecipe(id);
    if (!me || !me.current || !me.current.doc) return [];
    var myDoc = C.normDoc(me.current.doc);
    var myTitle = normKey(myDoc.title);
    var myBody = normKey(C.plainText(myDoc));
    var out = [];
    Object.keys(S.recipes).forEach(function (oid) {
      if (oid === id) return;
      var r = S.recipes[oid];
      if (!r || !r.current || !r.current.doc) return;
      var d = C.normDoc(r.current.doc);
      var t = normKey(d.title);
      if (!t) return;
      if (myBody.indexOf(t) >= 0) out.push({ id: oid, doc: d, why: "이 레시피 재료에 나옴" });
      else if (myTitle && normKey(C.plainText(d)).indexOf(myTitle) >= 0) out.push({ id: oid, doc: d, why: "이 레시피를 재료로 씀" });
    });
    return out;
  }

  /* 재료 줄: 연속된 group=true 줄은 보라색 연결선으로 묶는다 (원본의 200㎖ 눈금) */
  function itemsHtml(ing) {
    var lines = ing.items || [], grp = ing.group || {};
    var out = [], i = 0;
    while (i < lines.length) {
      if (lines[i].group) {
        var run = [];
        while (i < lines.length && lines[i].group) { run.push(lines[i]); i++; }
        out.push('<div class="inggrp">' + run.map(function (x) { return lineHtml(x, "ing"); }).join("") +
          (grp.label ? '<span class="grp-label">' + C.esc(grp.label) + "</span>" : "") + "</div>");
      } else { out.push(lineHtml(lines[i], "ing")); i++; }
    }
    return out.join("");
  }

  function seasoningHtml(box) {
    var out = [];
    var lines = box.lines || [];
    var i = 0;
    while (i < lines.length) {
      var l = lines[i];
      if (l.group) {
        var run = [];
        while (i < lines.length && lines[i].group) { run.push(lines[i]); i++; }
        out.push('<div class="grp">' + run.map(function (x) { return lineHtml(x); }).join("") +
          '<span class="grp-label" style="color:' + (C.COLOR_HEX[box.group.color] || "#b42b86") + '">' + C.esc(box.group.label) + "</span></div>");
      } else {
        out.push(lineHtml(l)); i++;
      }
    }
    return '<div class="sbox"><span class="sbox-label" style="color:' + (C.COLOR_HEX[box.labelColor] || "#c1272d") + '">' +
      C.esc(box.label) + "</span>" + out.join("") + "</div>";
  }

  function stepsHtml(st) {
    return st.items.map(function (s) {
      var no = C.esc(s.no);
      var prefix = s.no ? no + ". " : "";      /* 번호 없는 줄 = 앞 단계에 이어지는 줄 */
      var cls = "step" + (s.no ? "" : " cont");
      if (s.lead) {
        return '<div class="' + cls + '">' +
          '<p class="stxt c-' + s.color + '">' + prefix + C.esc(s.lead) + "</p>" +
          '<div class="bubble-row" style="padding-left:16px">' +
          (s.bubble ? '<span class="bubble">' + C.esc(s.bubble) + "</span>" : "") +
          '<p class="stxt c-' + s.color + '">' + stepText(s, s.text) + "</p></div>" +
          (s.note ? '<p class="note c-' + s.noteColor + '" style="padding-left:16px">' + C.esc(s.note) + "</p>" : "") +
          "</div>";
      }
      /* lead 없는 줄에도 말풍선을 그린다 (원본 왼쪽의 구름 메모) */
      var one = '<p class="stxt c-' + s.color + '">' + prefix + stepText(s, s.text) + "</p>";
      if (s.bubble) one = '<div class="bubble-row"><span class="bubble">' + C.esc(s.bubble) + "</span>" + one + "</div>";
      return '<div class="' + cls + '">' + one +
        (s.note ? '<p class="note c-' + s.noteColor + '">' + C.esc(s.note) + "</p>" : "") +
        "</div>";
    }).join("");
  }

  function renderDetail(id) {
    var node = getRecipe(id);
    if (!node) return;
    markView(id);
    var d = C.normDoc(node.current.doc);
    var ing = d.ingredients, st = d.steps;
    var scans = (d.scans && d.scans.length) ? d.scans : (d.originalScan ? [d.originalScan] : []);
    var vc = viewCount(id);
    var body = $("detailBody");
    var rel = relatedList(id);
    body.innerHTML =
      '<div class="paper">' +
      (d.head && d.head.text ? '<p class="r-head c-' + d.head.color + '">—— ' + C.esc(d.head.text) + "</p>" : "") +
      '<h2 class="r-title">〈 ' + C.esc(d.title) + " 〉</h2>" +
      '<p class="r-sub">' + C.esc(d.nation) + ' · ' + C.esc(d.kind) + '<span class="dot">·</span>' + C.esc(d.by) + " 손글씨 원본" +
      (vc ? '<span class="dot">·</span>👀 조회 ' + vc + "회" : "") + "</p>" +
      '<div class="sheet2">' +
      '<div class="col-left"><div class="colhead-row"><h3 class="colhead">' + C.esc(ing.label) + "</h3>" +
      (d.leaf ? '<img class="leaf-deco" src="leaf.svg" alt="">' : "") + "</div>" +
      itemsHtml(ing) +
      (ing.box.show !== false && (ing.box.lines.length || ing.box.label) ? '<div class="sbox-wrap">' + seasoningHtml(ing.box) + "</div>" : "") + "</div>" +
      '<div class="col-right"><div class="colhead-row"><h3 class="colhead">' + C.esc(st.label) + "</h3></div>" +
      stepsHtml(st) +
      (st.tips.length ? tipsHtml(st.tips) : "") +
      "</div></div></div>" +
      (rel.length ?
        '<div class="sec"><h3>🔗 관련 레시피</h3>' +
        '<p class="hint">재료나 만드는 법에 서로의 이름이 나오는 레시피입니다. 눌러서 바로 갑니다.</p>' +
        '<div class="relwrap">' + rel.map(function (x) {
          return '<button class="relchip" data-rel="' + C.esc(x.id) + '"><b>〈 ' + C.esc(x.doc.title) + " 〉</b><span>" + C.esc(x.doc.kind) + " · " + C.esc(x.why) + "</span></button>";
        }).join("") + "</div></div>" : "") +
      (d.samples.length ?
        '<div class="sec"><h3>📷 참고 사진 <span class="cnt">' + d.samples.length + "장</span></h3>" +
        '<p class="hint">직접 찍은 실제 사진과 인터넷 참고 사진입니다. 눌러서 크게 보세요.</p>' +
        '<div class="gal' + (d.samples.length > 3 ? " folded" : "") + '" id="gal">' + d.samples.map(function (s, i) {
          return '<button class="' + (i >= 3 ? "extra" : "") + '" data-i="' + i + '"><img src="' + C.esc(s.src) + '" alt="참고 사진 ' + (i + 1) + '" loading="lazy"></button>';
        }).join("") + "</div>" +
        (d.samples.length > 3 ? '<button type="button" class="gmore" id="galMore" aria-expanded="false">사진 더 보기 <b>' + d.samples.length + "장</b></button>" : "") +
        "</div>" : "") +
      (scans.length ?
        '<div class="sec scansec"><h3>🖋 원본 스캔 <span class="cnt">손글씨' + (scans.length > 1 ? " " + scans.length + "쪽" : "") + '</span></h3>' +
        '<p class="hint">헵번이 직접 쓴 원본입니다. 눌러서 크게 볼 수 있어요.</p>' +
        scans.map(function (src, k) {
          return '<button type="button" class="scanbox" data-scan="' + k + '" aria-label="원본 스캔 크게 보기">' +
            '<img src="' + C.esc(src) + '" alt="원본 손글씨 스캔' + (scans.length > 1 ? " " + (k + 1) + "쪽" : "") + '">' +
            (scans.length > 1 ? '<span class="scanpage">' + (k + 1) + "쪽</span>" : "") +
            '<span class="scanzoom">🔍 크게 보기</span></button>';
        }).join("") +
        '<p class="scannote">등록할 때 찍은 사진 그대로입니다. 수정해도 이 사진은 남습니다.</p></div>' : "") +
      '<p class="msg">' + (S.demo ? "오프라인 예시 화면입니다." : (VIEW_ONLY ? "헵번이 친구에게 열어 준 조회 전용 화면입니다. 고칠 수 없습니다." : "같은 링크를 연 사람과 실시간으로 같은 내용을 봅니다.")) + "</p>";

    Array.prototype.forEach.call(body.querySelectorAll(".relchip"), function (b) {
      b.onclick = function () { toDetail(b.getAttribute("data-rel")); };
    });
    var gal = $("gal");
    if (gal) {
      Array.prototype.forEach.call(gal.children, function (b) {
        b.onclick = function () {
          var i = +b.getAttribute("data-i");
          openLb(d.samples.map(function (s, k) { return { src: s.src, caption: s.credit + " · 참고 사진 " + (k + 1) }; }), i);
        };
      });
    }
    /* 참고 사진 접기/펴기 — 처음엔 3장만 */
    var gm = $("galMore");
    if (gm && gal) {
      gm.onclick = function () {
        var folded = gal.classList.toggle("folded");
        gm.setAttribute("aria-expanded", folded ? "false" : "true");
        gm.innerHTML = folded
          ? "사진 더 보기 <b>" + d.samples.length + "장</b>"
          : "사진 접기";
        if (!folded) {
          /* 펼치면 첫 추가 사진이 보이도록 살짝 내린다 */
          var first = gal.querySelector("button.extra");
          if (first) first.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      };
    }
    Array.prototype.forEach.call(body.querySelectorAll(".scanbox"), function (b) {
      b.onclick = function () {
        var k = +b.getAttribute("data-scan") || 0;
        openLb(scans.map(function (src, i) {
          return { src: src, caption: scans.length > 1 ? ("헵번 손글씨 원본 스캔 " + (i + 1) + " / " + scans.length) : "헵번 손글씨 원본 스캔" };
        }), k);
      };
    });
    $("btnRestore").style.display = VIEW_ONLY ? "none" : "";
    $("btnEdit").style.display = VIEW_ONLY ? "none" : "";
    $("btnHistory").style.display = VIEW_ONLY ? "none" : "";
    updateFavBtn(id);
  }

  /* ================= 라이트박스 (사진 크게 보기) =================
     · 열려 있는 동안 뒷화면 스크롤을 잠그고(위치 기억 → 닫으면 복구)
     · 1배: 좌우로 밀기(스와이프) 또는 양옆 탭 = 이전/다음, 가운데 탭 = 닫기
     · 두 손가락 핀치 = 1~4배 확대, 확대 상태에서 한 손가락 = 사진 이동(경계 클램프)
     · 두 번 탭 = 2.2배 확대, 확대 상태에서 두 번 탭 = 1배로 복귀
     ================================================================= */
  var LB = {
    lockY: 0, drag: null, settle: null,
    z: 1, px: 0, py: 0,                       /* 확대 배율 · 이동량 */
    pushed: false,                            /* 라이트박스용으로 쌓은 히스토리 칸이 있는지 */
    ptrs: {}, pinch: null,                    /* 손가락 추적 */
    tapAt: 0, tapX: 0, tapY: 0, tapTimer: null
  };
  var LB_MAX = 4, LB_DBL = 2.2, LB_FIT = 1.02;

  function lbOpen() { return !$("lightbox").hidden; }

  function lbLockScroll() {
    LB.lockY = window.pageYOffset || document.documentElement.scrollTop || 0;
    document.documentElement.classList.add("lb-lock");
    document.body.classList.add("lb-lock");
    /* 모바일 크롬·삼성 인터넷에서 body 고정이 가장 확실하다 */
    document.body.style.position = "fixed";
    document.body.style.top = (-LB.lockY) + "px";
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
  }
  function lbUnlockScroll() {
    document.documentElement.classList.remove("lb-lock");
    document.body.classList.remove("lb-lock");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    window.scrollTo(0, LB.lockY);
    /* 주소창·키보드로 높이가 흘렀을 때 한 번 더 맞춰 준다 */
    requestAnimationFrame(function () { window.scrollTo(0, LB.lockY); });
  }

  function lbChrome() { $("lightbox").classList.toggle("zoomed", LB.z > LB_FIT); }

  /* 배율과 이동량을 그대로 그린다 */
  function lbApply(animate) {
    var img = $("lbImg");
    img.style.transition = animate ? "transform .22s cubic-bezier(.2,.7,.3,1)" : "none";
    img.style.transform = "translate3d(" + LB.px + "px," + LB.py + "px,0) scale(" + LB.z + ")";
    img.style.opacity = "";
    lbChrome();
  }

  /* 사진의 원래(1배) 크기와 사진이 보이는 영역 */
  function lbBase() {
    var img = $("lbImg");
    return { w: img.offsetWidth || 0, h: img.offsetHeight || 0 };
  }
  function lbView() {
    var stage = $("lbStage"), r = stage.getBoundingClientRect(), cs = getComputedStyle(stage);
    var pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    var pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    return { w: Math.max(1, r.width - pl - pr), h: Math.max(1, r.height - pt - pb) };
  }
  /* 사진 경계 밖으로 끌려 나가지 않게 이동 범위를 잡는다 */
  function lbClampPan(z, px, py) {
    var b = lbBase(), v = lbView();
    var mx = Math.max(0, (b.w * z - v.w) / 2);
    var my = Math.max(0, (b.h * z - v.h) / 2);
    return { x: Math.min(mx, Math.max(-mx, px)), y: Math.min(my, Math.max(-my, py)) };
  }
  /* (fx, fy) 화면 좌표가 가리키는 사진 위의 점을 그 자리에 둔 채 배율만 바꾼다 */
  function lbZoomTo(z, fx, fy) {
    z = Math.min(LB_MAX, Math.max(1, z));
    var stage = $("lbStage"), r = stage.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var ux = ((fx - cx) - LB.px) / LB.z;
    var uy = ((fy - cy) - LB.py) / LB.z;
    LB.z = z;
    var c = lbClampPan(z, (fx - cx) - ux * z, (fy - cy) - uy * z);
    LB.px = c.x; LB.py = c.y;
    lbApply(true);
  }
  function lbResetZoom(animate) {
    LB.z = 1; LB.px = 0; LB.py = 0;
    if (animate) lbApply(true);
    else {
      var img = $("lbImg");
      img.style.transition = "";
      img.style.transform = "";
      img.style.opacity = "";
    }
    lbChrome();
  }

  function lbImgReset() {
    var img = $("lbImg");
    LB.z = 1; LB.px = 0; LB.py = 0;
    LB.ptrs = {}; LB.pinch = null; LB.drag = null;
    if (LB.tapTimer) { clearTimeout(LB.tapTimer); LB.tapTimer = null; }
    LB.tapAt = 0;
    img.classList.remove("inL", "inR");
    img.style.transition = "";
    img.style.transform = "";
    img.style.opacity = "";
    lbChrome();
  }

  function openLb(items, i) {
    S.lb.items = items || []; S.lb.i = i || 0;
    if (!S.lb.items.length) return;
    var wasOpen = lbOpen();
    if (!wasOpen) lbLockScroll();
    $("lightbox").hidden = false;
    /* 안드로이드 뒤로가기가 상세 화면까지 함께 닫아 버리지 않도록 히스토리를 한 칸 쌓는다.
       라이트박스 안에서 사진을 넘길 때는 이미 쌓인 칸을 그대로 쓴다. */
    if (!wasOpen) {
      try { history.pushState({ rcLb: 1 }, ""); LB.pushed = true; }
      catch (e) { LB.pushed = false; }
    }
    drawLb(0);
    lbPreload();
  }

  function drawLb(dir) {
    var items = S.lb.items, it = items[S.lb.i];
    if (!it) return;
    var img = $("lbImg");
    img.src = it.src;
    img.alt = it.caption || "사진";
    $("lbCap").textContent = it.caption || "";
    var n = items.length, multi = n > 1;
    $("lbCount").textContent = multi ? (S.lb.i + 1) + " / " + n : "";
    $("lbPrev").hidden = !multi;
    $("lbNext").hidden = !multi;
    var nav = $("lbNav");
    if (nav) nav.hidden = !multi;
    Array.prototype.forEach.call(document.querySelectorAll(".lb-tap"), function (el) { el.hidden = !multi; });
    $("lbHint").textContent = multi
      ? "두 손가락으로 확대 · 두 번 탭 확대 · 확대 중엔 끌어서 이동 · 양옆을 눌러 넘기기"
      : "두 손가락으로 확대 · 두 번 탭 확대 · 확대 중엔 끌어서 이동 · 화면을 누르면 닫힘";
    lbImgReset();
    if (dir) {
      /* 새 사진이 넘어오는 방향으로 부드럽게 들어오게 */
      void img.offsetWidth;
      img.classList.add(dir > 0 ? "inR" : "inL");
    }
  }

  function lbPreload() {
    var items = S.lb.items, n = items.length;
    if (n < 2) return;
    [(S.lb.i + 1) % n, (S.lb.i - 1 + n) % n].forEach(function (k) {
      if (items[k] && items[k].src) new Image().src = items[k].src;
    });
  }

  function lbStep(dir) {
    var n = S.lb.items.length;
    if (n < 2) return;
    if (LB.settle) { clearTimeout(LB.settle); LB.settle = null; }
    S.lb.i = (S.lb.i + dir + n) % n;
    drawLb(dir);
    lbPreload();
  }

  function closeLb(fromPop) {
    if (!lbOpen()) return;
    LB.drag = null;
    if (LB.settle) { clearTimeout(LB.settle); LB.settle = null; }
    $("lightbox").hidden = true;
    lbImgReset();
    lbUnlockScroll();
    /* 화면에서 직접 닫았으면(× · 배경 · 가운데 탭 · Esc) 쌓아 둔 칸을 되돌려
       다음 뒤로가기가 정상적으로 목록/상세를 오가게 한다. */
    if (!fromPop && LB.pushed) {
      LB.pushed = false;
      try { history.back(); } catch (e) {}
    }
  }

  /* 탭으로 닫으면 그 탭이 뒤에 있는 썸네일까지 눌러 버리는 일이 없게, 바로 뒤따라오는 클릭 한 번을 삼킨다 */
  function lbSwallowClick() {
    var timer = null;
    function cleanup() {
      document.removeEventListener("click", swallow, true);
      if (timer) { clearTimeout(timer); timer = null; }
    }
    function swallow(e) {
      e.stopPropagation(); e.preventDefault();
      cleanup();
    }
    document.addEventListener("click", swallow, true);
    timer = setTimeout(cleanup, 400);
  }

  /* 한 번 탭인지 두 번 탭인지 0.3초 기다렸다가 정한다(넘기기·닫기는 그대로) */
  function lbHandleTap(x, y) {
    var now = Date.now();
    if (now - LB.tapAt < 320 && Math.abs(x - LB.tapX) < 34 && Math.abs(y - LB.tapY) < 34) {
      if (LB.tapTimer) { clearTimeout(LB.tapTimer); LB.tapTimer = null; }
      LB.tapAt = 0;
      if (LB.z > LB_FIT) lbResetZoom(true);
      else lbZoomTo(LB_DBL, x, y);
      return;
    }
    LB.tapAt = now; LB.tapX = x; LB.tapY = y;
    if (LB.tapTimer) clearTimeout(LB.tapTimer);
    LB.tapTimer = setTimeout(function () {
      LB.tapTimer = null; LB.tapAt = 0;
      if (LB.z <= LB_FIT) lbTapAt(x);   /* 확대 중의 한 번 탭은 아무것도 하지 않는다 */
    }, 300);
  }

  function lbTapAt(clientX) {
    var n = S.lb.items.length;
    if (n < 2) { closeLb(); lbSwallowClick(); return; }
    var stage = $("lbStage");
    var rect = stage.getBoundingClientRect();
    var r = rect.width ? (clientX - rect.left) / rect.width : 0.5;
    if (r < 0.33) lbStep(-1);
    else if (r > 0.67) lbStep(1);
    else { closeLb(); lbSwallowClick(); }
  }

  function lbSlideOut(dir, dx) {
    var img = $("lbImg"), stage = $("lbStage");
    var w = stage.clientWidth || window.innerWidth || 320;
    img.style.transition = "transform .13s ease, opacity .13s ease";
    img.style.transform = "translateX(" + (dx == null ? dir * w * 0.45 : dx) + "px)";
    img.style.opacity = "0";
    LB.settle = setTimeout(function () {
      LB.settle = null;
      lbStep(dir);
    }, 120);
  }

  function lbPtDist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy) || 1;
  }
  function lbPtMid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  function bindLbGestures() {
    var stage = $("lbStage"), img = $("lbImg");
    if (!stage || !img) return;

    stage.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      LB.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      var ids = Object.keys(LB.ptrs);

      if (ids.length === 2) {
        /* 두 번째 손가락 = 핀치 시작. 한 손가락 스와이프는 버린다 */
        if (LB.settle) { clearTimeout(LB.settle); LB.settle = null; }
        if (LB.tapTimer) { clearTimeout(LB.tapTimer); LB.tapTimer = null; }
        LB.tapAt = 0;
        LB.drag = null;
        var a = LB.ptrs[ids[0]], b = LB.ptrs[ids[1]], m = lbPtMid(a, b);
        LB.pinch = { d0: lbPtDist(a, b), z0: LB.z, mx: m.x, my: m.y, px0: LB.px, py0: LB.py };
        img.classList.remove("inL", "inR");
        img.style.transition = "none";
        img.style.opacity = "";
        return;
      }
      if (ids.length > 2 || LB.pinch) return;

      if (LB.z > LB_FIT) {
        /* 확대 상태: 한 손가락 = 사진 이동 */
        LB.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px0: LB.px, py0: LB.py, pan: true, t: Date.now(), moved: false };
        img.style.transition = "none";
        return;
      }

      if (LB.settle) { clearTimeout(LB.settle); LB.settle = null; }
      LB.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), dx: 0, moved: false, pan: false };
      img.classList.remove("inL", "inR");
      img.style.transition = "none";
      img.style.transform = "";
      img.style.opacity = "";
    });

    stage.addEventListener("pointermove", function (e) {
      if (!LB.ptrs[e.pointerId]) return;
      LB.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(LB.ptrs);

      if (LB.pinch && ids.length >= 2) {
        var p = LB.pinch;
        var a = LB.ptrs[ids[0]], b = LB.ptrs[ids[1]];
        var z = p.z0 * (lbPtDist(a, b) / p.d0);
        if (z > LB_MAX) z = LB_MAX;
        if (z < 1) z = 1 - (1 - z) * 0.4;          /* 1배 아래로는 저항을 준다 */
        var m = lbPtMid(a, b);
        var r = stage.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var px = (m.x - cx) - ((p.mx - cx - p.px0) * (z / p.z0));
        var py = (m.y - cy) - ((p.my - cy - p.py0) * (z / p.z0));
        var c = lbClampPan(z, px, py);
        LB.z = z; LB.px = c.x; LB.py = c.y;
        lbApply(false);
        return;
      }

      var d = LB.drag;
      if (!d || d.id !== e.pointerId) return;

      if (d.pan) {
        /* 확대 상태의 한 손가락 이동 */
        var ddx = e.clientX - d.x, ddy = e.clientY - d.y;
        if (!d.moved && Math.max(Math.abs(ddx), Math.abs(ddy)) > 4) d.moved = true;
        var cp = lbClampPan(LB.z, d.px0 + ddx, d.py0 + ddy);
        LB.px = cp.x; LB.py = cp.y;
        lbApply(false);
        return;
      }

      var dy = e.clientY - d.y;
      d.dx = e.clientX - d.x;
      /* 손가락이 9px 넘게 움직였으면 탭이 아니라 드래그로 본다(세로 포함) */
      if (!d.moved && Math.max(Math.abs(d.dx), Math.abs(dy)) > 9) d.moved = true;
      if (!d.moved || Math.abs(d.dx) <= Math.abs(dy)) return;
      var multi = S.lb.items.length > 1;
      var pull = d.dx * (multi ? 0.9 : 0.28);   /* 사진이 한 장뿐이면 저항을 준다 */
      img.style.transform = "translateX(" + pull + "px)";
      img.style.opacity = String(Math.max(0.5, 1 - Math.abs(d.dx) / 520));
    });

    function lbEnd(e) {
      if (!LB.ptrs[e.pointerId]) return;
      var wasPinch = !!LB.pinch;
      delete LB.ptrs[e.pointerId];
      var ids = Object.keys(LB.ptrs);

      if (wasPinch) {
        if (ids.length >= 2) return;              /* 아직 두 손가락이 남아 있다 */
        LB.pinch = null;
        LB.drag = null;
        if (LB.z < LB_FIT) lbResetZoom(true);     /* 1배 미만이면 1배로 복귀 */
        else {
          var c0 = lbClampPan(LB.z, LB.px, LB.py);
          LB.px = c0.x; LB.py = c0.y;
          lbApply(true);
        }
        return;
      }

      var d = LB.drag;
      if (!d || d.id !== e.pointerId) return;
      LB.drag = null;

      if (d.pan) {
        /* 확대 중에는 이동만 한다 — 넘기기·닫기 없음. 짧은 탭은 두 번 탭(1배 복귀)만 받는다 */
        var c1 = lbClampPan(LB.z, LB.px, LB.py);
        LB.px = c1.x; LB.py = c1.y;
        lbApply(true);
        if (!d.moved && (Date.now() - d.t) < 400) lbHandleTap(e.clientX, e.clientY);
        return;
      }

      var multi = S.lb.items.length > 1;
      var stageW = stage.clientWidth || window.innerWidth || 320;
      var thr = Math.min(72, stageW * 0.18);
      var tapped = !d.moved && (Date.now() - d.t) < 700;

      if (d.moved && multi && Math.abs(d.dx) >= thr) {
        var dir = d.dx < 0 ? 1 : -1;
        lbSlideOut(dir, d.dx < 0 ? -stageW * 0.45 : stageW * 0.45);
        return;
      }
      /* 임계값에 못 미친 드래그는 제자리로 */
      img.style.transition = "transform .17s ease, opacity .17s ease";
      img.style.transform = "";
      img.style.opacity = "";
      if (tapped) lbHandleTap(e.clientX, e.clientY);
    }

    stage.addEventListener("pointerup", lbEnd);
    stage.addEventListener("pointercancel", function (e) {
      if (!LB.ptrs[e.pointerId]) return;
      delete LB.ptrs[e.pointerId];
      if (LB.pinch) {
        LB.pinch = null;
        LB.drag = null;
        if (LB.z < LB_FIT) lbResetZoom(true);
        else {
          var c = lbClampPan(LB.z, LB.px, LB.py);
          LB.px = c.x; LB.py = c.y;
          lbApply(true);
        }
        return;
      }
      var d = LB.drag;
      if (!d || d.id !== e.pointerId) return;
      LB.drag = null;
      if (d.pan) {
        var c2 = lbClampPan(LB.z, LB.px, LB.py);
        LB.px = c2.x; LB.py = c2.y;
        lbApply(true);
        return;
      }
      img.style.transition = "transform .17s ease, opacity .17s ease";
      img.style.transform = "";
      img.style.opacity = "";
    });

    /* 사진 바깥 여백(어두운 배경)을 눌러도 닫힌다 */
    $("lightbox").addEventListener("click", function (e) {
      if (e.target === $("lightbox")) closeLb();
    });

    /* 라이트박스가 열려 있는 동안에는 어떤 손가락 움직임도 뒷화면을 끌지 않는다 */
    document.addEventListener("touchmove", function (e) {
      if (lbOpen() && e.cancelable) e.preventDefault();
    }, { passive: false });
  }

  /* ================= 이력 ================= */
  function histArray(node) {
    var h = node.history || {};
    return Object.keys(h).map(function (k) { return { key: k, at: h[k].savedAt || h[k].at || +(k.slice(1)), item: h[k] }; })
      .sort(function (a, b) { return b.at - a.at; });
  }
  function renderHistory(id) {
    var node = getRecipe(id);
    if (!node) return;
    var orig = node.original || {};
    $("origInfo").innerHTML = "등록 " + C.esc(C.fmtTime(orig.at)) + " · " + C.esc(C.summary(orig.doc || {})) +
      "<br>원본은 무엇을 해도 바뀌지 않습니다.";
    var hist = histArray(node);
    $("histN").textContent = String(hist.length);
    $("histList").innerHTML = hist.length ? hist.map(function (h) {
      var act = h.item && h.item.action === "restore" ? "되돌리기 전" : "수정 전";
      return '<div class="hrow"><span class="when">' + C.esc(C.fmtTime(h.at)) + "</span>" +
        '<span class="what">' + C.esc(act + " · " + C.summary(h.item.doc || {})) + "</span>" +
        '<button data-h="' + C.esc(h.key) + '">이 시점으로</button></div>';
    }).join("") : '<p class="msg">아직 수정 이력이 없습니다. 편집해 저장하면 그 전 본이 여기에 쌓입니다.</p>';
    $("histList").querySelectorAll("[data-h]").forEach(function (b) {
      b.onclick = function () { restoreFrom(id, b.getAttribute("data-h")); };
    });
    $("btnRestore2").onclick = function () { restoreOriginal(id); };
  }

  function pushHistory(id, doc, action) {
    var ts = Date.now();
    return fbSet(PATH + "/recipes/" + id + "/history/" + C.histKey(ts), {
      doc: C.normDoc(doc), at: ts, savedAt: ts, action: action || "edit"
    });
  }

  function applyCurrent(id, doc, action) {
    var ts = Date.now();
    var node = getRecipe(id);
    var prev = node && node.current && node.current.doc;
    var chain = Promise.resolve(true);
    if (prev) chain = pushHistory(id, prev, action);
    return chain.then(function () {
      return fbSet(PATH + "/recipes/" + id + "/current", { doc: C.normDoc(doc), at: ts, by: "카일" });
    }).then(function () { return fbSet(PATH + "/recipes/" + id + "/updatedAt", ts); });
  }

  function restoreOriginal(id) {
    var node = getRecipe(id); if (!node) return;
    if (!node.original || !node.original.doc) { toast("원본이 없습니다"); return; }
    if (!confirm("이 레시피를 처음 등록한 원본 그대로 되돌립니다.\n지금 편집본은 수정 이력에 남습니다. 계속할까요?")) return;
    applyCurrent(id, node.original.doc, "restore").then(function () {
      toast("원본으로 되돌렸습니다");
      S.draft = null; S.draftId = null;
      toDetail(id);
    });
  }
  function restoreFrom(id, key) {
    var node = getRecipe(id); if (!node) return;
    var item = (node.history || {})[key];
    if (!item || !item.doc) { toast("이력을 찾지 못했습니다"); return; }
    if (!confirm("이 시점의 내용으로 되돌립니다.\n지금 편집본은 수정 이력에 남습니다. 계속할까요?")) return;
    applyCurrent(id, item.doc, "restore").then(function () {
      toast("되돌렸습니다");
      S.draft = null; S.draftId = null;
      toDetail(id);
    });
  }

  /* ================= 편집 ================= */
  function setPath(obj, path, val) {
    var p = path.split("."), cur = obj;
    for (var i = 0; i < p.length - 1; i++) {
      var k = p[i];
      if (cur[k] == null) cur[k] = /^\d+$/.test(p[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[p[p.length - 1]] = val;
  }

  function swatchRow(label, path, list, cur, hex) {
    return '<div class="ctl"><span class="lab">' + label + "</span>" + list.map(function (v) {
      var lbl = v === "none" ? "없음" : (C.COLOR_LABEL[v] || v);
      var dot = v === "none" ? "" : '<span class="d" style="background:' + (C.COLOR_HEX[v] || "#999") + '"></span>';
      return '<button type="button" class="sw' + (cur === v ? " on" : "") + '" data-p="' + path + '" data-v="' + v + '">' + dot + lbl + "</button>";
    }).join("") + "</div>";
  }

  function lineEditor(base, i, l, kind) {
    var p = base + "." + i;
    var html = '<div class="erow"><div class="ttl"><span class="idx">' + (i + 1) + "</span>" +
      '<span style="font-size:10.5px;color:#5f7b74">' + (kind === "step" ? "단계" : "줄") + "</span>" +
      '<button type="button" class="del" data-del="' + base + '" data-i="' + i + '">삭제</button></div>';
    if (kind === "step") {
      html += '<div class="two"><div class="fld"><label>번호</label><input type="text" data-p="' + p + '.no" value="' + C.esc(l.no) + '"></div>' +
        '<div class="fld"><label>앞줄 (예: 먹을 때)</label><input type="text" data-p="' + p + '.lead" value="' + C.esc(l.lead) + '"></div></div>' +
        '<div class="fld"><label>내용 (줄바꿈은 Enter)</label><textarea data-p="' + p + '.text" rows="2">' + C.esc(l.text) + "</textarea></div>";
    } else {
      html += '<div class="fld"><label>내용</label><input type="text" data-p="' + p + '.text" value="' + C.esc(l.text) + '"></div>';
    }
    html += swatchRow("글자색", p + ".color", C.COLORS, l.color);
    html += swatchRow("밑줄", p + ".underline", C.UNDERLINES, l.underline);
    html += '<div class="two"><div class="fld"><label>부분 밑줄 글자</label><input type="text" data-p="' + p + '.pu.text" value="' + C.esc(l.pu ? l.pu.text : "") + '" placeholder="예: 숙성시킨다"></div>' +
      '<div class="fld"><label>부분 밑줄 색</label><select data-p="' + p + '.pu.color">' +
      ["pink", "green", "red"].map(function (c) { return '<option value="' + c + '"' + ((l.pu && l.pu.color === c) ? " selected" : "") + ">" + C.COLOR_LABEL[c] + "</option>"; }).join("") +
      "</select></div></div>";
    html += '<div class="two"><div class="fld"><label>' + (kind === "step" ? "아래 주석" : "아래 주석") + '</label><input type="text" data-p="' + p + '.note" value="' + C.esc(l.note) + '" placeholder="예: 노릇노릇한 것 구매"></div>' +
      '<div class="fld"><label>주석 색</label><select data-p="' + p + '.noteColor">' +
      C.COLORS.map(function (c) { return '<option value="' + c + '"' + (l.noteColor === c ? " selected" : "") + ">" + C.COLOR_LABEL[c] + "</option>"; }).join("") + "</select></div></div>";
    if (kind === "step") {
      html += '<div class="fld"><label>말풍선 (비우면 없음)</label><input type="text" data-p="' + p + '.bubble" value="' + C.esc(l.bubble) + '" placeholder="예: 생략가능"></div>';
    }
    if (kind === "season") {
      html += '<div class="ctl"><span class="lab">연결선</span>' +
        '<button type="button" class="sw' + (l.group ? " on" : "") + '" data-toggle="' + p + '.group">' +
        (l.group ? "✓ 방부제 역할 묶음에 포함" : "방부제 역할 묶음에 넣기") + "</button></div>";
    }
    return html + "</div>";
  }

  function renderEditor() {
    if (!S.draft) return;
    var d = S.draft;
    var b = d.ingredients.box;
    var html = "";

    html += '<div class="esec"><h3>기본 정보</h3>' +
      '<div class="fld"><label>제목 (〈 〉 없이)</label><input type="text" data-p="title" value="' + C.esc(d.title) + '"></div>' +
      '<div class="two"><div class="fld"><label>나라별</label><select data-p="nation">' +
      C.NATIONS.slice(1).map(function (v) { return '<option' + (d.nation === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + "</select></div>" +
      '<div class="fld"><label>종류별</label><select data-p="kind">' +
      C.KINDS.slice(1).map(function (v) { return '<option' + (d.kind === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + "</select></div></div>" +
      '<div class="fld"><label>만든 사람</label><input type="text" data-p="by" value="' + C.esc(d.by) + '"></div>' +
      '<div class="ctl"><span class="lab">나뭇잎</span><button type="button" class="sw' + (d.leaf ? " on" : "") + '" data-toggle="leaf">' +
      (d.leaf ? "✓ 나뭇잎 포인트 보이기" : "나뭇잎 포인트 숨기기") + "</button></div></div>";

    html += '<div class="esec"><h3>재료 <span class="n">' + d.ingredients.items.length + "줄</span></h3>" +
      '<div class="fld"><label>머리글</label><input type="text" data-p="ingredients.label" value="' + C.esc(d.ingredients.label) + '"></div>' +
      d.ingredients.items.map(function (l, i) { return lineEditor("ingredients.items", i, l, "ing"); }).join("") +
      '<button type="button" class="addbtn" data-add="ingredients.items">＋ 재료 줄 추가</button></div>';

    html += '<div class="esec"><h3>양념 박스 <span class="n">' + b.lines.length + "줄</span></h3>" +
      '<div class="two"><div class="fld"><label>박스 제목</label><input type="text" data-p="ingredients.box.label" value="' + C.esc(b.label) + '"></div>' +
      '<div class="fld"><label>제목 색</label><select data-p="ingredients.box.labelColor">' +
      C.COLORS.map(function (c) { return '<option value="' + c + '"' + (b.labelColor === c ? " selected" : "") + ">" + C.COLOR_LABEL[c] + "</option>"; }).join("") + "</select></div></div>" +
      b.lines.map(function (l, i) { return lineEditor("ingredients.box.lines", i, l, "season"); }).join("") +
      '<button type="button" class="addbtn" data-add="ingredients.box.lines">＋ 양념 줄 추가</button>' +
      '<div class="two" style="margin-top:8px"><div class="fld"><label>연결선 라벨</label><input type="text" data-p="ingredients.box.group.label" value="' + C.esc(b.group.label) + '"></div>' +
      '<div class="fld"><label>라벨 색</label><select data-p="ingredients.box.group.color">' +
      C.COLORS.map(function (c) { return '<option value="' + c + '"' + (b.group.color === c ? " selected" : "") + ">" + C.COLOR_LABEL[c] + "</option>"; }).join("") + "</select></div></div></div>";

    html += '<div class="esec"><h3>만들기 <span class="n">' + d.steps.items.length + "단계</span></h3>" +
      '<div class="fld"><label>머리글</label><input type="text" data-p="steps.label" value="' + C.esc(d.steps.label) + '"></div>' +
      d.steps.items.map(function (s, i) { return lineEditor("steps.items", i, s, "step"); }).join("") +
      '<button type="button" class="addbtn" data-add="steps.items">＋ 만들기 단계 추가</button></div>';

    html += '<div class="esec"><h3>아래 팁 <span class="n">' + d.steps.tips.length + "줄</span></h3>" +
      d.steps.tips.map(function (t, i) {
        return '<div class="erow"><div class="two" style="grid-template-columns:1fr auto"><div class="fld" style="margin:0"><label>팁 ' + (i + 1) + '</label><input type="text" data-p="steps.tips.' + i + '" value="' + C.esc(typeof t === "string" ? t : t.text) + '"></div>' +
          '<div class="fld" style="margin:0;justify-content:flex-end"><label>&nbsp;</label><button type="button" class="sw" data-del="steps.tips" data-i="' + i + '">삭제</button></div></div></div>';
      }).join("") +
      '<button type="button" class="addbtn" data-add="steps.tips">＋ 팁 추가</button></div>';

    html += '<div class="esec"><h3>참고 사진 · 원본</h3><p class="msg">원본 스캔 ' +
      ((d.scans && d.scans.length ? d.scans.length : (d.originalScan ? 1 : 0)) + "장") + " · 참고 사진 " + d.samples.length + "장<br>사진은 이번 시범판에서 파일로 고정되어 있습니다.</p></div>";

    $("editBody").innerHTML = html;
  }

  /* 팁은 색·강조를 담은 객체일 수 있으므로 글자만 바꿔 준다 */
  function setDraftPath(p, val) {
    var m = /^steps\.tips\.(\d+)$/.exec(p);
    if (m) {
      var cur = (S.draft.steps.tips || [])[+m[1]];
      if (cur && typeof cur === "object") { cur.text = val; return; }
    }
    setPath(S.draft, p, val);
  }

  function bindEditor() {
    var body = $("editBody");
    body.addEventListener("input", function (e) {
      var el = e.target;
      var p = el.getAttribute && el.getAttribute("data-p");
      if (!p || !S.draft) return;
      setDraftPath(p, el.value);
    });
    body.addEventListener("change", function (e) {
      var el = e.target;
      var p = el.getAttribute && el.getAttribute("data-p");
      if (!p || !S.draft) return;
      setDraftPath(p, el.value);
    });
    body.addEventListener("click", function (e) {
      var el = e.target.closest ? e.target.closest("[data-p],[data-add],[data-del],[data-toggle]") : null;
      if (!el) return;
      if (el.hasAttribute("data-add")) {
        var base = el.getAttribute("data-add");
        var arr = base.split(".").reduce(function (o, k) { return o[k]; }, S.draft);
        arr.push(base === "steps.items" ? C.blankStep(String(arr.length + 1)) :
          (base === "steps.tips" ? "" : C.blankLine("")));
        renderEditor(); toast("한 줄 추가했습니다");
        return;
      }
      if (el.hasAttribute("data-del")) {
        var base2 = el.getAttribute("data-del");
        var i = +el.getAttribute("data-i");
        var arr2 = base2.split(".").reduce(function (o, k) { return o[k]; }, S.draft);
        if (arr2.length <= 1 && base2 !== "steps.tips") { toast("최소 한 줄은 남겨야 합니다"); return; }
        arr2.splice(i, 1);
        renderEditor();
        return;
      }
      if (el.hasAttribute("data-toggle")) {
        var tp = el.getAttribute("data-toggle");
        var cur = tp.split(".").reduce(function (o, k) { return o[k]; }, S.draft);
        setPath(S.draft, tp, !cur);
        renderEditor();
        return;
      }
      var p = el.getAttribute("data-p"), v = el.getAttribute("data-v");
      if (!p) return;
      setPath(S.draft, p, v);
      var ctl = el.parentNode;
      Array.prototype.forEach.call(ctl.querySelectorAll(".sw"), function (b) { b.classList.remove("on"); });
      el.classList.add("on");
    });
  }

  function saveDraft() {
    if (!S.draft) return;
    var d = C.normDoc(S.draft);
    if (!d.title.trim()) { toast("제목을 적어 주세요"); return; }
    var id = S.curId || ("r" + Date.now().toString(36));
    var node = getRecipe(id);
    var ts = Date.now();
    var chain = Promise.resolve(true);
    if (node && node.current && node.current.doc) chain = pushHistory(id, node.current.doc, "edit");
    chain.then(function () {
      return fbSet(PATH + "/recipes/" + id + "/current", { doc: d, at: ts, by: "카일" });
    }).then(function () {
      if (!node) {
        return fbSet(PATH + "/recipes/" + id + "/original", { doc: d, at: ts, note: "최초 등록 원본 — 고칠 수 없음" })
          .then(function () { return fbSet(PATH + "/recipes/" + id + "/createdAt", ts); });
      }
      return true;
    }).then(function () {
      return fbSet(PATH + "/recipes/" + id + "/updatedAt", ts);
    }).then(function () {
      if (S.demo) { toast("오프라인입니다 — 저장되지 않았습니다"); }
      else toast(node ? "저장했습니다" : "새 레시피를 만들었습니다");
      S.draft = null; S.draftId = null;
      toDetail(id);
    });
  }

  /* ================= 새 레시피 · 삭제 ================= */
  function newRecipe() {
    var title = prompt("새 레시피 제목을 적어 주세요\n(〈 〉 없이, 예: 어머니 된장찌개)", "");
    if (title == null) return;
    title = title.trim();
    if (!title) { toast("제목이 필요합니다"); return; }
    var d = C.blankDoc(title);
    d.steps.items = [C.blankStep("1")];
    S.draft = JSON.parse(JSON.stringify(d));
    S.draftId = "__new__";
    S.curId = null;
    $("editTitle").textContent = "새 레시피";
    renderEditor();
    showView("edit");
  }

  function deleteCurrent() {
    var id = S.curId; if (!id) return;
    var node = getRecipe(id);
    if (!node) return;
    if (!confirm("이 레시피를 목록에서 지웁니다.\n휴지통으로 옮겨 나중에 되살릴 수 있습니다. 계속할까요?")) return;
    fbSet(PATH + "/trash/" + id, { node: node, at: Date.now() }).then(function () {
      return fbRemove(PATH + "/recipes/" + id);
    }).then(function () { toast("휴지통으로 옮겼습니다"); go("#/"); });
  }

  /* ================= 공유 ================= */
  function shareUrl() { return location.origin + location.pathname + "?mode=view"; }
  function copyShare() {
    var url = shareUrl();
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = url; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) toast("친구 공유 링크를 복사했습니다"); else window.prompt("이 링크를 복사해 보내세요", url);
      } catch (e) { window.prompt("이 링크를 복사해 보내세요", url); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { toast("친구 공유 링크를 복사했습니다"); }, fallback);
    } else fallback();
  }

  /* ================= 시작 ================= */
  function boot() {
    document.body.classList.toggle("viewonly", VIEW_ONLY);
    /* 목록 카드 배치 비교용 — 주소에 ?list=b 를 붙이면 2열 카드(B안)로 보인다 */
    if (/[?&]list=b(?:&|$)/.test(location.search)) document.body.classList.add("list-b");
    $("subline").textContent = VIEW_ONLY ? "친구에게 공유된 조회 전용 화면" : "손글씨 레시피 보물함";
    loadSort();
    renderSortHead();
    renderFilters();
    bindEditor();

    $("btnShare").onclick = copyShare;
    /* 상단 제목을 누르면 첫 화면으로 */
    var brand = document.querySelector(".brand");
    if (brand) {
      brand.style.cursor = "pointer";
      brand.onclick = function () { go("#/"); };
    }
    var rbtn = $("btnRoulette");
    if (rbtn) rbtn.onclick = function () { go("#/roulette"); };
    $("footShare").onclick = function (e) { if (VIEW_ONLY) { e.preventDefault(); copyShare(); } };
    $("btnBack").onclick = function () { var t = S.backTo === "#/roulette" ? "#/roulette" : "#/"; S.backTo = null; go(t); };
    $("btnEdit").onclick = function () {
      if (!S.curId) return;
      S.draft = JSON.parse(JSON.stringify(C.normDoc(getRecipe(S.curId).current.doc)));
      S.draftId = S.curId;
      renderEditor(); showView("edit");
    };
    $("btnHistory").onclick = function () { if (S.curId) go("#/r/" + encodeURIComponent(S.curId) + "/history"); };
    $("btnFav").onclick = function () { if (S.curId) toggleFav(S.curId); };
    /* 추천 카드·즐겨찾기 칩·목록 카드 — 어느 부분을 눌러도 그 레시피로 간다 */
    $("recBox").addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a,button")) return;   /* 안쪽 링크·버튼은 그대로 */
      if (S.rec && S.rec.main) go("#/r/" + encodeURIComponent(S.rec.main.id));
    });
    $("favBox").addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("a,button")) return;
      var chip = e.target.closest ? e.target.closest(".favchip") : null;
      var href = chip && chip.getAttribute("href");
      if (href) go(href);
    });
    $("grid").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-star]") : null;
      if (b) {
        /* 카드 위에 겹친 하트는 이동하지 않고 토글만 */
        e.preventDefault();
        e.stopPropagation();
        toggleFav(b.getAttribute("data-star"));
        return;
      }
      if (e.target.closest && e.target.closest("a")) return;   /* 카드 링크는 원래대로 */
      var card = e.target.closest ? e.target.closest(".card") : null;
      var id = card && card.getAttribute("data-id");
      if (id) go("#/r/" + encodeURIComponent(id));
    });
    $("btnRestore").onclick = function () { if (S.curId) restoreOriginal(S.curId); };
    $("btnDelete").onclick = deleteCurrent;
    $("btnHistBack").onclick = function () { if (S.curId) toDetail(S.curId); };
    $("btnEditCancel").onclick = function () {
      S.draft = null; S.draftId = null;
      if (S.curId) toDetail(S.curId); else go("#/");
    };
    $("btnEditReset").onclick = function () {
      if (!S.curId) { toast("새 레시피는 원래대로 되돌릴 수 없습니다"); return; }
      var node = getRecipe(S.curId);
      var orig = node && node.original && node.original.doc;
      if (!orig) { toast("원본이 없습니다"); return; }
      S.draft = JSON.parse(JSON.stringify(C.normDoc(orig)));
      renderEditor(); toast("원본 내용을 불러왔습니다 — 저장을 눌러야 반영됩니다");
    };
    $("btnSave").onclick = saveDraft;
    $("fabNew").onclick = newRecipe;

    var q = $("q");
    var qTimer = null;
    q.addEventListener("input", function () {
      $("qClear").hidden = !q.value;
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { S.q = q.value; renderList(); }, 120);
    });
    $("qClear").onclick = function () { q.value = ""; S.q = ""; $("qClear").hidden = true; renderList(); q.focus(); };

    $("lbClose").onclick = function () { closeLb(false); };
    $("lbPrev").onclick = function (e) { e.stopPropagation(); lbStep(-1); };
    $("lbNext").onclick = function (e) { e.stopPropagation(); lbStep(1); };
    bindLbGestures();
    document.addEventListener("keydown", function (e) {
      if ($("lightbox").hidden) return;
      if (e.key === "Escape") closeLb();
      if (e.key === "ArrowLeft") lbStep(-1);
      if (e.key === "ArrowRight") lbStep(1);
    });

    window.addEventListener("hashchange", route);
    /* 라이트박스가 열려 있을 때의 뒤로가기(안드로이드 하단 버튼 포함)는 라이트박스만 닫는다 */
    window.addEventListener("popstate", function () {
      if (lbOpen()) { LB.pushed = false; closeLb(true); }
    });
    window.RC_TOAST = toast;
    /* 라우터보다 먼저 노출 — 첫 화면이 #/roulette 로 바로 열려도 돌림판이 그려지도록 */
    window.RC_APP = { S: S, C: C, seed: seed, saveDraft: saveDraft, route: route, shareUrl: shareUrl };
    route();
    startFirebase();
    loadWeather();
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") loadWeather();
    });
    if (VIEW_ONLY) setSync();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

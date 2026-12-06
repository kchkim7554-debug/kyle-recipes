"use strict";
/* =====================================================================
   🍲 정호엄마 레시피 — app.js (2026-12-06)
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
    recipes: {}, trash: {}, q: "", nation: "전체", kind: "전체",
    curId: null, draft: null, draftId: null, restored: false,
    lb: { items: [], i: 0 }, view: "list"
  };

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
      out.push(d);
    });
    return out;
  }
  function getRecipe(id) { var r = S.recipes[id]; return r ? r : null; }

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
      S.loaded = true;
      S.demo = false;
      setSync();
      if (!Object.keys(S.recipes).length && !VIEW_ONLY && !S.seeding) seed();
      renderCurrent();
    }, function () { startDemo("읽기 실패"); });
    setTimeout(function () { if (!S.loaded) startDemo("응답 없음"); }, 9000);
  }

  function startDemo(reason) {
    if (S.demo) return;
    S.demo = true; S.loaded = true; S.db = null;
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
    if (S.recipes[C.SEED_ID] && S.recipes[C.SEED_ID].original) return;
    seeding = true;
    var ts = Date.now();
    var doc = C.normDoc(C.HWANGTAE);
    var base = PATH + "/recipes/" + C.SEED_ID;
    fbSet(PATH + "/schema", 1).then(function () {
      return fbSet(base + "/original", { doc: doc, at: ts, note: "최초 등록 원본 — 고칠 수 없음" });
    }).then(function () {
      return fbSet(base + "/current", { doc: doc, at: ts, by: "정호 엄마" });
    }).then(function () {
      return fbSet(base + "/createdAt", ts);
    }).then(function () {
      return fbSet(base + "/updatedAt", ts);
    }).then(function () {
      seeding = false;
      toast("〈황태 장아찌〉 원본을 등록했습니다");
    });
  }

  /* ================= 화면 전환 ================= */
  function showView(name) {
    S.view = name;
    $("viewList").hidden = name !== "list";
    $("viewDetail").hidden = name !== "detail";
    $("viewEdit").hidden = name !== "edit";
    $("viewHistory").hidden = name !== "history";
    $("fabNew").hidden = VIEW_ONLY || name !== "list";
    document.body.classList.toggle("viewonly", VIEW_ONLY);
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }

  function parseHash() {
    var h = (location.hash || "").replace(/^#\/?/, "");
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
    if (r.view === "list") { S.curId = null; showView("list"); renderList(); return; }
    var node = getRecipe(r.id);
    if (!node) {
      if (!S.loaded) { S.curId = r.id; return; }
      toast("레시피를 찾지 못했습니다");
      go("#/"); return;
    }
    S.curId = r.id;
    if (r.view === "detail") { renderDetail(r.id); showView("detail"); }
    else if (r.view === "edit") { if (S.draftId !== r.id) { S.draft = JSON.parse(JSON.stringify(C.normDoc(node.current.doc))); S.draftId = r.id; } renderEditor(); showView("edit"); }
    else if (r.view === "history") { renderHistory(r.id); showView("history"); }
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

  function thumbOf(d) {
    if (d.originalScan) return d.originalScan;
    if (d.samples && d.samples.length) return d.samples[0].src;
    return "";
  }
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
    var list = C.sortDocs(all.filter(function (d) {
      return C.matches(d, { q: S.q, nation: S.nation, kind: S.kind });
    }));
    var grid = $("grid");
    grid.innerHTML = list.map(function (d) {
      var t = thumbOf(d);
      var first = d.ingredients.items.map(function (x) { return x.text; }).join(" · ");
      return '<a class="card" href="#/r/' + encodeURIComponent(d.id) + '" data-id="' + C.esc(d.id) + '">' +
        '<span class="thumb' + (t && t === d.originalScan ? " scan" : "") + '">' + (t ? '<img src="' + C.esc(t) + '" alt="" loading="lazy">' : "") +
        (d.samples && d.samples.length ? '<span class="tag">사진 ' + d.samples.length + "장</span>" : "") + "</span>" +
        '<span class="body"><h3>〈 ' + C.esc(d.title) + " 〉</h3>" +
        '<span class="meta">' + C.esc(d.nation) + " · " + C.esc(d.kind) + "</span>" +
        '<span class="prev">' + C.esc(first || d.steps.items.map(function (s) { return s.text; }).join(" ").slice(0, 60)) + "</span>" +
        "</span></a>";
    }).join("");
    $("empty").hidden = list.length > 0;
    if (!list.length && all.length) {
      $("empty").innerHTML = '<span class="big">🔍</span>조건에 맞는 레시피가 없어요.<br>검색어나 분류를 바꿔 보세요.';
      $("empty").hidden = false;
    } else if (!all.length) {
      $("empty").innerHTML = '<span class="big">🍲</span>아직 담긴 레시피가 없어요.<br>' +
        (VIEW_ONLY ? "정호 엄마의 첫 레시피를 기다리는 중입니다." : "아래 <b>＋ 새 레시피</b>로 첫 장을 올려 주세요.");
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
      '<span class="' + ul + '">' + C.inlineHtml(l.text, l.pu) + "</span></p>" +
      (l.note ? '<p class="' + (cls === "sline" ? "sline-note" : "note") + " c-" + l.noteColor + '">' + C.esc(l.note) + "</p>" : "");
  }
  function stepText(s, text) {
    var ul = s.underline && s.underline !== "none" ? "u u-" + s.underline : "";
    return '<span class="' + ul + '">' + C.inlineHtml(text, s.pu) + "</span>";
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
      if (s.lead) {
        return '<div class="step">' +
          '<p class="stxt c-' + s.color + '">' + no + ". " + C.esc(s.lead) + "</p>" +
          '<div class="bubble-row" style="padding-left:16px">' +
          (s.bubble ? '<span class="bubble">' + C.esc(s.bubble) + "</span>" : "") +
          '<p class="stxt c-' + s.color + '">' + stepText(s, s.text) + "</p></div>" +
          (s.note ? '<p class="note c-' + s.noteColor + '" style="padding-left:16px">' + C.esc(s.note) + "</p>" : "") +
          "</div>";
      }
      return '<div class="step">' +
        '<p class="stxt c-' + s.color + '">' + no + ". " + stepText(s, s.text) + "</p>" +
        (s.note ? '<p class="note c-' + s.noteColor + '">' + C.esc(s.note) + "</p>" : "") +
        "</div>";
    }).join("");
  }

  function renderDetail(id) {
    var node = getRecipe(id);
    if (!node) return;
    var d = C.normDoc(node.current.doc);
    var ing = d.ingredients, st = d.steps;
    var body = $("detailBody");
    body.innerHTML =
      '<div class="paper">' +
      '<h2 class="r-title">〈 ' + C.esc(d.title) + " 〉</h2>" +
      '<p class="r-sub">' + C.esc(d.nation) + ' · ' + C.esc(d.kind) + '<span class="dot">·</span>' + C.esc(d.by) + " 손글씨 원본</p>" +
      '<div class="sheet2">' +
      '<div class="col-left"><div class="colhead-row"><h3 class="colhead">' + C.esc(ing.label) + "</h3>" +
      (d.leaf ? '<img class="leaf-deco" src="leaf.svg" alt="">' : "") + "</div>" +
      ing.items.map(function (l) { return lineHtml(l, "ing"); }).join("") +
      '<div class="sbox-wrap">' + seasoningHtml(ing.box) + "</div></div>" +
      '<div class="col-right"><div class="colhead-row"><h3 class="colhead">' + C.esc(st.label) + "</h3></div>" +
      stepsHtml(st) +
      (st.tips.length ? '<ul class="tips">' + st.tips.map(function (t) { return "<li>" + C.esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      "</div></div></div>" +
      (d.samples.length ?
        '<div class="sec"><h3>📷 참고 사진 <span style="color:#8aa8a0;font-weight:700">' + d.samples.length + "장</span></h3>" +
        '<p class="hint">인터넷에서 찾은 다른 집 황태 장아찌 사진입니다. 눌러서 크게 보세요.</p>' +
        '<div class="gal" id="gal">' + d.samples.map(function (s, i) {
          return '<button data-i="' + i + '"><img src="' + C.esc(s.src) + '" alt="참고 사진 ' + (i + 1) + '" loading="lazy"></button>';
        }).join("") + "</div></div>" : "") +
      (d.originalScan ?
        '<div class="sec"><h3>🖋 원본 스캔</h3><div class="orig">' +
        '<img src="' + C.esc(d.originalScan) + '" alt="원본 손글씨 스캔">' +
        '<div class="t"><b>정호 엄마가 직접 쓴 원본</b>등록할 때 찍은 사진 그대로입니다. 수정해도 이 사진은 남습니다.<br>' +
        '<button class="btnline" id="btnScan">원본 스캔 크게 보기</button></div></div></div>' : "") +
      '<p class="msg">' + (S.demo ? "오프라인 예시 화면입니다." : (VIEW_ONLY ? "정호 엄마가 친구에게 열어 준 조회 전용 화면입니다. 고칠 수 없습니다." : "같은 링크를 연 사람과 실시간으로 같은 내용을 봅니다.")) + "</p>";

    var gal = $("gal");
    if (gal) {
      Array.prototype.forEach.call(gal.children, function (b) {
        b.onclick = function () {
          var i = +b.getAttribute("data-i");
          openLb(d.samples.map(function (s, k) { return { src: s.src, caption: s.credit + " · 참고 사진 " + (k + 1) }; }), i);
        };
      });
    }
    var bs = $("btnScan");
    if (bs) bs.onclick = function () { openLb([{ src: d.originalScan, caption: "정호 엄마 손글씨 원본 스캔" }], 0); };
    $("btnRestore").style.display = VIEW_ONLY ? "none" : "";
    $("btnEdit").style.display = VIEW_ONLY ? "none" : "";
    $("btnHistory").style.display = VIEW_ONLY ? "none" : "";
  }

  /* ================= 라이트박스 ================= */
  function openLb(items, i) {
    S.lb.items = items || []; S.lb.i = i || 0;
    drawLb();
    $("lightbox").hidden = false;
  }
  function drawLb() {
    var it = S.lb.items[S.lb.i];
    if (!it) return;
    $("lbImg").src = it.src;
    $("lbCap").textContent = it.caption || "";
    var multi = S.lb.items.length > 1;
    $("lbPrev").hidden = !multi; $("lbNext").hidden = !multi;
    $("lbPrev").textContent = "‹ 이전 (" + ((S.lb.i + S.lb.items.length - 1) % S.lb.items.length + 1) + "/" + S.lb.items.length + ")";
    $("lbNext").textContent = "다음 (" + ((S.lb.i + 1) % S.lb.items.length + 1) + "/" + S.lb.items.length + ") ›";
  }
  function closeLb() { $("lightbox").hidden = true; }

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
        return '<div class="erow"><div class="two" style="grid-template-columns:1fr auto"><div class="fld" style="margin:0"><label>팁 ' + (i + 1) + '</label><input type="text" data-p="steps.tips.' + i + '" value="' + C.esc(t) + '"></div>' +
          '<div class="fld" style="margin:0;justify-content:flex-end"><label>&nbsp;</label><button type="button" class="sw" data-del="steps.tips" data-i="' + i + '">삭제</button></div></div></div>';
      }).join("") +
      '<button type="button" class="addbtn" data-add="steps.tips">＋ 팁 추가</button></div>';

    html += '<div class="esec"><h3>참고 사진 · 원본</h3><p class="msg">원본 스캔 ' +
      (d.originalScan ? "1장" : "없음") + " · 참고 사진 " + d.samples.length + "장<br>사진은 이번 시범판에서 파일로 고정되어 있습니다.</p></div>";

    $("editBody").innerHTML = html;
  }

  function bindEditor() {
    var body = $("editBody");
    body.addEventListener("input", function (e) {
      var el = e.target;
      var p = el.getAttribute && el.getAttribute("data-p");
      if (!p || !S.draft) return;
      setPath(S.draft, p, el.value);
    });
    body.addEventListener("change", function (e) {
      var el = e.target;
      var p = el.getAttribute && el.getAttribute("data-p");
      if (!p || !S.draft) return;
      setPath(S.draft, p, el.value);
    });
    body.addEventListener("click", function (e) {
      var el = e.target.closest ? e.target.closest("[data-p],[data-add],[data-del],[data-toggle]") : null;
      if (!el) return;
      if (el.hasAttribute("data-add")) {
        var base = el.getAttribute("data-add");
        var arr = base.split(".").reduce(function (o, k) { return o[k]; }, S.draft);
        arr.push(base === "steps.items" ? C.blankStep(String(arr.length + 1)) : C.blankLine(""));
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
    $("subline").textContent = VIEW_ONLY ? "친구에게 공유된 조회 전용 화면" : "손글씨 레시피 보물함";
    renderFilters();
    bindEditor();

    $("btnShare").onclick = copyShare;
    $("footShare").onclick = function (e) { if (VIEW_ONLY) { e.preventDefault(); copyShare(); } };
    $("btnBack").onclick = function () { go("#/"); };
    $("btnEdit").onclick = function () {
      if (!S.curId) return;
      S.draft = JSON.parse(JSON.stringify(C.normDoc(getRecipe(S.curId).current.doc)));
      S.draftId = S.curId;
      renderEditor(); showView("edit");
    };
    $("btnHistory").onclick = function () { if (S.curId) go("#/r/" + encodeURIComponent(S.curId) + "/history"); };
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

    $("lbClose").onclick = closeLb;
    $("lbPrev").onclick = function () { S.lb.i = (S.lb.i + S.lb.items.length - 1) % S.lb.items.length; drawLb(); };
    $("lbNext").onclick = function () { S.lb.i = (S.lb.i + 1) % S.lb.items.length; drawLb(); };
    document.addEventListener("keydown", function (e) {
      if ($("lightbox").hidden) return;
      if (e.key === "Escape") closeLb();
      if (e.key === "ArrowLeft") $("lbPrev").click();
      if (e.key === "ArrowRight") $("lbNext").click();
    });

    window.addEventListener("hashchange", route);
    window.RC_TOAST = toast;
    route();
    startFirebase();
    if (VIEW_ONLY) setSync();
    window.RC_APP = { S: S, C: C, seed: seed, saveDraft: saveDraft, route: route, shareUrl: shareUrl };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

"use strict";
/* =====================================================================
   🍲 정호엄마 레시피 — core.js
   화면·Firebase 와 상관없는 순수 부분: 분류 목록, 문서 정규화, 검색,
   원본 서식(부분 밑줄·주석) HTML, 시드 데이터.
   app.js 가 window.RC_CORE 로 쓴다. 브라우저 콘솔에서 window.RC_CORE 로 검사 가능.
   ===================================================================== */
var RC_CORE = (function () {

  var NATIONS = ["전체", "한식", "일식", "중식", "양식", "기타"];
  var KINDS = ["전체", "장아찌·절임", "밑반찬", "국·찌개", "메인요리", "양념·소스", "간식·기타"];
  var COLORS = ["ink", "green", "pink", "red"];
  var UNDERLINES = ["none", "green", "pink"];

  var COLOR_LABEL = { ink: "검정", green: "초록", pink: "분홍", red: "빨강" };
  var COLOR_HEX = { ink: "#141a1f", green: "#237a4b", pink: "#b42b86", red: "#c1272d" };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function str(v, d) { return (v == null || v === "") ? (d == null ? "" : d) : String(v); }
  function oneOf(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }

  /* ---------- 문서 기본형 ---------- */
  function blankLine(text) {
    return { text: str(text), color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false };
  }
  function blankStep(no) {
    return { no: str(no, ""), lead: "", text: "", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" };
  }
  function blankDoc(title) {
    return {
      v: 1,
      title: str(title, "새 레시피"),
      nation: "한식",
      kind: "밑반찬",
      by: "정호 엄마",
      leaf: true,
      ingredients: {
        label: "재료",
        items: [blankLine("1. ")],
        box: {
          label: "* 양념",
          labelColor: "red",
          lines: [blankLine("")],
          group: { label: "방부제 역할", color: "pink", lineColor: "purple" }
        }
      },
      steps: {
        label: "만들기",
        items: [blankStep("1")],
        tips: []
      },
      samples: [],
      originalScan: ""
    };
  }

  function normPu(pu) {
    if (!pu || !str(pu.text).trim()) return null;
    return { text: String(pu.text), color: oneOf(pu.color, COLORS, "pink") };
  }
  function normLine(l) {
    l = l || {};
    return {
      text: str(l.text),
      color: oneOf(l.color, COLORS, "ink"),
      underline: oneOf(l.underline, UNDERLINES, "none"),
      pu: normPu(l.pu),
      note: str(l.note),
      noteColor: oneOf(l.noteColor, COLORS, "pink"),
      group: !!l.group
    };
  }
  function normStep(s, i) {
    s = s || {};
    return {
      no: str(s.no, String(i + 1)),
      lead: str(s.lead),
      text: str(s.text),
      color: oneOf(s.color, COLORS, "ink"),
      underline: oneOf(s.underline, UNDERLINES, "none"),
      pu: normPu(s.pu),
      note: str(s.note),
      noteColor: oneOf(s.noteColor, COLORS, "pink"),
      bubble: str(s.bubble)
    };
  }
  function normDoc(d) {
    d = d || {};
    var ing = d.ingredients || {}, st = d.steps || {}, box = ing.box || {};
    return {
      v: 1,
      title: str(d.title, "제목 없음"),
      nation: oneOf(d.nation, NATIONS.slice(1), "기타"),
      kind: oneOf(d.kind, KINDS.slice(1), "간식·기타"),
      by: str(d.by, "정호 엄마"),
      leaf: d.leaf !== false,
      ingredients: {
        label: str(ing.label, "재료"),
        items: (Array.isArray(ing.items) ? ing.items : []).map(normLine),
        box: {
          label: str(box.label, "* 양념"),
          labelColor: oneOf(box.labelColor, COLORS, "red"),
          lines: (Array.isArray(box.lines) ? box.lines : []).map(normLine),
          group: {
            label: str((box.group || {}).label, "방부제 역할"),
            color: oneOf((box.group || {}).color, COLORS, "pink"),
            lineColor: str((box.group || {}).lineColor, "purple")
          }
        }
      },
      steps: {
        label: str(st.label, "만들기"),
        items: (Array.isArray(st.items) ? st.items : []).map(normStep),
        tips: (Array.isArray(st.tips) ? st.tips : []).map(function (t) { return str(t); }).filter(function (t) { return t.length; })
      },
      samples: (Array.isArray(d.samples) ? d.samples : []).map(function (s) {
        if (typeof s === "string") return { src: s, credit: "", source: "" };
        return { src: str(s.src), credit: str(s.credit), source: str(s.source) };
      }).filter(function (s) { return s.src; }),
      originalScan: str(d.originalScan)
    };
  }

  /* ---------- 검색 ---------- */
  function plainText(d) {
    d = normDoc(d);
    var out = [d.title, d.nation, d.kind];
    d.ingredients.items.forEach(function (l) { out.push(l.text, l.note); });
    d.ingredients.box.lines.forEach(function (l) { out.push(l.text, l.note); });
    d.steps.items.forEach(function (s) { out.push(s.lead, s.text, s.note); });
    d.steps.tips.forEach(function (t) { out.push(t); });
    return out.join(" ").toLowerCase();
  }
  function matches(d, opt) {
    opt = opt || {};
    d = normDoc(d);
    if (opt.nation && opt.nation !== "전체" && d.nation !== opt.nation) return false;
    if (opt.kind && opt.kind !== "전체" && d.kind !== opt.kind) return false;
    var q = str(opt.q).trim().toLowerCase();
    if (!q) return true;
    var hay = plainText(d);
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function sortDocs(list) {
    return list.slice().sort(function (a, b) {
      var ta = a.updatedAt || a.createdAt || 0, tb = b.updatedAt || b.createdAt || 0;
      if (tb !== ta) return tb - ta;
      return String(a.title).localeCompare(String(b.title), "ko");
    });
  }

  /* ---------- 서식 HTML ---------- */
  function underlineClass(c) {
    return c && c !== "none" ? "u u-" + c : "";
  }
  /* 부분 밑줄(pu)만 span 으로 감싼다. 나머지는 esc. */
  function inlineHtml(text, pu) {
    var t = str(text);
    if (!pu || !pu.text) return esc(t);
    var i = t.indexOf(pu.text);
    if (i < 0) return esc(t);
    var cls = "u " + (pu.color && pu.color !== "none" ? "u-" + pu.color : "u-pink");
    return esc(t.slice(0, i)) + '<span class="' + cls + '">' + esc(pu.text) + "</span>" + esc(t.slice(i + pu.text.length));
  }
  /* 줄 전체 밑줄은 색 클래스, 부분 밑줄은 span — 둘 다 적용 */
  function lineClass(color, underline) {
    var c = "c-" + oneOf(color, COLORS, "ink");
    return c + (underline && underline !== "none" ? " u u-" + underline : "");
  }

  /* 양념 줄을 '방부제 역할' 묶음 단위로 나눈다 (연속된 group=true) */
  function groupRuns(lines) {
    var runs = [], cur = null;
    (lines || []).forEach(function (l, i) {
      if (l.group) {
        if (!cur) { cur = { start: i, items: [] }; runs.push(cur); }
        cur.items.push(l);
      } else { cur = null; }
    });
    return runs;
  }

  /* ---------- 시간 ---------- */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function fmtTime(ts) {
    if (!ts) return "";
    var d = new Date(+ts);
    if (isNaN(d.getTime())) return "";
    return d.getFullYear() + "." + pad2(d.getMonth() + 1) + "." + pad2(d.getDate()) +
      " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function histKey(ts) { return "h" + (+ts); }

  /* ---------- 시드: 〈황태 장아찌〉 ---------- */
  var HWANGTAE = {
    v: 1,
    title: "황태 장아찌",
    nation: "한식",
    kind: "장아찌·절임",
    by: "정호 엄마",
    leaf: true,
    ingredients: {
      label: "재료",
      items: [
        {
          text: "1. 황태채 300~350g", color: "ink", underline: "none",
          pu: { text: "황태채", color: "pink" },
          note: "노릇노릇한 것 구매", noteColor: "pink", group: false
        }
      ],
      box: {
        label: "* 양념", labelColor: "red",
        lines: [
          { text: "고추장 2C", color: "ink", underline: "green", pu: null, note: "", noteColor: "pink", group: false },
          { text: "순창 2C", color: "green", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "집고추장 1C + 해찬들 1C", color: "green", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "고춧가루 ½C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "다마리간장 1C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "물엿 1C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "꿀 ½C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "다진 마늘 2T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "다진 생강 1T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "매실액 ½C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
          { text: "청주 2T", color: "ink", underline: "green", pu: null, note: "예) 소주", noteColor: "green", group: true }
        ],
        group: { label: "방부제 역할", color: "pink", lineColor: "purple" }
      }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", lead: "", text: "황태 : 작게 찢거나\n가위로 자른다", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "2", lead: "", text: "양념을 모두 섞어\n→ 황태에 버무린다", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "3", lead: "", text: "3주~1개월 숙성시킨다", color: "ink", underline: "none", pu: { text: "숙성시킨다", color: "pink" }, note: "냉장숙성", noteColor: "pink", bubble: "" },
        { no: "4", lead: "먹을 때", text: "참기름 약간, 통깨와\n다진파를 넣고 버무린다", color: "ink", underline: "none", pu: { text: "참기름 약간, 통깨와", color: "pink" }, note: "", noteColor: "pink", bubble: "생략가능" }
      ],
      tips: [
        "김치 냉장고에서 3~4개월 보관 가능!",
        "바로 버무리면 더 달다 / 숙성 되면 덜 달다!"
      ]
    },
    samples: [
      { src: "samples/hwangtae-01.jpg", credit: "만개의레시피 #1879958", source: "https://www.10000recipe.com/recipe/1879958" },
      { src: "samples/hwangtae-02.jpg", credit: "만개의레시피 #6046421", source: "https://www.10000recipe.com/recipe/6046421" },
      { src: "samples/hwangtae-03.jpg", credit: "만개의레시피 #6665909", source: "https://www.10000recipe.com/recipe/6665909" },
      { src: "samples/hwangtae-04.jpg", credit: "만개의레시피 #6844218", source: "https://www.10000recipe.com/recipe/6844218" },
      { src: "samples/hwangtae-05.jpg", credit: "만개의레시피 #6950926", source: "https://www.10000recipe.com/recipe/6950926" },
      { src: "samples/hwangtae-06.jpg", credit: "만개의레시피 #7038647", source: "https://www.10000recipe.com/recipe/7038647" },
      { src: "samples/hwangtae-07.jpg", credit: "만개의레시피 #7049604", source: "https://www.10000recipe.com/recipe/7049604" },
      { src: "samples/hwangtae-08.jpg", credit: "뻔와이프 황태장아찌", source: "https://ppunwife.kr/recipes/222267239436/" },
      { src: "samples/hwangtae-09.jpg", credit: "뻔와이프 황태장아찌", source: "https://ppunwife.kr/recipes/222267239436/" },
      { src: "samples/hwangtae-10.jpg", credit: "뻔와이프 황태장아찌", source: "https://ppunwife.kr/recipes/222267239436/" }
    ],
    originalScan: "originals/hwangtae-jangajji.jpg"
  };

  var SEED_ID = "hwangtae-jangajji";

  /* 글자 수·줄 수 요약 (이력 목록에 씀) */
  function summary(d) {
    d = normDoc(d);
    return d.title + " · 재료 " + d.ingredients.items.length + "줄 + 양념 " + d.ingredients.box.lines.length +
      "줄 · 만들기 " + d.steps.items.length + "단계";
  }

  return {
    NATIONS: NATIONS, KINDS: KINDS, COLORS: COLORS, UNDERLINES: UNDERLINES,
    COLOR_LABEL: COLOR_LABEL, COLOR_HEX: COLOR_HEX,
    esc: esc, str: str,
    blankDoc: blankDoc, blankLine: blankLine, blankStep: blankStep,
    normDoc: normDoc, matches: matches, sortDocs: sortDocs, plainText: plainText,
    inlineHtml: inlineHtml, lineClass: lineClass, underlineClass: underlineClass,
    groupRuns: groupRuns, fmtTime: fmtTime, histKey: histKey,
    summary: summary, HWANGTAE: HWANGTAE, SEED_ID: SEED_ID
  };
})();
if (typeof window !== "undefined") window.RC_CORE = RC_CORE;

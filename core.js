"use strict";
/* =====================================================================
   🍲 헵번 레시피 — core.js
   화면·Firebase 와 상관없는 순수 부분: 분류 목록, 문서 정규화, 검색,
   원본 서식(부분 밑줄·주석) HTML, 시드 데이터.
   app.js 가 window.RC_CORE 로 쓴다. 브라우저 콘솔에서 window.RC_CORE 로 검사 가능.
   ===================================================================== */
var RC_CORE = (function () {

  var NATIONS = ["전체", "한식", "일식", "중식", "양식", "기타"];
  var KINDS = ["전체", "장아찌·절임", "밑반찬", "국·찌개", "메인요리", "전·부침", "양념·소스", "간식·기타"];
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
      by: "헵번",
      leaf: true,
      ingredients: {
        label: "재료",
        items: [blankLine("1. ")],
        group: { label: "", color: "pink", lineColor: "purple" },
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
      pu2: normPu(l.pu2),   /* 강조할 단어가 둘일 때 (예: a) … 30분) */
      note: str(l.note),
      noteColor: oneOf(l.noteColor, COLORS, "pink"),
      group: !!l.group
    };
  }
  function normStep(s, i) {
    s = s || {};
    return {
      /* 빈 번호("")는 이어지는 줄 — 번호를 붙이지 않고 앞 단계에 붙여 보여 준다 */
      no: s.no === "" ? "" : str(s.no, String(i + 1)),
      lead: str(s.lead),
      text: str(s.text),
      color: oneOf(s.color, COLORS, "ink"),
      underline: oneOf(s.underline, UNDERLINES, "none"),
      pu: normPu(s.pu),
      pu2: normPu(s.pu2),
      note: str(s.note),
      noteColor: oneOf(s.noteColor, COLORS, "pink"),
      bubble: str(s.bubble)
    };
  }
  /* 아래 팁: 글자만 쓴 예전 형식과, 색·강조를 담은 형식을 모두 받는다 */
  function normTip(t) {
    if (typeof t === "string") t = { text: t };
    t = t || {};
    var text = str(t.text);
    return {
      text: text,
      color: oneOf(t.color, COLORS, "green"),
      pu: normPu(t.pu),
      pu2: normPu(t.pu2),
      plain: t.plain === true || /^[•·]/.test(text) || /^[—–-]{2}/.test(text)
    };
  }
  function normDoc(d) {
    d = d || {};
    var ing = d.ingredients || {}, st = d.steps || {}, box = ing.box || {}, head = d.head || {};
    return {
      v: 1,
      title: str(d.title, "제목 없음"),
      /* 원본 위쪽에 초록 펜으로 쓴 한 줄 (예: —— 전라도 지방!) */
      head: { text: str(head.text), color: oneOf(head.color, COLORS, "green") },
      nation: oneOf(d.nation, NATIONS.slice(1), "기타"),
      kind: oneOf(d.kind, KINDS.slice(1), "간식·기타"),
      by: str(d.by, "헵번"),
      leaf: d.leaf !== false,
      ingredients: {
        label: str(ing.label, "재료"),
        items: (Array.isArray(ing.items) ? ing.items : []).map(normLine),
        group: {
          label: str((ing.group || {}).label, ""),
          color: oneOf((ing.group || {}).color, COLORS, "pink"),
          lineColor: str((ing.group || {}).lineColor, "purple")
        },
        box: {
          /* 양념 박스가 없는 원본이면 show:false 로 감춘다 */
          show: box.show !== false,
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
        tips: (Array.isArray(st.tips) ? st.tips : []).map(normTip).filter(function (t) { return t.text.length; })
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
    d.steps.tips.forEach(function (t) { out.push(t.text); });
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
  /* 부분 밑줄(pu·pu2)만 span 으로 감싼다. 나머지는 esc. */
  function inlineHtml(text, pu, pu2) {
    var t = str(text);
    var segs = [];
    [pu, pu2].forEach(function (p) {
      if (!p || !p.text) return;
      var k = t.indexOf(p.text);
      if (k >= 0) segs.push({ at: k, len: p.text.length, text: p.text, color: p.color });
    });
    if (!segs.length) return esc(t);
    segs.sort(function (a, b) { return a.at - b.at; });
    var out = "", pos = 0;
    segs.forEach(function (s) {
      if (s.at < pos) return;                       /* 겹치면 앞의 강조를 살린다 */
      var c = (s.color && s.color !== "none") ? s.color : "pink";
      out += esc(t.slice(pos, s.at)) +
        '<span class="u u-' + c + " pu-" + c + '">' + esc(s.text) + "</span>";
      pos = s.at + s.len;
    });
    return out + esc(t.slice(pos));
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
    by: "헵번",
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

  /* ---------- 시드: 〈다마리 간장〉 (2026-12-07 두 번째 원본) ---------- */
  var DAMARI = {
    v: 1,
    title: "다마리 간장",
    nation: "한식",
    kind: "양념·소스",
    by: "헵번",
    leaf: true,
    ingredients: {
      label: "재료",
      /* A) 의 1C 세 줄을 보라색 연결선으로 묶고 옆에 200 눈금 */
      group: { label: "200", color: "pink", lineColor: "purple" },
      items: [
        { text: "A) 간장 2ℓ", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
        { text: "야채육수 1C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
        { text: "설탕 800g", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
        { text: "미림 1C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
        { text: "청주 1C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
        { text: "B) 사과 1개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
        { text: "레몬 1개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false }
      ],
      box: {
        label: "* 야채육수", labelColor: "red",
        lines: [
          { text: "물 3C", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "양파 1개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "당근 ⅓개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "셀러리 1대", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "멸치 20마리", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "건새우 20g", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "건표고 4개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "건고추 5개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "다시마 10×10cm", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "마늘 5쪽", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "생강 1톨", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "통후추 1T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false }
        ],
        group: { label: "", color: "pink", lineColor: "purple" }
      }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", lead: "야채육수 : 재료를 작게 썰어", text: "→ 모두 냄비에 넣고", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 약불에 끓이다가 끓기 시작하면", color: "ink", underline: "none", pu: { text: "약불에", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 다시마는 건져 내고", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 육수가 1C이 될 때까지 끓인 후 체에 거른다", color: "ink", underline: "none", pu: { text: "1C이", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "2", lead: "", text: "A)를 냄비에 넣고", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 중불에 끓이다가", color: "ink", underline: "none", pu: { text: "중불에", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "(설탕이 녹을 정도로)", color: "green", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 불을 끄고", color: "ink", underline: "none", pu: { text: "불을 끄고", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 슬라이스한 사과와 레몬을 넣고", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 뚜껑 덮어 24시간 숙성시킨다 *", color: "ink", underline: "none", pu: { text: "24시간 숙성시킨다", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "or) A) + B) — 함께 끓여도 된다", color: "green", underline: "none", pu: null, note: "", noteColor: "pink", bubble: "" }
      ],
      tips: [
        "1C = 200㎖ 기준입니다 (원본에 표시된 눈금)"
      ]
    },
    samples: [
      { src: "samples/damari-01.jpg?v=20261207j", credit: "산지루시(サンジルシ)醸造 · 종지에 따른 다마리간장", source: "https://www.san-j.co.jp/sanjirushi/tamari-soysauce" },
      { src: "samples/damari-02.jpg?v=20261207j", credit: "위키미디어 공용 · 야마미(ヤマミ)醸造 다마리간장 4종(白醤油·脱色たまり·最上たまり·底引たまり)", source: "https://commons.wikimedia.org/wiki/File:%E3%81%9F%E3%81%BE%E3%82%8A%E9%86%A4%E6%B2%B9.jpg" },
      { src: "samples/damari-03.jpg?v=20261207j", credit: "산지루시(サンジルシ)醸造 · 회를 다마리간장에 찍어서", source: "https://www.san-j.co.jp/sanjirushi/tamari-soysauce" },
      { src: "samples/damari-04.jpg?v=20261207j", credit: "中定商店 · 幻蔵 宝山たまり醤油", source: "https://ho-zan.shop-pro.jp/?pid=144699172" },
      { src: "samples/damari-05.jpg?v=20261207j", credit: "あいち発酵食めぐり · 中定商店 宝山たまり醤油", source: "https://hakko-aichi.jp/column/detail/3/" },
      { src: "samples/damari-06.jpg?v=20261207j", credit: "위키미디어 공용 · San-J Tamari Soy Sauce", source: "https://commons.wikimedia.org/wiki/File:San-J_Tamari_Soy_Sauce_bottle.jpg" },
      { src: "samples/damari-07.jpg?v=20261207j", credit: "たまりや 山川醸造 · 짜낸 다마리간장이 한 방울씩", source: "https://tamariya.com/" },
      { src: "samples/damari-08.jpg?v=20261207j", credit: "あいち発酵食めぐり · 中定商店 다마리간장 이겨주기(汲みかけ)", source: "https://hakko-aichi.jp/column/detail/3/" },
      { src: "samples/damari-09.jpg?v=20261207j", credit: "위키미디어 공용 · 다마리간장 라멘(たまり醤油の濃口中華そば)", source: "https://commons.wikimedia.org/wiki/File:%E3%81%BE%E3%81%BB%E3%82%8D%E3%81%B0%E3%81%AE%E6%9C%88%E4%B8%80%E3%83%A9%E3%83%BC%E3%83%A1%E3%83%B3(%E3%81%9F%E3%81%BE%E3%82%8A%E9%86%A4%E6%B2%B9%E3%81%AE%E6%BF%83%E5%8F%A3%E4%B8%AD%E8%8F%AF%E3%81%9D%E3%81%B0).jpg" },
      { src: "samples/damari-10.jpg?v=20261207j", credit: "위키미디어 공용 · Sanchi Tamari Soy Sauce", source: "https://commons.wikimedia.org/wiki/File:Tamari.jpg" }
    ],
    originalScan: "originals/damari-ganjang.jpg"
  };

  /* ---------- 시드: 〈육전〉 (2026-12-07 세 번째 원본) ---------- */
  var YUKJEON = {
    v: 1,
    title: "육전",
    head: { text: "전라도 지방!", color: "green" },
    nation: "한식",
    kind: "전·부침",
    by: "헵번",
    leaf: true,
    ingredients: {
      label: "재료",
      /* a) 다마리간장 … 후추 네 줄을 보라색 ㄷ자 연결선으로 묶는다 */
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        {
          text: "1. 소고기 (채끝 · 꾸리살)", color: "ink", underline: "pink", pu: null, pu2: null,
          note: "기름기 적은 부위 — 담백", noteColor: "pink", group: false
        },
        { text: "a) 다마리간장 1T", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, pu2: null, note: "", noteColor: "pink", group: true },
        { text: "꿀 ½T", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", group: true },
        { text: "소금", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", group: true },
        { text: "후추", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", group: true },
        {
          text: "—— 밀가루 · 달걀", color: "ink", underline: "none",
          pu: { text: "밀가루 · 달걀", color: "green" }, pu2: null,
          note: "예) 부침가루 · 찹쌀가루 ...", noteColor: "green", group: false
        }
      ],
      /* 원본에는 양념 박스가 없다 — 빈 테두리를 그리지 않게 감춘다 */
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", lead: "", text: "소고기 : 얇게 준비해", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 핏물을 빼고", color: "ink", underline: "none", pu: { text: "핏물을 빼고", color: "pink" }, pu2: null, note: "키친타올", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ a)에 30분 밑간한다", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, pu2: { text: "30분", color: "red" }, note: "", noteColor: "pink", bubble: "" },
        { no: "2", lead: "", text: "밀가루 — 달걀을 묻혀", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 팬에 오일을 두르고 지진다", color: "ink", underline: "none", pu: { text: "오일을 두르고", color: "pink" }, pu2: null, note: "약불에 노릇하게", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 2~3등분 한다", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", bubble: "" }
      ],
      tips: [
        { text: "• 달군팬을 약불로 줄이고", color: "green", pu: { text: "약불로", color: "red" }, pu2: null },
        { text: "—— 기름을 충분히 두르고 지진다!", color: "green", pu: null, pu2: null }
      ]
    },
    samples: [
      { src: "samples/yukjeon-01.jpg?v=20261207k", credit: "만개의레시피 #6887967 · 노란장미 「육전 - 딸에게」", source: "https://www.10000recipe.com/recipe/6887967" },
      { src: "samples/yukjeon-02.jpg?v=20261207k", credit: "만개의레시피 #5245839 · 각설탕식구들 「소고기 육전 만들기」", source: "https://www.10000recipe.com/recipe/5245839" },
      { src: "samples/yukjeon-03.jpg?v=20261207k", credit: "만개의레시피 #7063867 · 몽글쿡 「소고기 육전 만드는법, 명절상에 빠질 수 없는 육전 맛있게 굽는법」", source: "https://www.10000recipe.com/recipe/7063867" },
      { src: "samples/yukjeon-04.jpg?v=20261207k", credit: "만개의레시피 #6962456 · ariel1007 「소고기육전」", source: "https://www.10000recipe.com/recipe/6962456" },
      { src: "samples/yukjeon-05.jpg?v=20261207k", credit: "만개의레시피 #6780429 · 혜우 「소고기육전 만드는법」", source: "https://www.10000recipe.com/recipe/6780429" },
      { src: "samples/yukjeon-06.jpg?v=20261207k", credit: "만개의레시피 #6928465 · 달콤스윗맘 「부드럽게 즐기는 소고기 육전」", source: "https://www.10000recipe.com/recipe/6928465" },
      { src: "samples/yukjeon-07.jpg?v=20261207k", credit: "만개의레시피 #7011856 · 우공이산 「소고기 육전 만드는법 with 비법 육전 소스」", source: "https://www.10000recipe.com/recipe/7011856" },
      { src: "samples/yukjeon-08.jpg?v=20261207k", credit: "만개의레시피 #6961876 · 반이짝이 「부드러운 소고기 육전 만들기 feat.양파간장소스」", source: "https://www.10000recipe.com/recipe/6961876" },
      { src: "samples/yukjeon-09.jpg?v=20261207k", credit: "만개의레시피 #7079515 · ariel1007 「소고기육전 (소고기 부채살요리)」", source: "https://www.10000recipe.com/recipe/7079515" },
      { src: "samples/yukjeon-10.jpg?v=20261207k", credit: "만개의레시피 #6896308 · 강철새잎 「전주교동육전 · 파채무침과 함께 먹는 육전」", source: "https://www.10000recipe.com/recipe/6896308" }
    ],
    originalScan: "originals/yukjeon.jpg"
  };

  var SEED_ID = "hwangtae-jangajji";
  var DAMARI_ID = "damari-ganjang";
  var YUKJEON_ID = "yukjeon";
  var SEEDS = [
    { id: "hwangtae-jangajji", doc: HWANGTAE },
    { id: "damari-ganjang", doc: DAMARI },
    { id: "yukjeon", doc: YUKJEON }
  ];

  /* =====================================================================
     오늘의 추천 — 날씨·계절·시간대·종류·키워드·조회수 가중치
     옛 기기(구형 브라우저)에서도 도는 ES5 만 쓴다.
     ===================================================================== */
  function seasonOf(month) {
    if (month >= 3 && month <= 5) return "봄";
    if (month >= 6 && month <= 8) return "여름";
    if (month >= 9 && month <= 11) return "가을";
    return "겨울";
  }
  function bandOf(hour) {
    if (hour >= 5 && hour < 11) return "아침";
    if (hour >= 11 && hour < 16) return "점심";
    if (hour >= 16 && hour < 21) return "저녁";
    return "밤";
  }
  /* WMO weather_code → 쉬운 말 */
  function skyLabel(code, precip) {
    code = +code || 0;
    if (code >= 95) return "천둥번개";
    if (code === 85 || code === 86) return "눈";
    if (code >= 80 && code <= 82) return "소나기";
    if (code >= 71 && code <= 77) return "눈";
    if (code >= 61 && code <= 67) return "비";
    if (code >= 51 && code <= 57) return "이슬비";
    if (code === 45 || code === 48) return "안개";
    if (code === 3) return "흐림";
    if (code === 2) return "구름 조금";
    if (code === 1) return "대체로 맑음";
    if (+precip > 0.1) return "비";
    return "맑음";
  }

  var SEASON_WHY = {
    "봄": "봄기운 살아나는 날, 나물·산뜻한 반찬",
    "여름": "더운 날 입맛 돋우는 시원한 반찬",
    "가을": "가을 수확철, 버섯·제철 재료",
    "겨울": "추운 날 몸 데우는 뜨끈한 국물"
  };
  var MOOD_WHY = {
    rain: "비 오는 날엔 밥도둑 한 접시",
    snow: "눈 내리는 날, 뜨끈한 국물 한 그릇",
    cold: "쌀쌀한 날 몸을 데우는 국물 요리",
    chilly: "선선한 날 든든한 집밥",
    hot: "더운 날 입맛 살리는 시원한 반찬",
    warm: "포근한 날 산뜻한 한 접시",
    mild: "평범한 날 가장 익숙한 집밥",
    season: "제철에 어울리는 집밥"
  };

  /* 날씨에 따라 점수를 더하는 종류 */
  var MOOD_KIND = {
    rain: { "국·찌개": 3, "메인요리": 2, "전·부침": 1.8, "장아찌·절임": 1.5, "밑반찬": 1.2, "양념·소스": 0.4, "간식·기타": 1.2 },
    snow: { "국·찌개": 3, "메인요리": 2, "전·부침": 1.6, "밑반찬": 1.2, "장아찌·절임": 1, "양념·소스": 0.4, "간식·기타": 1.6 },
    cold: { "국·찌개": 3, "메인요리": 2.6, "전·부침": 1.6, "밑반찬": 1, "장아찌·절임": 0.6, "양념·소스": 0.4, "간식·기타": 1 },
    chilly: { "메인요리": 2, "국·찌개": 1.8, "밑반찬": 1.6, "전·부침": 1.6, "장아찌·절임": 1, "양념·소스": 0.8, "간식·기타": 1 },
    hot: { "장아찌·절임": 3, "밑반찬": 3, "간식·기타": 2, "전·부침": 0.8, "메인요리": 1, "양념·소스": 1.2, "국·찌개": -1.5 },
    warm: { "메인요리": 2, "밑반찬": 2, "장아찌·절임": 2, "전·부침": 1.6, "간식·기타": 1.5, "국·찌개": 0.6, "양념·소스": 1 },
    mild: { "메인요리": 2, "전·부침": 1.8, "국·찌개": 1.5, "밑반찬": 1.5, "장아찌·절임": 1.4, "양념·소스": 1, "간식·기타": 1 }
  };
  var SEASON_KIND = {
    "봄": { "밑반찬": 1.2, "전·부침": 0.8, "국·찌개": 0.6, "메인요리": 0.6 },
    "여름": { "장아찌·절임": 1.4, "밑반찬": 1, "간식·기타": 0.8, "전·부침": 0.6, "국·찌개": -0.4 },
    "가을": { "메인요리": 1, "전·부침": 0.8, "밑반찬": 0.8 },
    "겨울": { "국·찌개": 1.4, "전·부침": 1.2, "메인요리": 0.8, "장아찌·절임": 0.6 }
  };
  var BAND_KIND = {
    "아침": { "밑반찬": 1.6, "장아찌·절임": 1.4, "전·부침": 0.8, "국·찌개": 0.8, "간식·기타": 0.6, "메인요리": 0.4 },
    "점심": { "메인요리": 1.6, "국·찌개": 1.4, "전·부침": 1, "밑반찬": 0.8, "장아찌·절임": 0.4 },
    "저녁": { "메인요리": 1.4, "국·찌개": 1.2, "전·부침": 1, "밑반찬": 1, "장아찌·절임": 0.6 },
    "밤": { "간식·기타": 1.4, "전·부침": 0.6, "밑반찬": 0.6, "메인요리": 0.4 }
  };
  /* 제목에 있으면 크게, 본문에 있으면 조금 */
  var MOOD_WORDS = {
    rain: ["밥도둑", "찌개", "탕", "국물", "수제비", "칼국수", "부침", "파전", "전골", "장아찌", "김치"],
    snow: ["탕", "찌개", "전골", "국물", "만두", "떡국", "죽", "수육", "장아찌"],
    cold: ["탕", "찌개", "전골", "국물", "수육", "불고기", "죽", "떡국", "만두"],
    chilly: ["찌개", "국물", "조림", "볶음", "불고기", "부침", "전골", "장아찌"],
    hot: ["냉면", "냉국", "물회", "콩국수", "오이", "가지", "무침", "샐러드", "장아찌", "김치", "시원"],
    warm: ["나물", "무침", "볶음", "조림", "부침", "샐러드", "장아찌"],
    mild: ["찌개", "볶음", "조림", "무침", "부침", "국물", "장아찌"]
  };
  var SEASON_WORDS = {
    "봄": ["나물", "냉이", "달래", "봄동", "두릅", "쑥", "미나리", "취나물", "산나물"],
    "여름": ["오이", "가지", "토마토", "콩국수", "냉면", "장아찌", "매실", "수박", "참외", "열무"],
    "가을": ["버섯", "송이", "갈치", "전어", "대하", "고구마", "밤", "사과", "배", "굴"],
    "겨울": ["김장", "배추", "동치미", "굴", "과메기", "떡국", "만두", "대구", "귤", "시래기", "무말랭이"]
  };
  var BAND_WORDS = {
    "아침": ["죽", "계란", "달걀", "토스트", "장아찌", "김치"],
    "점심": ["찌개", "볶음", "덮밥", "국수", "비빔밥"],
    "저녁": ["찌개", "전골", "구이", "수육", "불고기", "조림"],
    "밤": ["간식", "후식", "떡", "빙수", "음료", "차"]
  };

  /* 같은 점수면 날마다 다른 레시피가 뽑히도록 쓰는 고정 해시 0~1 */
  function hash01(s) {
    var h = 2166136261, i;
    s = String(s);
    for (i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : ((h << 24) + (h << 8) + h);
    }
    return (h >>> 0) / 4294967295;
  }

  /* 지금 날씨를 추천용 기분(mood)으로 바꾼다. 날씨가 없으면 계절 기준 */
  function moodOf(weather, now) {
    now = now ? new Date(now) : new Date();
    var month = now.getMonth() + 1;
    var season = seasonOf(month);
    var w = weather || null;
    var t = (w && typeof w.temp === "number" && isFinite(w.temp)) ? w.temp : null;
    if (t == null) {
      return { key: "season", season: season, temp: null, sky: "",
        label: month + "월 · " + season, why: SEASON_WHY[season], hasWeather: false };
    }
    var code = +w.code || 0, p = +w.precip || 0;
    var isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
    var isRain = p > 0.1 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    var key;
    if (isSnow) key = "snow";
    else if (isRain) key = "rain";
    else if (t <= 2) key = "cold";
    else if (t <= 12) key = "chilly";
    else if (t >= 27) key = "hot";
    else if (t >= 20) key = "warm";
    else key = "mild";
    return {
      key: key, season: season, temp: t, sky: skyLabel(code, p),
      label: "현재 " + Math.round(t) + "℃ · " + skyLabel(code, p),
      why: MOOD_WHY[key], hasWeather: true
    };
  }

  function wordBonus(title, body, words, cap, tw, bw) {
    var acc = 0;
    (words || []).forEach(function (w) {
      if (!w) return;
      if (title.indexOf(w) >= 0) acc += tw;
      else if (body.indexOf(w) >= 0) acc += bw;
    });
    return Math.min(acc, cap);
  }

  function scoreDoc(d, ctx) {
    var mood = ctx.mood, band = ctx.band;
    var title = String(d.title || "").toLowerCase();
    var body = plainText(d);
    var s = 0;
    s += (MOOD_KIND[mood.key] && MOOD_KIND[mood.key][d.kind]) || 0;
    s += (SEASON_KIND[mood.season] && SEASON_KIND[mood.season][d.kind]) || 0;
    s += (BAND_KIND[band] && BAND_KIND[band][d.kind]) || 0;
    s += wordBonus(title, body, MOOD_WORDS[mood.key], 3, 1.2, 0.55);
    s += wordBonus(title, body, SEASON_WORDS[mood.season], 2, 1, 0.5);
    s += wordBonus(title, body, BAND_WORDS[band], 1.2, 0.8, 0.4);
    /* 많이 본 레시피(조회수) 가중치 — 로그로 완만하게 */
    var v = Math.max(0, +d.views || 0);
    s += Math.log(1 + v) * 0.9;
    if (d.fav) s += 0.8;
    s += hash01(String(d.id) + "|" + ctx.dayKey) * 1.5;
    return s;
  }

  /* list: recipesArray() 모양(doc + id + views + fav). 없으면 null */
  function recommend(list, opt) {
    opt = opt || {};
    var now = opt.now ? new Date(opt.now) : new Date();
    var mood = moodOf(opt.weather, now);
    var band = bandOf(now.getHours());
    var dayKey = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
    var ctx = { mood: mood, band: band, dayKey: dayKey };
    var docs = (list || []).filter(function (d) { return d && d.title; });
    if (!docs.length) return null;
    var scored = docs.map(function (d) { return { d: d, s: scoreDoc(d, ctx) }; });
    scored.sort(function (a, b) {
      if (b.s !== a.s) return b.s - a.s;
      var ta = a.d.updatedAt || 0, tb = b.d.updatedAt || 0;
      if (tb !== ta) return tb - ta;
      return String(a.d.title).localeCompare(String(b.d.title), "ko");
    });
    var main = scored[0].d, second = null;
    for (var i = 1; i < scored.length; i++) {
      if (scored[i].d.kind !== main.kind && scored[i].s > 0.5) { second = scored[i].d; break; }
    }
    return {
      main: main, second: second, mood: mood, band: band, dayKey: dayKey,
      reason: mood.label + " → " + mood.why,
      scores: scored.map(function (x) { return { id: x.d.id, score: Math.round(x.s * 10) / 10 }; })
    };
  }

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
    seasonOf: seasonOf, bandOf: bandOf, skyLabel: skyLabel, moodOf: moodOf,
    recommend: recommend, scoreDoc: scoreDoc, hash01: hash01,
    summary: summary, HWANGTAE: HWANGTAE, SEED_ID: SEED_ID,
    DAMARI: DAMARI, DAMARI_ID: DAMARI_ID,
    YUKJEON: YUKJEON, YUKJEON_ID: YUKJEON_ID, SEEDS: SEEDS
  };
})();
if (typeof window !== "undefined") window.RC_CORE = RC_CORE;

"use strict";
/* =====================================================================
   🍲 헵번 레시피 — core.js
   화면·Firebase 와 상관없는 순수 부분: 분류 목록, 문서 정규화, 검색,
   원본 서식(부분 밑줄·주석) HTML, 시드 데이터.
   app.js 가 window.RC_CORE 로 쓴다. 브라우저 콘솔에서 window.RC_CORE 로 검사 가능.
   ===================================================================== */
var RC_CORE = (function () {

  var NATIONS = ["전체", "한식", "일식", "중식", "양식", "기타"];
  var KINDS = ["전체", "장아찌·절임", "밑반찬", "국·찌개", "밥·죽", "메인요리", "전·부침", "튀김", "양념·소스", "간식·기타"];
  var COLORS = ["ink", "green", "pink", "red"];
  var UNDERLINES = ["none", "green", "pink", "red"];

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
    /* 원본 스캔 목록 — 2쪽 레시피(2-1·2-2)는 scans 에 모두 담고, 첫 장은 originalScan 과 같다 (schema 13) */
    var scanList = (Array.isArray(d.scans) ? d.scans : []).map(function (x) { return str(x); })
      .filter(function (x) { return x.length > 0; });
    var origScan = str(d.originalScan);
    if (origScan && scanList.indexOf(origScan) < 0) scanList.unshift(origScan);
    if (!origScan && scanList.length) origScan = scanList[0];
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
      originalScan: origScan,
      scans: scanList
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
  /* 사이시옷 흡수 — "고추"로 "고춧가루", "잣"으로 "잣가루", "깨"로 "깻잎"이 걸리게.
     한글 음절의 받침 ㅅ을, 바로 뒤가 또 한글 음절일 때만 떼어 낸다 (고춧가루→고추가루). */
  var SIOT_JONG = 19;
  function stripSiot(s) {
    s = String(s == null ? "" : s);
    var out = "", i, c, next, idx;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      next = s.charCodeAt(i + 1);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        idx = c - 0xAC00;
        if ((idx % 28) === SIOT_JONG && next >= 0xAC00 && next <= 0xD7A3) {
          out += String.fromCharCode(c - SIOT_JONG);
          continue;
        }
      }
      out += s.charAt(i);
    }
    return out;
  }
  function matches(d, opt) {
    opt = opt || {};
    d = normDoc(d);
    if (opt.nation && opt.nation !== "전체" && d.nation !== opt.nation) return false;
    if (opt.kind && opt.kind !== "전체" && d.kind !== opt.kind) return false;
    var q = str(opt.q).trim().toLowerCase();
    if (!q) return true;
    var hay = plainText(d);
    var words = q.split(/\s+/).filter(function (w) { return w.length; });
    var hayN = null;
    return words.every(function (w) {
      if (hay.indexOf(w) >= 0) return true;
      var nw = stripSiot(w).replace(/\s+/g, "");
      if (nw.length < 2) return false;              /* 한 글자 질의는 원문 그대로만 */
      if (hayN === null) hayN = stripSiot(hay).replace(/\s+/g, "");
      return hayN.indexOf(nw) >= 0;
    });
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

  /* ---- 김밥 밥짓기 ---- */
  var GIMBAP_BAP = {
  "v": 1,
  "title": "김밥 밥짓기",
  "head": {
    "text": "",
    "color": "green"
  },
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 쌀 500g — 밥양 1kg",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "밥양 1kg",
          "color": "green"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 3C",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다시마 10cm",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 밥소금 2t",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "입자가 고운 쌀은\n양 줄여서",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쌀 : 씻어 30분 불려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "씻어",
          "color": "pink"
        },
        "pu2": null,
        "note": "하얀물이 나올 때까지 씻기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a) 넣고 밥을 짓는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ b) 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "뜨거울 때",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "2가지 이상의 김밥을 만들때",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "— 쌀밥과 흑미밥 사용하면 ㅇㅋ!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "흑미 250g(찰흑미) + 백미 250g",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "일반김밥 5~9줄",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "미니김밥 12~14줄",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "samples/gimbap-00.jpg?v=20261207n",
      "credit": "만개의레시피 #6843418 · 곰이언니 「생생정보통 황금레시피-김밥만들기」",
      "source": "https://www.10000recipe.com/recipe/6843418"
    },
    {
      "src": "samples/gimbap-01.jpg?v=20261207n",
      "credit": "만개의레시피 #6946691 · 쿠킹숙 「눈물나게 맛있는 김밥 만들기」",
      "source": "https://www.10000recipe.com/recipe/6946691"
    },
    {
      "src": "samples/gimbap-02.jpg?v=20261207n",
      "credit": "만개의레시피 #6876144 · 주부9단요리톡톡 「예쁜김밥 세가지 한번 해봐요~~^^」",
      "source": "https://www.10000recipe.com/recipe/6876144"
    },
    {
      "src": "samples/gimbap-03.jpg?v=20261207n",
      "credit": "만개의레시피 #6845310 · 먹깨비레시피 「김밥 맛있게 싸는법 - 아이도시락 사랑김밥」",
      "source": "https://www.10000recipe.com/recipe/6845310"
    },
    {
      "src": "samples/gimbap-04.jpg?v=20261207n",
      "credit": "만개의레시피 #6935820 · 밥차리라 「계란,어묵,당근 만 넣은 간단 김밥」",
      "source": "https://www.10000recipe.com/recipe/6935820"
    },
    {
      "src": "samples/gimbap-05.jpg?v=20261207n",
      "credit": "만개의레시피 #6851844 · 팬이맘 「참치김밥만들기 ♡ 너무 예쁘당~~」",
      "source": "https://www.10000recipe.com/recipe/6851844"
    },
    {
      "src": "samples/gimbap-06.jpg?v=20261207n",
      "credit": "만개의레시피 #6978273 · 썬쿡♡ 「밥 없는 다이어트 김밥 (키토 김밥)」",
      "source": "https://www.10000recipe.com/recipe/6978273"
    },
    {
      "src": "samples/gimbap-07.jpg?v=20261207n",
      "credit": "만개의레시피 #6988381 · 김진옥요리가좋다 「김밥10줄 정확하게 만드는법/김밥말기/김밥싸기/김진옥요리가좋다」",
      "source": "https://www.10000recipe.com/recipe/6988381"
    },
    {
      "src": "samples/gimbap-08.jpg?v=20261207n",
      "credit": "만개의레시피 #6833719 · 꽃청춘이주부 「참치김밥 황금레시피 참치김밥 만드는 법」",
      "source": "https://www.10000recipe.com/recipe/6833719"
    },
    {
      "src": "samples/gimbap-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6884680 · 만개의노하우 「김밥 아직도 옆구리 터뜨려? 김밥싸는법 제대로 알기!」",
      "source": "https://www.10000recipe.com/recipe/6884680"
    }
  ],
  "originalScan": "originals/gimbap-bap.jpg"
};

  /* ---- 가지 덴부라 ---- */
  var GAJI_DENBURA = {
  "v": 1,
  "title": "가지 덴부라",
  "head": {
    "text": "울주 : 아이들 간식",
    "color": "green"
  },
  "nation": "한식",
  "kind": "튀김",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 가지 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 다진 돼지고기 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다진 양파 3T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "진간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강가루 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 1/2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "전분 1/2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "100% 감자전분",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 반죽",
      "labelColor": "red",
      "lines": [
        {
          "text": "밀가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "전분 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "베이킹파우더 1/2t",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "베이킹파우더",
            "color": "pink"
          },
          "pu2": null,
          "note": "튀김 바삭",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 130ml",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "가지 : 꼭지를 자르고 길이로 3mm 두께로 얇게 슬라이스 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "돼지고기 : 양념 모두 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 골고루 치대어 속재료를 만든다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "골고루 치대어",
          "color": "pink"
        },
        "pu2": null,
        "note": "잘게 치대기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "가지에 속재료 1/2T 정도씩 올리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 삼각형으로 밀어 붙여 꽂아 고정 시킨다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "냉동보관 가능",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "3에 밀가루를 가볍게 입혀 반죽에 담궜다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "푸른 노릇는 정도 — 냉장고에 차게 보관 (더 바삭)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 170도 기름에 노릇하게 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "덴다시를 곁들여 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "• 대각선으로 꼬아가면서 만든다!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "덴다시 — 다마리간장 1T · 가쓰오다시 3T",
        "color": "red",
        "pu": null,
        "pu2": null
      },
      {
        "text": "(아파: 무간것 / 죽파장)",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gaji-denbura.jpg?v=20261207n",
      "credit": "카일 님이 올린 실제 완성 사진 (2026.12.07)",
      "source": ""
    },
    {
      "src": "samples/gaji-denbura-00.jpg?v=20261207n",
      "credit": "만개의레시피 #6857320 · 달콤한꿀호떡 「가지 튀김 만들기 , 가지 - 튀겨먹어도 맛있어요 :D」",
      "source": "https://www.10000recipe.com/recipe/6857320"
    },
    {
      "src": "samples/gaji-denbura-01.jpg?v=20261207n",
      "credit": "만개의레시피 #6083407 · 헤이맨 「가지튀김」",
      "source": "https://www.10000recipe.com/recipe/6083407"
    },
    {
      "src": "samples/gaji-denbura-02.jpg?v=20261207n",
      "credit": "만개의레시피 #6874646 · 아랄랄라 「(집에서 즐기는 술안주) 가지튀김 - 백종원 가지튀김」",
      "source": "https://www.10000recipe.com/recipe/6874646"
    },
    {
      "src": "samples/gaji-denbura-03.jpg?v=20261207n",
      "credit": "만개의레시피 #6854140 · 불량엄마소자매마미 「고구마튀김보다 맛있는 바삭바삭 가지 튀김~!」",
      "source": "https://www.10000recipe.com/recipe/6854140"
    },
    {
      "src": "samples/gaji-denbura-04.jpg?v=20261207n",
      "credit": "만개의레시피 #6916029 · 지안맘쩡뮈 「가지 안먹는 아이를 위한 반찬 &quot; 가지튀김 &quot;」",
      "source": "https://www.10000recipe.com/recipe/6916029"
    },
    {
      "src": "samples/gaji-denbura-05.jpg?v=20261207n",
      "credit": "만개의레시피 #6913743 · 행복한윤블리네 「♥[신혼밥상] 가지튀김 &amp; 가지양념강정」",
      "source": "https://www.10000recipe.com/recipe/6913743"
    },
    {
      "src": "samples/gaji-denbura-06.jpg?v=20261207n",
      "credit": "만개의레시피 #6835825 · 포크앤나이프 「가지도 색다르게 가지튀김~~」",
      "source": "https://www.10000recipe.com/recipe/6835825"
    },
    {
      "src": "samples/gaji-denbura-07.jpg?v=20261207n",
      "credit": "만개의레시피 #6939411 · 열려라쿡 「말복엔 바삭한 가지 튀김 / 가지 탕수육 만들기」",
      "source": "https://www.10000recipe.com/recipe/6939411"
    },
    {
      "src": "samples/gaji-denbura-08.jpg?v=20261207n",
      "credit": "만개의레시피 #6853036 · 숑하우스 「[집밥] 백종원 가지튀김 # 가지요리」",
      "source": "https://www.10000recipe.com/recipe/6853036"
    },
    {
      "src": "samples/gaji-denbura-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6916349 · 가루씨 「가지튀김 레시피, 탕수육 소스와 한 끼 색다르게」",
      "source": "https://www.10000recipe.com/recipe/6916349"
    }
  ],
  "originalScan": "originals/gaji-denbura.jpg"
};

  /* ---- 가지 오븐구이 ---- */
  var GAJI_OVEN = {
  "v": 1,
  "title": "가지 오븐구이",
  "head": {
    "text": "",
    "color": "green"
  },
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 가지 (가는것) 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "예) 쥬키니 · 애호박",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 소금",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 올리브 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 토마토소스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "모짜렐라 치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "빵가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 파마산 치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "바질",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "가지 : 길이로 반 갈라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "잘록 두께가 안정한 것 (속재 제거 하지x)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 속을 살짝 파내고 a)를 뿌려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 오일 두른 팬에 앞뒤로 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "맛↑ 사간 연둑 굽기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "구운 가지를 오븐용 팬에 올리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "토마토소스(1T) — 모짜렐라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "(예) 파마산 치즈가루",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 빵가루를 뿌려",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "바삭바삭한 맛이 난다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "200도 오븐에 구운색이 날 때까지 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "(8~10분)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 담고 위에 파마산 치즈, 다진 바질을 뿌려낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gaji-oven.jpg?v=20261207n",
      "credit": "카일 님이 올린 실제 완성 사진 (2026.12.07)",
      "source": ""
    },
    {
      "src": "samples/gaji-oven-00.jpg?v=20261207n",
      "credit": "만개의레시피 #6830298 · 시크릿로즈 「고소한 치즈 듬뿍 가지치즈구이」",
      "source": "https://www.10000recipe.com/recipe/6830298"
    },
    {
      "src": "samples/gaji-oven-01.jpg?v=20261207n",
      "credit": "만개의레시피 #6070410 · 과일짱 「가지오븐구이 만들기」",
      "source": "https://www.10000recipe.com/recipe/6070410"
    },
    {
      "src": "samples/gaji-oven-02.jpg?v=20261207n",
      "credit": "만개의레시피 #6874951 · 랄리구라스 「반건조 가지 오븐구이」",
      "source": "https://www.10000recipe.com/recipe/6874951"
    },
    {
      "src": "samples/gaji-oven-03.jpg?v=20261207n",
      "credit": "만개의레시피 #1448022 · 프리 「가지오븐구이」",
      "source": "https://www.10000recipe.com/recipe/1448022"
    },
    {
      "src": "samples/gaji-oven-04.jpg?v=20261207n",
      "credit": "만개의레시피 #6875635 · 랄리구라스 「채식 가지 오븐구이」",
      "source": "https://www.10000recipe.com/recipe/6875635"
    },
    {
      "src": "samples/gaji-oven-05.jpg?v=20261207n",
      "credit": "만개의레시피 #6899006 · 애티 「바질페스토를 활용한 가지오븐구이」",
      "source": "https://www.10000recipe.com/recipe/6899006"
    },
    {
      "src": "samples/gaji-oven-06.jpg?v=20261207n",
      "credit": "만개의레시피 #6848842 · CJ 제일제당 「모짜렐라 치즈 가지 오븐구이」",
      "source": "https://www.10000recipe.com/recipe/6848842"
    },
    {
      "src": "samples/gaji-oven-07.jpg?v=20261207n",
      "credit": "만개의레시피 #3946160 · 과일짱 「표고버섯가루품은 가지오븐구이」",
      "source": "https://www.10000recipe.com/recipe/3946160"
    },
    {
      "src": "samples/gaji-oven-08.jpg?v=20261207n",
      "credit": "만개의레시피 #6980812 · 57할미 「맛있는가지오븐구이 고소한 통가지 버터 구이 만들기」",
      "source": "https://www.10000recipe.com/recipe/6980812"
    },
    {
      "src": "samples/gaji-oven-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6889191 · 재미마미 「가지치즈구이/가지오븐구이(초간단)」",
      "source": "https://www.10000recipe.com/recipe/6889191"
    }
  ],
  "originalScan": "originals/gaji-oven.jpg"
};

  /* ---- 간단 약식 ---- */
  var YAKSIK = {
  "v": 1,
  "title": "간단 약식",
  "head": {
    "text": "",
    "color": "green"
  },
  "nation": "한식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 찹쌀 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "200ml × 2C",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "흑두 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "밤 8개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대추 6개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 잣 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "건포도 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 물 1½C",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "A)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "흑설탕 8T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "진간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "B)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "계피가루 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "찹쌀 : 깨끗이 씻어 5시간 이상 충분히 불려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "5시간 이상",
          "color": "red"
        },
        "pu2": null,
        "note": "여름 : 부패하기 쉬워 냉장보관!",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 체에 밭쳐 물기를 뺀다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "흑두·밤 : 큼직하게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "대추 : 돌려깎기 하여 적당히 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "압력솥에 A)를 넣어",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "A)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "설탕이 녹을 정도로만 끓인 다음",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 불을 끄고 찹쌀·밤·흑두·대추를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 불을 켜고 압력솥의 추가 돌아오면 불을 끈다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "뜸을 충분히 들인 다음",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 잣·건포도·B)를 넣어 골고루 섞어준다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "B)",
          "color": "red"
        },
        "pu2": null,
        "note": "밥이 으스러지지 않게 살살 섞는다!",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "• 쿠킹호일 컵에 둥글게 담거나",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "뚝성형에 담아 모양을 만든다!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/yaksik.jpg?v=20261207n",
      "credit": "카일 님이 올린 실제 완성 사진 (2026.12.07)",
      "source": ""
    },
    {
      "src": "samples/yaksik-00.jpg?v=20261207n",
      "credit": "만개의레시피 #6920944 · 백합엄마 「전기밥솥 약식 만드는 방법」",
      "source": "https://www.10000recipe.com/recipe/6920944"
    },
    {
      "src": "samples/yaksik-01.jpg?v=20261207n",
      "credit": "만개의레시피 #6906549 · 요리하는아내 「약밥 만드는법 부모님 생신 약식 케이크 만들기」",
      "source": "https://www.10000recipe.com/recipe/6906549"
    },
    {
      "src": "samples/yaksik-02.jpg?v=20261207n",
      "credit": "만개의레시피 #6896191 · 뽀유TV 「명절음식 약밥 전기압력밥솥으로 쉽게 만들기」",
      "source": "https://www.10000recipe.com/recipe/6896191"
    },
    {
      "src": "samples/yaksik-03.jpg?v=20261207n",
      "credit": "만개의레시피 #6857481 · 샤인 「최고 쉽고 맛있게 만드는 약밥~ 이건 꼭 알아야 해!」",
      "source": "https://www.10000recipe.com/recipe/6857481"
    },
    {
      "src": "samples/yaksik-04.jpg?v=20261207n",
      "credit": "만개의레시피 #6904099 · 815요리사랑 「전기밥솥으로 약식 실패없이 만드는 법」",
      "source": "https://www.10000recipe.com/recipe/6904099"
    },
    {
      "src": "samples/yaksik-05.jpg?v=20261207n",
      "credit": "만개의레시피 #4271732 · 과일짱 「약밥 만들기」",
      "source": "https://www.10000recipe.com/recipe/4271732"
    },
    {
      "src": "samples/yaksik-06.jpg?v=20261207n",
      "credit": "만개의레시피 #6876164 · 815요리사랑 「약식 / 전기밥솥 약식 만들기」",
      "source": "https://www.10000recipe.com/recipe/6876164"
    },
    {
      "src": "samples/yaksik-07.jpg?v=20261207n",
      "credit": "만개의레시피 #6951349 · 맘스쿠킹다이어리 「전기압력밥솥 버튼 하나로 달달하고 쫀득한 약밥 만들기!」",
      "source": "https://www.10000recipe.com/recipe/6951349"
    },
    {
      "src": "samples/yaksik-08.jpg?v=20261207n",
      "credit": "만개의레시피 #6876921 · 쿡따라 「압력밥솥으로 만드는 간단 영양간식/약식,약밥」",
      "source": "https://www.10000recipe.com/recipe/6876921"
    },
    {
      "src": "samples/yaksik-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6896551 · 달콤스윗맘 「간단하게 밥하듯이~ &quot;약밥&quot;만들기」",
      "source": "https://www.10000recipe.com/recipe/6896551"
    }
  ],
  "originalScan": "originals/yaksik.jpg"
};

  /* ---- 간장소스 비프스테이크 ---- */
  var BEEF_STEAK = {
  "v": 1,
  "title": "간장소스 비프스테이크",
  "head": {
    "text": "",
    "color": "green"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 채끝등심 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "아) 안심",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 로즈마리",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "올리브 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아스파라거스 5~6개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 간장소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 올리브 오일 1T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "A)",
            "color": "red"
          },
          "pu2": null,
          "note": "아) 참기름",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다진마늘 1/2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진양파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "B)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "우스터소스 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "씨겨자 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "C) 녹말",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "C)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생크림 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "버터 1/2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "풍미",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "양파 : 두껍게 링으로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "아스파라거스 : 밑동 C나 (껍질것)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 겉껍질 벗겨 4등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "소고기 : 키친타올로 핏물제거 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a)에 미리 재워 두었다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 꺼내어 고기 핏물 닦아내",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "닦아내",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "소금을 뿌려 굽는다",
        "text": "",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "팬에 연기가 날 정도로 달군 상태",
        "noteColor": "pink",
        "bubble": "반드시 굽기전에 뿌리기"
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 1시간 전에 실온에 꺼내 놓기",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "(겨울 : 2시간)",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 호일에 싸서 10분 휴지 시킨다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "10분",
          "color": "red"
        },
        "pu2": null,
        "note": "뜨거운 상태에서 썰면 육즙이 빠져 나간다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일을 두르고 양파를 볶고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 소금·후추로 간하여 접시 내고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "그 팬에 아스파라거스를 볶아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 소금·후추로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "소스 만들기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "A)를 볶다가 B)를 넣고 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "A)",
          "color": "red"
        },
        "pu2": {
          "text": "B)",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 약불에 10분 정도 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "10분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ C)를 넣고 한소끔 끓이면 완성",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "C)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "접시에 구운 양파와 아스파라거스를 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "구운 소고기를 먹기 좋게 썰어 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 소스를 뿌려낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "고기 두께에 따라",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "— 3분 굽고 뒤집어 2분 굽기",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "— 4분 굽고 뒤집어 3분 굽기",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/beef-steak.jpg?v=20261207n",
      "credit": "카일 님이 올린 실제 완성 사진 (2026.12.07)",
      "source": ""
    },
    {
      "src": "samples/beefsteak-00.jpg?v=20261207n",
      "credit": "만개의레시피 #4419089 · cookking 「집에서 근사하게 즐기는 비프스테이크」",
      "source": "https://www.10000recipe.com/recipe/4419089"
    },
    {
      "src": "samples/beefsteak-01.jpg?v=20261207n",
      "credit": "만개의레시피 #6926532 · 만개의레시피 「등심스테이크 | 기념일에 빠져서는 안되는 스테이크 레시피」",
      "source": "https://www.10000recipe.com/recipe/6926532"
    },
    {
      "src": "samples/beefsteak-02.jpg?v=20261207n",
      "credit": "만개의레시피 #6890775 · 엘린84 「등심스테이크 만드는법 버터 하나로 해결」",
      "source": "https://www.10000recipe.com/recipe/6890775"
    },
    {
      "src": "samples/beefsteak-03.jpg?v=20261207n",
      "credit": "만개의레시피 #6914942 · 깨쟁이마켓 「척아이롤 하우스비프스테이크굽기 술안주」",
      "source": "https://www.10000recipe.com/recipe/6914942"
    },
    {
      "src": "samples/beefsteak-04.jpg?v=20261207n",
      "credit": "만개의레시피 #6837902 · 프랑스아줌마 「발사믹 소스 비프 스테이크」",
      "source": "https://www.10000recipe.com/recipe/6837902"
    },
    {
      "src": "samples/beefsteak-05.jpg?v=20261207n",
      "credit": "만개의레시피 #6849126 · CJ 제일제당 「버터소스를 곁들인 비프스테이크&amp;칠리빈」",
      "source": "https://www.10000recipe.com/recipe/6849126"
    },
    {
      "src": "samples/beefsteak-06.jpg?v=20261207n",
      "credit": "만개의레시피 #7062054 · 좋아좋아3 「토시살 비프스테이크 깔끔한 맛」",
      "source": "https://www.10000recipe.com/recipe/7062054"
    },
    {
      "src": "samples/beefsteak-07.jpg?v=20261207n",
      "credit": "만개의레시피 #1826671 · 마이드림 「소고기 맛 그 자체를 즐길 수 있는 비프 스테이크」",
      "source": "https://www.10000recipe.com/recipe/1826671"
    },
    {
      "src": "samples/beefsteak-08.jpg?v=20261207n",
      "credit": "만개의레시피 #7084575 · Tina소울푸드 「채끝살과 안심으로 ~ 고급 비프 스테이크 만드는법」",
      "source": "https://www.10000recipe.com/recipe/7084575"
    },
    {
      "src": "samples/beefsteak-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6836852 · 슈밍콩 「한우채끝스테이크만들기」",
      "source": "https://www.10000recipe.com/recipe/6836852"
    }
  ],
  "originalScan": "originals/beef-steak-ganjang.jpg"
};

  /* ---- 갈릭 스테이크 ---- */
  var GALIC_STEAK = {
  "v": 1,
  "title": "갈릭 스테이크",
  "head": {
    "text": "",
    "color": "green"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소고기 (스테이크용) 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "채끝등심 고특",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 올리브 오일 2T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레드와인 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "로즈마리 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 스테이크 시즈닝",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아) 허브솔트나 소금·후추",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "허브솔트나 소금·후추",
          "color": "green"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 2개 — 통째 링썰기",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "통째 링썰기",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 소금",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "가니쉬",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 마늘칩·파마산치즈·파슬리칩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "매쉬드 포테이토·야채구이등",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 갈릭소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 버터 2T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "A)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진양파(중) 1개분",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마늘 10쪽",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "양송이 ⅓~½컵",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "스테이크 소스 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "우스터소스 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "육수 1C",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "물 1C + 비프스톡 ½개 (치킨스톡)",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "레드와인 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 꿀 3T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "B)",
            "color": "red"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "소고기 : a)를 발라 30분간 마리네이드 한다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": {
          "text": "30분간",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬을 달구어 버터가 녹으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 다진 양파와 슬라이스한 마늘을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "노릇해지도록 충분히 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "노릇해지도록 충분히 볶는다",
          "color": "pink"
        },
        "pu2": null,
        "note": "10분 이상 볶기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 슬라이스한 양송이를 넣고 조금 더 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "A)를 넣고 끓으면 약불로 줄여",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "A)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "15분 이상 농도가 나도록 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "15분 이상",
          "color": "red"
        },
        "pu2": null,
        "note": "( 뚜껑 열고 )",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 꿀과 후추를 살린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "달군 팬에 소고기를 올리고 스테이크시즈닝을 뿌려 굽는다",
        "text": "",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": "연기가 날 정도로"
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 구운 고기를 호일에 싸서 휴지 시킨다 (10분)",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "휴지 시킨다",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "고기 구운 팬에 양파를 0.8cm 두께의 링으로 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 센불에 충분히 볶아 소금·후추로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "센불에 충분히 볶아",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "6",
        "lead": "",
        "text": "접시 바닥에 구운 양파를 깔고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 구운 고기를 썰어 담는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "7",
        "lead": "",
        "text": "소스를 뿌리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 마늘칩·파마산치즈, 다진 파슬리를 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/galic-steak.jpg?v=20261207n",
      "credit": "카일 님이 올린 실제 완성 사진 (2026.12.07)",
      "source": ""
    },
    {
      "src": "samples/galicsteak-00.jpg?v=20261207n",
      "credit": "만개의레시피 #6836908 · 아내의식탁 「갈릭스테이크」",
      "source": "https://www.10000recipe.com/recipe/6836908"
    },
    {
      "src": "samples/galicsteak-01.jpg?v=20261207n",
      "credit": "만개의레시피 #3408911 · ε淚♡多З 「홈메이드 갈릭스테이크」",
      "source": "https://www.10000recipe.com/recipe/3408911"
    },
    {
      "src": "samples/galicsteak-02.jpg?v=20261207n",
      "credit": "만개의레시피 #1718642 · 짱구맘 「갈릭스테이크」",
      "source": "https://www.10000recipe.com/recipe/1718642"
    },
    {
      "src": "samples/galicsteak-03.jpg?v=20261207n",
      "credit": "만개의레시피 #2608244 · 과일짱 「갈릭 스테이크」",
      "source": "https://www.10000recipe.com/recipe/2608244"
    },
    {
      "src": "samples/galicsteak-04.jpg?v=20261207n",
      "credit": "만개의레시피 #7045146 · 좋아좋아3 「채끝스테이크」",
      "source": "https://www.10000recipe.com/recipe/7045146"
    },
    {
      "src": "samples/galicsteak-05.jpg?v=20261207n",
      "credit": "만개의레시피 #6962286 · 아린파덜 「갈릭 스테이크」",
      "source": "https://www.10000recipe.com/recipe/6962286"
    },
    {
      "src": "samples/galicsteak-06.jpg?v=20261207n",
      "credit": "만개의레시피 #6840760 · 스토리+The story 「홈파티음식 갈릭스테이크 만들기」",
      "source": "https://www.10000recipe.com/recipe/6840760"
    },
    {
      "src": "samples/galicsteak-07.jpg?v=20261207n",
      "credit": "만개의레시피 #1572462 · 낙서 「마늘 많이 먹기 갈릭 스테이크」",
      "source": "https://www.10000recipe.com/recipe/1572462"
    },
    {
      "src": "samples/galicsteak-08.jpg?v=20261207n",
      "credit": "만개의레시피 #7057214 · 뿡씨스터즈 「간편 밀키트 갈릭 스테이크」",
      "source": "https://www.10000recipe.com/recipe/7057214"
    },
    {
      "src": "samples/galicsteak-09.jpg?v=20261207n",
      "credit": "만개의레시피 #6959738 · 스마일로즈의건강밥상 「전기밥솥으로 만드는 한그릇밥 갈릭스테이크」",
      "source": "https://www.10000recipe.com/recipe/6959738"
    }
  ],
  "originalScan": "originals/galic-steak.jpg"
};

  /* =====================================================================
     2026-12-07 밤 — MYBOX 신규 12장(손글씨 7장 + 음식 사진 5장)에서 옮긴 6건
     손글씨 7장 중 〈갈비탕〉이 2장이라 레시피는 6건이다.
     ===================================================================== */
  var SRC_V = "?v=20261209b";

  /* ---- 마늘칩 만들기 ---- */
  var GARLIC_CHIP = {
    v: 1, title: "마늘칩 만들기", head: { text: "", color: "green" },
    nation: "양식", kind: "튀김", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "마늘", color: "ink", underline: "none", pu: { text: "마늘", color: "green" }, note: "슬라이서로 얇게 — 분량은 원본에 없음", noteColor: "pink" },
        { text: "기름 (140~150도)", color: "ink", underline: "none", pu: null, note: "작은 냄비에 ⅓~½ 정도", noteColor: "pink" },
        { text: "파마잔 치즈", color: "ink", underline: "none", pu: null, note: "또는 소금으로 간한다", noteColor: "pink" }
      ],
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "슬라이서를 이용해 마늘을 얇게 썰어", color: "ink", underline: "none", pu: { text: "슬라이서를 이용해", color: "green" }, note: "", bubble: "" },
        { no: "", text: "→ 뚜껑 잘 끼고 슬라이서로 밀기", color: "green", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "— 일정한 두께로 썰어야 고르게 튀겨진다", color: "pink", underline: "none", pu: { text: "일정한 두께로", color: "pink" }, note: "", bubble: "" },
        { no: "", text: "→ 냉수에 1시간 이상 담가 두었다가", color: "ink", underline: "none", pu: { text: "1시간 이상", color: "red" }, note: "", bubble: "" },
        { no: "", text: "체에 건져 물기를 빼다", color: "ink", underline: "none", pu: null, note: "중간에 1~2번 물을 갈아가며", noteColor: "pink", bubble: "" },
        { no: "2", text: "140~150도의 낮은 온도의 기름에\n적당량의 마늘을 넣고 튀기다가 거품이 없어질 때까지\n기다렸다가 저어가며 튀긴다", color: "ink", underline: "none", pu: { text: "기다렸다가 저어가며", color: "green" }, note: "", bubble: "" },
        { no: "", text: "→ 옅은 갈색이 나면 건져서 식힌다", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "키친타올에 올려 기름기 제거", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "(작은 냄비에 기름 ⅓~½ 정도 채운 후\n중불에 기름을 달구다가 살짝 갈색이 생기면\n약불로 줄여 3~4번에 나눠 튀긴다)", color: "ink", underline: "none", pu: { text: "중불에", color: "red" }, pu2: { text: "약불로", color: "red" }, note: "", bubble: "" },
        { no: "3", text: "파마잔 치즈나 소금으로 간한다", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      tips: [
        { text: "샐러 완전 밀봉 후 냉동보관", color: "green", pu: { text: "완전 밀봉", color: "pink" }, pu2: null },
        { text: "제습제 넣어 지퍼백에 보관", color: "pink", pu: null, pu2: null },
        { text: "스테이크, 와인안주·토마토 파스타, 육류가 들어가는 샐러드 위에 토핑!", color: "green", pu: null, pu2: null }
      ]
    },
    samples: [
      { src: "samples/garlicchip-00.jpg" + SRC_V, credit: "만개의레시피 #6886738 「여기저기 쓰기좋은 마늘칩 만들기」", source: "https://www.10000recipe.com/recipe/6886738" },
      { src: "samples/garlicchip-01.jpg" + SRC_V, credit: "만개의레시피 #7022795 「간단 마늘 후레이크 · 마늘 칩 만드는 법」", source: "https://www.10000recipe.com/recipe/7022795" },
      { src: "samples/garlicchip-02.jpg" + SRC_V, credit: "만개의레시피 #7022466 「마늘튀김 요리」", source: "https://www.10000recipe.com/recipe/7022466" },
      { src: "samples/garlicchip-03.jpg" + SRC_V, credit: "만개의레시피 #6926010 「돼지고기 마늘튀김」", source: "https://www.10000recipe.com/recipe/6926010" }
    ],
    originalScan: "originals/mneul-chip.jpg"
  };

  /* ---- 스테이크 ---- */
  var STEAK = {
    v: 1, title: "스테이크", head: { text: "", color: "green" },
    nation: "양식", kind: "메인요리", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "소고기", color: "ink", underline: "none", pu: { text: "소고기", color: "green" }, note: "키친타올로 핏물제거 후 냉장보관", noteColor: "ink" },
        { text: "허브류 · 레드와인 · 오일", color: "ink", underline: "none", pu: null, note: "마리네이드 순서", noteColor: "ink" },
        { text: "소금 · 후추", color: "ink", underline: "none", pu: null, note: "소금은 굽기 전에", noteColor: "green" }
      ],
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "소고기: 키친타올로 핏물제거 후 냉장보관", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 남은 고기는 키친타올에 싼 후 밀봉해 냉동보관", color: "ink", underline: "none", pu: { text: "밀봉해 냉동보관", color: "pink" }, note: "사용시 냉장해동", noteColor: "pink", bubble: "" },
        { no: "2", text: "상온 온도에서 굽기", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 여름: 1시간  겨울: 2시간 정도 미리 상온에 꺼내 놓는다", color: "ink", underline: "green", pu: null, note: "냉장온도로 구우면 겉은 타고 속은 안익는다", noteColor: "green", bubble: "" },
        { no: "", text: "— 허브류·레드와인·오일 순으로 마리네이드 한다", color: "ink", underline: "none", pu: null, note: "소금은 반드시 굽기 전에 뿌린다", noteColor: "green", bubble: "" },
        { no: "3", text: "팬에서 연기가 날 정도로 팬을 달군 상태에서 굽는다", color: "ink", underline: "none", pu: { text: "팬을 달군 상태", color: "pink" }, note: "최대한 센불", noteColor: "pink", bubble: "" },
        { no: "", text: "→ 4분 굽고 뒤집어 3분 ┐\n   4분 굽고 뒤집어 2분 ┘", color: "ink", underline: "none", pu: { text: "2분", color: "pink" }, note: "건드리지 말고 그대로 굽기 · 미디엄", noteColor: "pink", bubble: "" },
        { no: "4", text: "흰접시에 써서 10분간 휴지 시킨다", color: "ink", underline: "none", pu: { text: "10분간", color: "red" }, note: "", bubble: "" },
        { no: "", text: "→ 뜨거운 상태에서 썰면 육즙이 빠져 나간다", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      tips: []
    },
    samples: [
      { src: "samples/steak-00.jpg" + SRC_V, credit: "만개의레시피 #6901578 「예사롭지 않은 스테이크」", source: "https://www.10000recipe.com/recipe/6901578" },
      { src: "samples/steak-01.jpg" + SRC_V, credit: "만개의레시피 #6920743 「스테이크 맛있게 굽기 — 에어프라이어로 완성」", source: "https://www.10000recipe.com/recipe/6920743" },
      { src: "samples/steak-02.jpg" + SRC_V, credit: "만개의레시피 #6951957 「고든램지 스테이크 맛있게 굽는 법」", source: "https://www.10000recipe.com/recipe/6951957" },
      { src: "samples/steak-03.jpg" + SRC_V, credit: "만개의레시피 #6880908 「등심스테이크」", source: "https://www.10000recipe.com/recipe/6880908" }
    ],
    originalScan: "originals/steak.jpg"
  };

  /* ---- 야채구이 ---- */
  var YACHAE_GUI = {
    v: 1, title: "야채구이", head: { text: "", color: "green" },
    nation: "양식", kind: "메인요리", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "1. 주키니 호박 · 파프리카 · 단호박 · 새송이 버섯 · 아스파라거스 등", color: "ink", underline: "green", pu: null, note: "", bubble: "" },
        { text: "— 고구마 · 가지\n   양송이 · 파인애플", color: "green", underline: "none", pu: null, note: "", bubble: "" },
        { text: "— 소금 : 후추", color: "green", underline: "none", pu: null, note: "", bubble: "" }
      ],
      box: {
        show: true, label: "* 발사믹 크림", labelColor: "red",
        lines: [{ text: "발사믹 크림", color: "ink", underline: "none", pu: null, note: "뿌려서 낸다", noteColor: "pink", group: false }],
        group: { label: "", color: "pink", lineColor: "purple" }
      }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "주키니 · 단호박 · 새송이: 모양대로 0.8cm 두께로 썰고", color: "ink", underline: "none", pu: { text: "0.8cm", color: "pink" }, note: "", bubble: "" },
        { no: "", text: "파프리카: 큼직하게 썰다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "아스파라거스: 밑동의 껍질을 벗기고 2~3등분 한다", color: "ink", underline: "none", pu: { text: "2~3등분", color: "pink" }, note: "½ 밑동 제거 · ⅓은 필러로 껍질 제거", noteColor: "pink", bubble: "" },
        { no: "2", text: "달군 그릴 팬에 오일을 살짝 바르고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 센불에 야채를 굽는다", color: "ink", underline: "none", pu: { text: "센불에", color: "red" }, note: "겉면만 그을리게 굽기", noteColor: "green", bubble: "" },
        { no: "", text: "→ 소금 · 후추로 간하다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "3", text: "접시에 담고 발사믹크림을 뿌려 낸다", color: "ink", underline: "none", pu: { text: "발사믹크림", color: "pink" }, note: "", bubble: "" }
      ],
      tips: []
    },
    samples: [
      { src: "photos/yachae-gui.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈릭 스테이크 · 야채구이)", source: "" },
      { src: "samples/yachaegui-00.jpg" + SRC_V, credit: "만개의레시피 #6918300 「에어프라이어표 버섯채소구이」", source: "https://www.10000recipe.com/recipe/6918300" },
      { src: "samples/yachaegui-01.jpg" + SRC_V, credit: "만개의레시피 #6935034 「에어프라이어 모둠채소 구이」", source: "https://www.10000recipe.com/recipe/6935034" },
      { src: "samples/yachaegui-02.jpg" + SRC_V, credit: "만개의레시피 #7028209 「야채 구이 레시피」", source: "https://www.10000recipe.com/recipe/7028209" }
    ],
    originalScan: "originals/yachae-gui.jpg"
  };

  /* ---- 갈릭소스 해산물 버터구이 ---- */
  var GARLIC_SEAFOOD = {
    v: 1, title: "갈릭소스 해산물 버터구이", head: { text: "", color: "green" },
    nation: "양식", kind: "메인요리", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "1. 버터 2T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "전복 2~3마리", color: "ink", underline: "none", pu: { text: "전복", color: "green" }, note: "", bubble: "" },
        { text: "(예) 문어 · 가리비", color: "green", underline: "none", pu: null, note: "", bubble: "" },
        { text: "새우 6~8마리", color: "ink", underline: "none", pu: { text: "새우", color: "pink" }, note: "", bubble: "" },
        { text: "코스트코 21~25 size", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "오징어 1마리", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "a) 소금", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", group: true, bubble: "" },
        { text: "후추", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "2. 레몬 · 베이비 채소", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "노랑 · 빨강 파프리카", color: "ink", underline: "none", pu: null, note: "□ 썰기", noteColor: "pink", bubble: "" }
      ],
      box: {
        show: true, label: "* 갈릭소스", labelColor: "red",
        lines: [
          { text: "녹인버터 1T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
          { text: "마요네즈 5T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
          { text: "다진마늘 1T", color: "ink", underline: "none", pu: { text: "다진마늘 1T", color: "pink" }, note: "곱게 다지기", noteColor: "pink", bubble: "" },
          { text: "꿀 1T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
          { text: "레몬즙 1t", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
          { text: "소금 약간", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
        ],
        group: { label: "", color: "pink", lineColor: "purple" }
      }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "준비한 해산물: 손질한다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "전복 · 오징어: 먹기 좋게 썬다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 수분제거 후 소금 · 후추 뿌린다", color: "ink", underline: "none", pu: { text: "수분제거", color: "pink" }, note: "", bubble: "" },
        { no: "2", text: "팬에 버터 두르고 해산물을 굽는다", color: "ink", underline: "green", pu: null, note: "(예) 오일스프레이 200도에 굽는다", noteColor: "green", bubble: "" },
        { no: "3", text: "갈릭소스 · 베이비 채소 · 레몬과 함께 담아낸다", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      tips: [
        { text: "고운 고춧가루 뿌린다", color: "ink", pu: { text: "고운 고춧가루", color: "pink" }, pu2: null },
        { text: "느끼함 잡아준다", color: "pink", pu: null, pu2: null }
      ]
    },
    samples: [
      { src: "photos/garlic-seafood.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈릭소스 해산물 버터구이)", source: "" },
      { src: "samples/seafoodbutter-00.jpg" + SRC_V, credit: "만개의레시피 #6861298 「전복버터구이 만들기」", source: "https://www.10000recipe.com/recipe/6861298" },
      { src: "samples/seafoodbutter-01.jpg" + SRC_V, credit: "만개의레시피 #6986161 「새우 오징어 고등어 해산물 버터구이」", source: "https://www.10000recipe.com/recipe/6986161" },
      { src: "samples/seafoodbutter-02.jpg" + SRC_V, credit: "만개의레시피 #6875234 「갈릭버터새우구이」", source: "https://www.10000recipe.com/recipe/6875234" }
    ],
    originalScan: "originals/galic-seafood.jpg"
  };

  /* ---- 갈비탕 (손글씨 2장 중 정리본을 원본으로) ---- */
  var GALBITANG = {
    v: 1, title: "갈비탕 1", head: { text: "", color: "green" },
    nation: "한식", kind: "국·찌개", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "1. 갈비 (찜용) 1kg", color: "ink", underline: "none", pu: { text: "찜용", color: "pink" }, note: "", bubble: "" },
        { text: "잡뼈 1kg", color: "ink", underline: "none", pu: null, note: "살이 많이 붙어 있는 것은 갈비와 함께 끓여 사용!", noteColor: "pink", bubble: "" },
        { text: "2. 물 4ℓ", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "a) 다시마 20cm", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", group: true, bubble: "" },
        { text: "무 900g", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "양파 1개", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "대파 1대", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "마늘 10개", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "생강 1톨", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "통후추 1T", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "수삼 2뿌리", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "대추 6~7개", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "3. 육수 3ℓ", color: "ink", underline: "none", pu: null, note: "부족하면 물로 3ℓ 맞춘다", noteColor: "pink", bubble: "" },
        { text: "청장 1T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "소금 1.5T", color: "ink", underline: "green", pu: null, note: "천일염", noteColor: "green", bubble: "" },
        { text: "4. 불린 당면 · 대파 · 달걀지단", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "갈비 · 잡뼈: 냉수에 1시간 담가 핏물을 빼다", color: "ink", underline: "none", pu: { text: "1시간", color: "pink" }, note: "", bubble: "" },
        { no: "", text: "중간중간 물을 1~2번 갈아준다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "2", text: "끓는 물에 갈비와 잡뼈를 넣고 데친 후", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 흐르는 물에 씻는다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "3", text: "냄비에 물과 a)를 넣고 끓으면", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 다시마는 건져 내고 갈비와 잡뼈를 넣고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "중불에 1시간 끓인다", color: "ink", underline: "none", pu: { text: "중불에", color: "red" }, pu2: { text: "1시간", color: "red" }, note: "", bubble: "" },
        { no: "", text: "→ 중간에 무는 미리 건진다", color: "ink", underline: "none", pu: { text: "건진다", color: "pink" }, note: "30분 지나면", noteColor: "pink", bubble: "" },
        { no: "4", text: "갈비는 따로 건져 기름기를 제거하고 무는 나박 썰고 육수는 면보에 거른다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "냉장고에 두어 기름기 걷어낸다", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "5", text: "냄비에 육수와 청장 · 소금 · 무 · 갈비를 넣고 한소끔 끓인다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "6", text: "끓는 갈비탕에 불린 당면을 살짝 넣었다가 건져 그릇에 담고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 갈비탕 · 대파 · 달걀지단을 담아낸다", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      tips: [
        { text: "그릇을 데워서 사용 — 후춧가루!", color: "green", pu: { text: "데워서", color: "red" }, pu2: null }
      ]
    },
    samples: [
      { src: "photos/galbitang-1.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈비탕)", source: "" },
      { src: "photos/galbitang-2.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈비탕 2)", source: "" },
      { src: "samples/galbitang-00.jpg" + SRC_V, credit: "만개의레시피 #6861803 「집에서 푸~욱 갈비탕 끓이는법」", source: "https://www.10000recipe.com/recipe/6861803" },
      { src: "samples/galbitang-01.jpg" + SRC_V, credit: "만개의레시피 #6972663 「갈비탕 고기는 야들야들 기름기 없이」", source: "https://www.10000recipe.com/recipe/6972663" },
      { src: "samples/galbitang-02.jpg" + SRC_V, credit: "만개의레시피 #6835872 「백주부 갈비탕」", source: "https://www.10000recipe.com/recipe/6835872" }
    ],
    originalScan: "originals/galbitang.jpg"
  };

  /* ---- 갈비탕 2 (같은 요리 다른 장 — 2026-12-07 사용자가 1·2로 나눠 달라고 해 분리) ---- */
  var GALBITANG_2 = {
    v: 1, title: "갈비탕 2", head: { text: "", color: "green" },
    nation: "한식", kind: "국·찌개", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "1. 갈비 1.2kg", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "물 4리터", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "a) 무 400g", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", group: true, bubble: "" },
        { text: "대파 뿌리 6개", color: "ink", underline: "green", pu: null, note: "", group: true, bubble: "" },
        { text: "(예) 대파 흰부분 그대로", color: "green", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "양파 100g", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "마늘 40g", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "생강 20g", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "통후추 40알", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "2. 다시마 5장", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "b) 추간장", color: "ink", underline: "none", pu: { text: "b)", color: "red" }, note: "", group: true, bubble: "" },
        { text: "소금", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "다진마늘", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "후추", color: "ink", underline: "none", pu: null, note: "약간씩", noteColor: "ink", group: true, bubble: "" },
        { text: "c) 당면 200g", color: "ink", underline: "none", pu: { text: "c)", color: "red" }, note: "", bubble: "" },
        { text: "대파 1대", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "청 · 홍고추 1~2개", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "대추 1~2알", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "3. 달걀 3개", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "갈비 : 기름기 떼어내고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "찬물에 담궈 4시간 충분히 핏물 빼기", color: "ink", underline: "green", pu: null, note: "", bubble: "" },
        { no: "", text: "(중간중간 물 갈아가며 빼주면\n   2시간 정도면 된다)", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "2", text: "우선 고기가 잠길 정도의 물을 붓고 끓여주고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "센불에서 후루룩 한번 끓여내고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "팔팔 끓으면 체에 밭쳐 고기 씻고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "물 버린 후 갈비와 냄비 씻고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "3", text: "다시 새로 고기양 대비 물 3.5배 붓는다", color: "ink", underline: "none", pu: { text: "3.5배", color: "pink" }, note: "1.5배", noteColor: "pink", bubble: "" },
        { no: "", text: "→ 센불에서 끓이다", color: "ink", underline: "none", pu: { text: "센불에서", color: "green" }, note: "", bubble: "" },
        { no: "", text: "(불순물 건어내기)", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "팔팔 끓어 오르면 중약불로 줄여", color: "ink", underline: "none", pu: { text: "중약불로 줄여", color: "green" }, note: "", bubble: "" },
        { no: "", text: "1시간 정도 푹 끓여 준다", color: "ink", underline: "none", pu: { text: "1시간 정도", color: "green" }, note: "", bubble: "" },
        { no: "", text: "(→ 중약불로 줄일 때 a) 넣어 끓이기)", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", bubble: "" },
        { no: "", text: "더 이상 불순물이 안올라오고\n국물이 깨끗할 때 a) 넣기", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "4", text: "고기가 부드부드 해지면 체에 받쳐", color: "ink", underline: "none", pu: { text: "부드부드", color: "pink" }, note: "", bubble: "" },
        { no: "", text: "고기가 분리될 정도", color: "pink", underline: "pink", pu: null, note: "", bubble: "" },
        { no: "", text: "고기와 국물 분리하고 (건더기 국물짜기)", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 국물은 찬곳에서 식힌후", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "위에 굳은 기름 걷어내기", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "5", text: "기름 걷어낸 국물에 다시 갈비고기 담고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "다시마 넣어 한소끔 끓이고", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "6", text: "b) 넣어 간한 후 c) 넣고 후루룩 한소끔 끓여 달걀지단 곁들여 상에 내기", color: "ink", underline: "none", pu: { text: "b)", color: "red" }, pu2: { text: "c)", color: "red" }, note: "", bubble: "" }
      ],
      tips: [
        { text: "→ 갈비맛 좋은 풍성한 갈비탕 끓이려면 이때 새우 · 전복 · 문어 등 해물 넣어주기", color: "ink", pu: null, pu2: null }
      ]
    },
    samples: [
      { src: "photos/galbitang-2.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈비탕)", source: "" },
      { src: "photos/galbitang-1.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈비탕)", source: "" },
      { src: "samples/galbitang-04.jpg" + SRC_V, credit: "만개의레시피 #6880717 「맑은 갈비탕 만들기」", source: "https://www.10000recipe.com/recipe/6880717" },
      { src: "samples/galbitang-03.jpg" + SRC_V, credit: "만개의레시피 #6874823 「깊은맛 시원한 갈비탕 끓이는법」", source: "https://www.10000recipe.com/recipe/6874823" }
    ],
    originalScan: "originals/galbitang-2.jpg"
  };

  /* ---- 감바스 ---- */
  var GAMBAS = {
    v: 1, title: "감바스", head: { text: "식사·술안주!", color: "green" },
    nation: "양식", kind: "메인요리", by: "헵번", leaf: true,
    ingredients: {
      label: "재료",
      group: { label: "", color: "pink", lineColor: "purple" },
      items: [
        { text: "1. 올리브 오일 4T", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "마늘 8~10쪽", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "2. 새우 300g", color: "ink", underline: "none", pu: { text: "새우 300g", color: "pink" }, note: "코스트코 31~41 size", noteColor: "pink", bubble: "해동후 사용" },
        { text: "a) 페페론치노 3~4개", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", group: true, bubble: "" },
        { text: "화이트와인 1T", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "(예) 청주", color: "green", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "소금 ⅓작은술", color: "ink", underline: "none", pu: null, note: "", group: true, bubble: "" },
        { text: "3. 파슬리 약간", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { text: "바게트 적당량", color: "ink", underline: "none", pu: null, note: "", bubble: "" }
      ],
      box: { show: false, label: "* 양념", labelColor: "red", lines: [], group: { label: "", color: "pink", lineColor: "purple" } }
    },
    steps: {
      label: "만들기",
      items: [
        { no: "1", text: "마늘: 꽁지 떼어낸다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "새우: a)에 재운다", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", bubble: "" },
        { no: "2", text: "팬에 올리브유를 두르고", color: "ink", underline: "none", pu: null, note: "법랑이!", noteColor: "pink", bubble: "" },
        { no: "", text: "→ 마늘을 넣고", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "중불에 익힌다", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 노릇하게 색이 나면", color: "ink", underline: "none", pu: { text: "노릇하게 색이 나면", color: "pink" }, note: "", bubble: "" },
        { no: "", text: "새우를 넣고 볶는다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "→ 파슬리를 뿌린다", color: "pink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "3", text: "바게트를 구워 같이 낸다", color: "ink", underline: "none", pu: null, note: "", bubble: "" },
        { no: "", text: "한번에 버터 발라 굽기", color: "pink", underline: "none", pu: { text: "한번에 버터 발라", color: "pink" }, note: "200도에 6분", noteColor: "pink", bubble: "" },
        { no: "", text: "(예) 프라이팬 구워도 ok!", color: "green", underline: "none", pu: null, note: "", bubble: "" }
      ],
      tips: []
    },
    samples: [
      { src: "photos/gambas.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (감바스)", source: "" },
      { src: "samples/gambas-00.jpg" + SRC_V, credit: "만개의레시피 #6920327 「스페인 새우요리 감바스 만들기」", source: "https://www.10000recipe.com/recipe/6920327" },
      { src: "samples/gambas-01.jpg" + SRC_V, credit: "만개의레시피 #6944643 「간단하게 뚝딱 만드는 감바스」", source: "https://www.10000recipe.com/recipe/6944643" },
      { src: "samples/gambas-02.jpg" + SRC_V, credit: "만개의레시피 #6884805 「감바스 알 아히요 만들기」", source: "https://www.10000recipe.com/recipe/6884805" }
    ],
    originalScan: "originals/gambas.jpg"
  };

  /* =====================================================================
     2026-12-07 밤 — 사용자가 보낸 손글씨 3장 더 (스트라치아텔라 · 잔 멸치 마늘 볶음 · 미나리 곰탕 토핑)
     ===================================================================== */
  var STRACCHIATELLA = {
  "v": 1,
  "title": "스트라치아텔라",
  "head": {
    "text": "김영빈 · 수라재",
    "color": "green"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "items": [
      {
        "text": "1. 생모짜렐라 1개 200g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "생모짜렐라 1개",
          "color": "pink"
        },
        "note": "원형",
        "bubble": "",
        "noteColor": "pink"
      },
      {
        "text": "마스카포네 치즈 80~120g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "생크림 50~100ml",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "소금 3~4꼬집",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "text": "모짜렐라를 체에 밭쳐",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "유청에서 꺼내 수분을 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "2",
        "text": "모짜렐라를 손이나 가위로 찢어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "작시 쪼개어준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "3",
        "text": "마스카포네 치즈는 그릇에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "부드럽게 풀어놓다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "4",
        "text": "생크림을 넣어서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "농도를 원하는 대로 조정시킨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "소금으로 간을 맞춘다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "5",
        "text": "냉장에서 1~2시간 숙성하면",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "1~2시간",
          "color": "pink"
        },
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "지방이 굳고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "모짜렐라의 섬유 구조가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "유청을 품어면서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "스트라치아텔라가 만들어진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "뻑뻑한 농도 원하시면",
        "color": "ink",
        "pu": {
          "text": "뻑뻑한 농도",
          "color": "green"
        },
        "pu2": null
      },
      {
        "text": "마스카포네 치즈를 늘리고",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "생크림 양은 줄인다.",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "부드러운 상태를 좋아하면",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "마스카포네는 적고",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "생크림은 외에로 넣어준다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "samples/stracchiatella-04.jpg" + SRC_V,
      "credit": "만개의레시피 #6984313 「부라타치즈, 집에서 뚝딱 만들어부렸다」",
      "source": "https://www.10000recipe.com/recipe/6984313"
    },
    {
      "src": "samples/stracchiatella-06.jpg" + SRC_V,
      "credit": "만개의레시피 #7078194 「부라타치즈 먹는 법」",
      "source": "https://www.10000recipe.com/recipe/7078194"
    },
    {
      "src": "samples/stracchiatella-02.jpg" + SRC_V,
      "credit": "위키미디어 공용 「Stracciatella di Bufala, with tomatoes」 CC BY-SA 3.0",
      "source": "https://commons.wikimedia.org/wiki/File:Stracciatella_di_Bufala,_with_tomatoes.jpg"
    },
    {
      "src": "samples/stracchiatella-03.jpg" + SRC_V,
      "credit": "위키미디어 공용 「Pomodoro con stracciatella」 CC BY-SA 3.0",
      "source": "https://commons.wikimedia.org/wiki/File:Pomodoro_con_stracciatella_(cropped).jpg"
    }
  ],
  "originalScan": "originals/strachiatella.jpg"
};

  var MYEOLCHI_MAREUL = {
  "v": 1,
  "title": "잔 멸치 마늘 볶음",
  "head": {
    "text": "김영빈 · 수라재",
    "color": "green"
  },
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "items": [
      {
        "text": "1. 잔 멸치 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "2. 식용유 2~3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "마늘 반 줌",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "소금 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "text": "3. 물엿 2~3T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "note": "",
        "bubble": "",
        "group": true
      },
      {
        "text": "예) 올리고당 2~3T",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": "",
        "group": true
      },
      {
        "text": "예) 설탕 1T",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": "",
        "group": true
      },
      {
        "text": "맛술 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": "",
        "group": true
      },
      {
        "text": "물 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": "",
        "group": true
      },
      {
        "text": "4. 통깨 · 참기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "text": "멸치 : 지저분한 것을 골라내고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "씻어 내린다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "씻어",
          "color": "pink"
        },
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "(잔 멸치의 잔 가시·간 등을 씨에 씨켜야",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "깨끗한 멸치 볶음을 만들 수 있다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 이 불순물이 볶음에 타서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "타서 없애고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "익지저해는 볶음을 대상고 못 해",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "방해된다)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "2",
        "text": "마늘 : 편썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "적당하게 편으로 썰어 편썰다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "3",
        "text": "팬에 오일은 약간 두르고",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "약간",
          "color": "red"
        },
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "약간 정도의 불에 향을 올리다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "(워 세면 향이 바로가 정에 오일에 타서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "강한 향이 남고 풍미도 남지 않는다)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "4",
        "text": "마늘향이 충분히 우러나면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "마늘에서 오일이 우러 난다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "5",
        "text": "다시 잔멸치를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "중불로 볶아 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "6",
        "text": "충격에서 갑자기 불리내면은 타서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "익사가지 고생신다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "(생강·마늘·콩 등을 원리에 넣어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "따라서 팬 자체가 열이 너무 많으면 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "가열에 붙어서 자주 비게 되면 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "명지에 생아줘야)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "7",
        "text": "깨와 참기름을 부쳐 고루 섞은 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "그릇 접시에 옮겨서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "재빨리 냉각한 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "완전히 식으면 밀폐용기에 넣어 보관한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "Tip : 간은 마늘에만 살짝 · 멸치는 단맛만",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "Tip : 중요한건 불 · 중불에서 중약불로 은은하게 볶는다",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "마늘향이 베인 오일을",
        "color": "ink",
        "pu": {
          "text": "마늘향이 베인 오일",
          "color": "green"
        },
        "pu2": null
      },
      {
        "text": "간편하게 고르게 코팅해야",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "타지 않거나 눌어붙지 않는다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "이때 마늘을 적으면 마늘향이",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "오일에 코팅에 맞춰 볶는다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "자세히 볶으면 센 불에",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "계속하면 마늘 가루가 타일 것만",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "골고루 섞어 볶아",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "볶음 요리 후 윤기를 오래 유지 하려면",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "마늘이 있는 팬에 두면",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "전혀 안된다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "켜져있는 동안 마늘이",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "미열에 놓아버리기 때문에",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "자꾸 더 오래 두면서 살아지고",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "완전히 시커멓게 변합니다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "samples/myeolchi-mareul-00.jpg" + SRC_V,
      "credit": "만개의레시피 #6876863 「갈릭 잔멸치볶음 — 청양고추도 팍팍 넣어 고소 칼칼하게」",
      "source": "https://www.10000recipe.com/recipe/6876863"
    },
    {
      "src": "samples/myeolchi-mareul-01.jpg" + SRC_V,
      "credit": "만개의레시피 #6948854 「들기름 듬뿍 넣어 촉촉한 잔멸치 볶음 만들기」",
      "source": "https://www.10000recipe.com/recipe/6948854"
    },
    {
      "src": "samples/myeolchi-mareul-04.jpg" + SRC_V,
      "credit": "만개의레시피 #6909512 「잔멸치볶음」",
      "source": "https://www.10000recipe.com/recipe/6909512"
    },
    {
      "src": "samples/myeolchi-mareul-02.jpg" + SRC_V,
      "credit": "만개의레시피 #6839837 「잔멸치볶음 · 호두멸치볶음 맛있게 만드는 법」",
      "source": "https://www.10000recipe.com/recipe/6839837"
    }
  ],
  "originalScan": "originals/myeolchi-mareul-bokkeum.jpg"
};

  var MINARI_TOPPING = {
  "v": 1,
  "title": "미나리 곰탕 토핑",
  "head": {
    "text": "김영빈 · 수라재",
    "color": "green"
  },
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "items": [
      {
        "text": "1. 미나리 200g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "note": "예) 부추",
        "bubble": "",
        "noteColor": "green"
      },
      {
        "text": "2. 볶은 통 들깨 50g (기호에 따라 가감)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "멸치액젓 20g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "삼게 멸치액젓 구매",
          "noteColor": "pink",
          "bubble": ""
        },
        {
          "text": "간장 10g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "샘표 501",
          "noteColor": "pink",
          "bubble": ""
        },
        {
          "text": "설탕 5g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "백설탕 ★",
          "noteColor": "green",
          "bubble": ""
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "준비단계 · 만들기",
    "items": [
      {
        "no": "준비 1",
        "text": "미나리 : 뿌리와 잎, 줄기를 제거하고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "흐르는 물에 3회 세척",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 깨끗이 씻어 물기를 탈탈히 제거해 준비",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "(미나리가 짧으면 어슷썰어서 사용해도 좋음 · 볶음시간이 짧지만 부드러운 식감을 위해 데치는 시간이 긴 것을 사용한다)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "1",
        "text": "미나리 : 끓는 물에 짧게 데쳐낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "(끓는 물에 5초간)",
        "bubble": "",
        "noteColor": "pink"
      },
      {
        "no": "2",
        "text": "양념을 미리 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "(양념이 충분한 것이 아니라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "양념이 묻은 듯 맺힌 정도가 point)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 깨가 없이 없으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "양념의 맺힌 임자로",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "씹힐 때 올라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "",
        "text": "양념은 적당히 보들보들한 상태 /",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      },
      {
        "no": "3",
        "text": "그릇에 옮겨 담아 통깨 뿌려낸다.",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "양념이 살짝만 미나리를 감싼 정도 !!",
        "color": "pink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "생미나리 생생한 향이 남으면 그 정도가 좋다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "웬만하면 자기 나온 양념은 쓴다",
        "color": "pink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "특히 설탕은 백설탕 !!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "samples/minari-topping-00.jpg" + SRC_V,
      "credit": "만개의레시피 #6863267 「향긋한 미나리무침 만들기」",
      "source": "https://www.10000recipe.com/recipe/6863267"
    },
    {
      "src": "samples/minari-topping-02.jpg" + SRC_V,
      "credit": "만개의레시피 #6953605 「미나리 무침 — 향긋한 봄내음 가득한 봄미나리 무침」",
      "source": "https://www.10000recipe.com/recipe/6953605"
    },
    {
      "src": "samples/minari-topping-03.jpg" + SRC_V,
      "credit": "만개의레시피 #6885907 「미나리무침 입안 향기가득」",
      "source": "https://www.10000recipe.com/recipe/6885907"
    },
    {
      "src": "samples/minari-topping-01.jpg" + SRC_V,
      "credit": "만개의레시피 #6910277 「미나리무침 만들기 — 향긋한 봄나물 반찬」",
      "source": "https://www.10000recipe.com/recipe/6910277"
    }
  ],
  "originalScan": "originals/minari-gomtang-topping.jpg"
};

  /* ---------- 시드: 〈감자 샐러드〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var POTATO_SALAD = {
    v: 1,
    title: "감자 샐러드",
    nation: "한식",
    kind: "밑반찬",
    by: "헵번",
    leaf: true,
    ingredients: {
      label: "재료",
      items: [
        /* '감자'에 초록 밑줄, 그 아래 초록 글씨 '수미감자' */
        { text: "1. 감자 5개", color: "ink", underline: "none", pu: { text: "감자", color: "green" }, note: "수미감자", noteColor: "green", group: false },
        /* 설탕·소금 두 줄은 빨간 꺾쇠로 묶여 있다 */
        { text: "a) 설탕 1T", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, note: "", noteColor: "pink", group: true },
        { text: "소금 ½t", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: true },
        { text: "2. 계란 2개", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false }
      ],
      group: { label: "", color: "pink", lineColor: "purple" },
      box: {
        show: true,
        label: "* 소스", labelColor: "red",
        lines: [
          { text: "마요네즈 6T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "레몬즙 1T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "연유 3.5T", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "소금 약간", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false },
          { text: "파슬리 약간", color: "ink", underline: "none", pu: null, note: "", noteColor: "pink", group: false }
        ],
        group: { label: "", color: "pink", lineColor: "purple" }
      }
    },
    steps: {
      label: "만들기",
      items: [
        /* 분홍 밑줄 밑에 분홍 글씨 주석이 두 군데라, 주석이 붙는 자리마다 줄을 나눴다 */
        { no: "1", lead: "", text: "감자 : 깍뚝썰기 해서", color: "ink", underline: "none", pu: { text: "깍뚝썰기", color: "pink" }, pu2: null, note: "4등분", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "포실하게 삶고", color: "ink", underline: "none", pu: { text: "포실하게 삶고", color: "pink" }, pu2: null, note: "마지막에 수분 날려준다", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "계란 : 완숙으로 삶는다", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", bubble: "" },
        { no: "", lead: "", text: "→ 뜨거울 때 a) 넣고 으깨준다", color: "ink", underline: "none", pu: { text: "a)", color: "red" }, pu2: null, note: "", noteColor: "pink", bubble: "" },
        { no: "2", lead: "", text: "소스 넣어 버무린다", color: "ink", underline: "none", pu: null, pu2: null, note: "", noteColor: "pink", bubble: "" }
      ],
      tips: [
        { text: "사과, 오이 넣어도 좋다!", color: "ink", pu: { text: "사과", color: "green" }, pu2: { text: "오이", color: "green" } },
        { text: "사과는 다져서 섞기 · 오이는 절였다 꼭 짜서", color: "green", pu: null, pu2: null }
      ]
    },
    samples: [
      { src: "photos/potato-salad.jpg" + SRC_V, credit: "카일 님이 2026-12-09에 보낸 완성 사진", source: "" },
      { src: "samples/potato-salad-00.jpg" + SRC_V, credit: "만개의레시피 #3989737 · 과일짱 「감자샐러드」", source: "https://www.10000recipe.com/recipe/3989737" },
      { src: "samples/potato-salad-01.jpg" + SRC_V, credit: "만개의레시피 #6850057 · 시크제이맘 「감자샐러드」", source: "https://www.10000recipe.com/recipe/6850057" },
      { src: "samples/potato-salad-02.jpg" + SRC_V, credit: "만개의레시피 #6915256 · beate 「감자샐러드」", source: "https://www.10000recipe.com/recipe/6915256" },
      { src: "samples/potato-salad-03.jpg" + SRC_V, credit: "만개의레시피 #6895732 · 손큰언니 「감자샐러드♡모닝빵이랑 함께 드세요^^」", source: "https://www.10000recipe.com/recipe/6895732" }
    ],
    originalScan: "originals/potato-salad.jpg"
  };

  /* ---- 기존 9건 참고 사진 4~5장으로 정리 (2026-12-07 사용자 요청) ---- */
  var KEEP_SAMPLES = {
    "hwangtae-jangajji": ["samples/hwangtae-02", "samples/hwangtae-03", "samples/hwangtae-04", "samples/hwangtae-05", "samples/hwangtae-08"],
    "damari-ganjang": ["samples/damari-01", "samples/damari-03", "samples/damari-04", "samples/damari-05", "samples/damari-07"],
    "yukjeon": ["samples/yukjeon-01", "samples/yukjeon-02", "samples/yukjeon-03", "samples/yukjeon-06", "samples/yukjeon-08"],
    "gimbap-bap": ["samples/gimbap-00", "samples/gimbap-01", "samples/gimbap-04", "samples/gimbap-06", "samples/gimbap-09"],
    "gaji-denbura": ["photos/gaji-denbura", "samples/gaji-denbura-00", "samples/gaji-denbura-02", "samples/gaji-denbura-03"],
    "gaji-oven": ["photos/gaji-oven", "samples/gaji-oven-00", "samples/gaji-oven-02", "samples/gaji-oven-06"],
    "yaksik": ["photos/yaksik", "samples/yaksik-01", "samples/yaksik-02", "samples/yaksik-03"],
    "beef-steak-ganjang": ["photos/beef-steak", "samples/beefsteak-01", "samples/beefsteak-02", "samples/beefsteak-05"],
    "galic-steak": ["photos/galic-steak", "photos/yachae-gui", "samples/galicsteak-01", "samples/galicsteak-00", "samples/galicsteak-08"]
  };
  var EXTRA_USER_PHOTO = {
    "galic-steak": { src: "photos/yachae-gui.jpg" + SRC_V, credit: "카일 님이 2026-12-07 MYBOX에 올린 실제 사진 (갈릭 스테이크 · 야채구이)", source: "" }
  };
  function pathKey(p) {
    p = String(p || "").split("?")[0];
    return /\.(jpg|jpeg|png|webp|gif)$/i.test(p) ? p : p + ".jpg";
  }
  function trimSamples(id, doc) {
    var keep = KEEP_SAMPLES[id];
    if (!keep) return doc;
    var byPath = {};
    (doc.samples || []).forEach(function (s) { byPath[pathKey(s.src)] = s; });
    var out = [];
    keep.forEach(function (p) {
      var key = pathKey(p);
      if (byPath[key]) out.push(byPath[key]);
      else if (EXTRA_USER_PHOTO[id] && key === pathKey(EXTRA_USER_PHOTO[id].src)) out.push(EXTRA_USER_PHOTO[id]);
    });
    if (out.length) doc.samples = out;
    return doc;
  }


  /* ---------- 시드: 〈감자채전〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GAMJA_CHAE_JEON = {
  "v": 1,
  "title": "감자채전",
  "nation": "한식",
  "kind": "전·부침",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 감자 (껍질 벗긴양) 350g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "파마산 치즈 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "포도씨유 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 ½T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "하인즈",
            "color": "pink"
          },
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매실청 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청양고추 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "양파 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "감자 : 가늘게 채썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물에 한번 헹군다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "물에 한번 헹군다",
          "color": "pink"
        },
        "note": "갈변방지",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 파마산치즈와 섞은 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "팬에 오일을 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "중.약불에 노릇하게 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "(처음에 뚜껑 닫고 지지고",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "나중에 뚜껑 열고 지진다 — 바삭)",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념장과 함께 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gamja-chae-jeon.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gamja-chae-jeon-00.jpg",
      "credit": "만개의레시피 #6871961 · 뽕림이 「백선생 레시피, 겉은 바삭 속은 쫀득한 감자채전 만들기」",
      "source": "https://www.10000recipe.com/recipe/6871961"
    },
    {
      "src": "samples/gamja-chae-jeon-01.jpg",
      "credit": "만개의레시피 #6919328 · 해피송가네농장 「감자채전」",
      "source": "https://www.10000recipe.com/recipe/6919328"
    },
    {
      "src": "samples/gamja-chae-jeon-02.jpg",
      "credit": "만개의레시피 #6874142 · 로즈의 맛수다 「감자채전 백종원 새둥지 감자채전 감자전 내맘대로 레시피」",
      "source": "https://www.10000recipe.com/recipe/6874142"
    },
    {
      "src": "samples/gamja-chae-jeon-03.jpg",
      "credit": "만개의레시피 #6833190 · 꽃청춘이주부 「[감자요리]감자채전 감자전 만드는법」",
      "source": "https://www.10000recipe.com/recipe/6833190"
    }
  ],
  "originalScan": "originals/gamja-chae-jeon.jpg"
};

  /* ---------- 시드: 〈감자탕〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GAMJA_TANG = {
  "v": 1,
  "title": "감자탕",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "head": {
    "text": "여름 보양식 (4人~6人)",
    "color": "green"
  },
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지 등뼈 3kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 대파·생강·월계수잎·통후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "+ 소주나 청주",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 5L",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "된장 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 우거지 800~1kg",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "우거지",
          "color": "green"
        },
        "note": "얼갈이·시래기·묵은지",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "→ 헹구어 염분 제거",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 된장 3T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "note": "해찬들",
        "noteColor": "pink",
        "group": false,
        "pu2": {
          "text": "된장 3T",
          "color": "pink"
        }
      },
      {
        "text": "고춧가루 6T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청장 5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 4T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진 생강 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 찐 감자 4~5개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "찐 감자 4~5개",
          "color": "pink"
        },
        "note": "큰것 2~3개",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "→ 중간 크기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 2대 — 어슷썰기",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "어슷썰기",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "깻잎 한줌 — 깻순 사용",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "부드러운 것은 나중에 얹어 내고 센 것은 익힌다",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "팽이 버섯",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "4. 콩깨죽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "c) 물 ½C",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "c)",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "날콩가루 4T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "들깨가루 4T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "→ 거피 한것",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "5. 겨자소스 — 간장1T·물1T·식초1T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "하인즈",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "설탕1t·겨자 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "돼지 등뼈 : 2~3시간 정도",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물을 갈아가며 핏물을 뺀다 ✳",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "물을 갈아가며 핏물을 뺀다",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냄비에 물을 넉넉히 붓고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "향신채를 넣고 끓으면 ✳",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "향신채를 넣고 끓으면",
          "color": "green"
        },
        "note": "고기 냄새 잡아 준다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "핏물 뺀 등뼈를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "핏물 뺀 등뼈를 넣고",
          "color": "green"
        },
        "note": "육즙이 덜 빠져 나간다",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "15분 정도 삶아",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "15분",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 물은 버리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뼈를 찬물에 헹군다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "뼈를 찬물에 헹군다",
          "color": "pink"
        },
        "note": "핏물 제거",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 삶은 등뼈와",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물과 된장을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "된장을",
          "color": "pink"
        },
        "note": "냄새 제거",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 15~30분 정도",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "15~30분",
          "color": "red"
        },
        "note": "중불에 끓인다",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "우거지에 b)를 버무려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "같이 넣고 푹 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "푹 끓인다",
          "color": "pink"
        },
        "note": "40~50분 정도",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 찐 감자 · 대파 · 깻잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "콩깨죽을 넣고 더 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "소금 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "그릇에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 팽이 버섯과 들깨가루를",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "팽이 버섯과 들깨가루를",
          "color": "green"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "부려 낸다 + 청양고추·홍고추",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "+ 청양고추·홍고추",
          "color": "green"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "• 생감자 일 경우 : 우거지 끓일 때 같이 넣기",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gamja-tang.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gamja-tang-00.jpg",
      "credit": "만개의레시피 #6842008 · 꼰닢캔디 「감자탕」",
      "source": "https://www.10000recipe.com/recipe/6842008"
    },
    {
      "src": "samples/gamja-tang-01.jpg",
      "credit": "만개의레시피 #6848254 · 심술이네집밥이야기 「얼갈이배추로 시원한 감자탕끓이기」",
      "source": "https://www.10000recipe.com/recipe/6848254"
    },
    {
      "src": "samples/gamja-tang-02.jpg",
      "credit": "만개의레시피 #6863372 · 각설탕식구들 「묵은지감자탕 맛있게 만들기」",
      "source": "https://www.10000recipe.com/recipe/6863372"
    },
    {
      "src": "samples/gamja-tang-03.jpg",
      "credit": "만개의레시피 #6873935 · 엘린84 「백종원 감자탕 레시피, 생각보다 너무 쉽고 맛있어요」",
      "source": "https://www.10000recipe.com/recipe/6873935"
    }
  ],
  "originalScan": "originals/gamja-tang.jpg"
};

  /* ---------- 시드: 〈강된장〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GANG_DOENJANG = {
  "v": 1,
  "title": "강된장",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소고기 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "등심·불고기 — 기름기 적은 부위",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "등심·불고기",
          "color": "green"
        },
        "note": "",
        "noteColor": "pink",
        "group": false,
        "pu2": {
          "text": "기름기 적은 부위",
          "color": "pink"
        }
      },
      {
        "text": "a) 청주 1t",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "10분정도 재다",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "무 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "깍뚝썰기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 오징어 1마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "큰것: 몸통만 / 작은것: 다리채로",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "애호박 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "깍뚝썰기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "표고버섯 2장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "기둥제거",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 청양고추 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 ½대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "다짐",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "멸치육수 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "된장 3T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "된장 3T",
            "color": "green"
          },
          "note": "해찬들 1½T + 집된장 1½T",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "고추장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "콩가루 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "멸치가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "머리·내장 제거 후",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "렌지에 1분 30초 돌려 식힌 후 커터기에 갈거나 절구에 빻아 사용",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "냄비에 재료1과 양념을",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "먼저 넣고 끓기 시작하면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 약불로 줄여 10분간 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "약불로 줄여 10분간",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "재료2 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "좀 더 끓이다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "좀 더 끓이다가",
          "color": "green"
        },
        "note": "5분 정도",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 불을 끄고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "청양고추와 대파를 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "• 보리밥 — 보리알·양배추 쪄서 먹기!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gang-doenjang.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gang-doenjang-00.jpg",
      "credit": "만개의레시피 #6847029 · 서재인 「짜지않아 더 맛있는 밥도둑 '강된장'」",
      "source": "https://www.10000recipe.com/recipe/6847029"
    },
    {
      "src": "samples/gang-doenjang-01.jpg",
      "credit": "만개의레시피 #6832483 · 양싸 「[강된장] 쌈싸먹을때 정말 맛있는 두부강된장 만들어볼까요」",
      "source": "https://www.10000recipe.com/recipe/6832483"
    },
    {
      "src": "samples/gang-doenjang-02.jpg",
      "credit": "만개의레시피 #6894819 · 메이플대니얼 「입맛돋우는 별미음식, 강된장 만드는법」",
      "source": "https://www.10000recipe.com/recipe/6894819"
    },
    {
      "src": "samples/gang-doenjang-03.jpg",
      "credit": "만개의레시피 #6878710 · 꽁이랑찡이랑 「강된장」",
      "source": "https://www.10000recipe.com/recipe/6878710"
    }
  ],
  "originalScan": "originals/gang-doenjang.jpg"
};

  /* ---------- 시드: 〈개성장떡〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GAESEONG_JANGTTEOK = {
  "v": 1,
  "title": "개성장떡",
  "nation": "한식",
  "kind": "전·부침",
  "by": "헵번",
  "leaf": true,
  "head": {
    "text": "도시락 반찬",
    "color": "green"
  },
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 찹쌀가루 (습식) 6C",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "6C",
          "color": "pink"
        },
        "note": "1kg",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 부추 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "다진다",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청양고추 3~4개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 5T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "고추장 5T",
            "color": "pink"
          },
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "된장 2T",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "된장 2T",
            "color": "pink"
          },
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "찹쌀가루 : 잘게 썬 부추·고추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "파와 나머지 양념재료들을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "고루 반죽한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "동글 납작하게 빚어",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "동글 납작하게 빚어",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "꾸덕꾸덕 하게 말리기",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "꾸덕꾸덕 하게 말리기",
          "color": "pink"
        },
        "note": "(24시간 안쪽으로 말리기)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "* 지퍼백에 담아 냉동",
        "color": "green",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 기름을 넉넉히 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "약불에 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "서서히 익히기",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "서서히 익히기",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gaeseong-jangtteok.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gaeseong-jangtteok-00.jpg",
      "credit": "만개의레시피 #6926501 · 재미마미 「고추장 장떡:투박하지만 참 정겨운 맛~」",
      "source": "https://www.10000recipe.com/recipe/6926501"
    },
    {
      "src": "samples/gaeseong-jangtteok-01.jpg",
      "credit": "만개의레시피 #7007628 · 쌀코지일흔집밥 「고추장장떡 장떡 만드는 법 고추장떡 부침개 황금 양념 비율」",
      "source": "https://www.10000recipe.com/recipe/7007628"
    },
    {
      "src": "samples/gaeseong-jangtteok-02.jpg",
      "credit": "만개의레시피 #7008881 · 노란장미 「장떡 만드는법~ 고추장장떡 부추장떡」",
      "source": "https://www.10000recipe.com/recipe/7008881"
    },
    {
      "src": "samples/gaeseong-jangtteok-03.jpg",
      "credit": "만개의레시피 #7045025 · 쑤니이 「매콤하고 맛있는 고추장장떡, 간단하고 쉬운 고추장떡 만들기」",
      "source": "https://www.10000recipe.com/recipe/7045025"
    }
  ],
  "originalScan": "originals/gaeseong-jangtteok.jpg"
};

  /* ---------- 시드: 〈겨자 들깨 드레싱 두릅 새우 샐러드〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var DUREUP_SAEWOO_SALAD = {
  "v": 1,
  "title": "겨자 들깨 드레싱 두릅 새우 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 두릅 15개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "15개",
          "color": "pink"
        },
        "note": "제철",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "새우 15개 (중)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "큰것: 10마리",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "사과",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이컨 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이비 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 겨자들깨드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리 간장 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "연겨자 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "들깨가루 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "거피한것",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "해산물·과일에 잘 어울림 (오징어 찜·튀김)",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "냉장 보관시 들깨는 먹을 때 넣",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "두릅 : 손질해서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 소금을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 데친 후",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "살짝 데친 후",
          "color": "pink"
        },
        "note": "1분 정도",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 바로 얼음물에 헹군다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "새우 : 해동 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 청주 넣고 데친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "(색이 변하면 불 끄고",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뚜껑 덮어 10분)",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "사과 : 4등분 — 얇게 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "베이컨 : 잘게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "베이컨",
          "color": "green"
        },
        "note": "",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "팬에 바삭하게 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 두릅·새우·사과를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "돌려 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 베이컨칩을 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 가운데 베이비채소를 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "드레싱을 곁들여 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dureup-saewoo-salad.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/dureup-saewoo-salad-00.jpg",
      "credit": "만개의레시피 #7075020 · 부엌 「두부 두릅 샐러드 만들기, 제철 두릅요리 간단 레시피」",
      "source": "https://www.10000recipe.com/recipe/7075020"
    },
    {
      "src": "samples/dureup-saewoo-salad-01.jpg",
      "credit": "만개의레시피 #6888155 · 오마이쿡 「두릅무침」",
      "source": "https://www.10000recipe.com/recipe/6888155"
    },
    {
      "src": "samples/dureup-saewoo-salad-02.jpg",
      "credit": "만개의레시피 #6838881 · 동주 「두릅된장무침」",
      "source": "https://www.10000recipe.com/recipe/6838881"
    },
    {
      "src": "samples/dureup-saewoo-salad-03.jpg",
      "credit": "만개의레시피 #7013784 · EMYY 「담백한 새우샐러드」",
      "source": "https://www.10000recipe.com/recipe/7013784"
    }
  ],
  "originalScan": "originals/dureup-saewoo-salad.jpg"
};

  /* ---------- 시드: 〈견과류 쌈장〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GYEONGWA_SSAMJANG = {
  "v": 1,
  "title": "견과류 쌈장",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 된장 6T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "구수한 집된장",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "고추장 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "찹쌀",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "→ 해찬들",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 견과류 180g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 호두·잣·땅콩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아몬드·호박씨 등",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "40g씩",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 곁들임 — 쌈채소·숙쌈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "다진마늘 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매실액 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마요네즈 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청양고추다짐 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "2~3개 (씨제거후)",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "견과류 : 살짝 굽되 수분을 날리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "렌지에 1분 30초간 돌려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "렌지에 1분 30초간 돌려",
          "color": "pink"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "곱게 다진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 된장·고추장·양념과 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "• 쌈케일 : 1T → 밥 → 접어 돌돌 만다 → 쌈케일 (물 끓으면 펼쳐 놓고 3분!)",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gyeongwa-ssamjang.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gyeongwa-ssamjang-00.jpg",
      "credit": "만개의레시피 #6858732 · 탁주부 「견과류 넣고 쌈장만들기~」",
      "source": "https://www.10000recipe.com/recipe/6858732"
    },
    {
      "src": "samples/gyeongwa-ssamjang-01.jpg",
      "credit": "만개의레시피 #6829928 · 요리쿡조리쿡 「견과류 쌈장 만들기」",
      "source": "https://www.10000recipe.com/recipe/6829928"
    },
    {
      "src": "samples/gyeongwa-ssamjang-02.jpg",
      "credit": "만개의레시피 #6857843 · 불량엄마소자매마미 「고기랑 잘 어울리는 견과류 쌈장 만들기」",
      "source": "https://www.10000recipe.com/recipe/6857843"
    },
    {
      "src": "samples/gyeongwa-ssamjang-03.jpg",
      "credit": "만개의레시피 #6891371 · 요리쿡조리쿡 「견과류 넣고 청양고추 넣어 쌈장 만드는법」",
      "source": "https://www.10000recipe.com/recipe/6891371"
    }
  ],
  "originalScan": "originals/gyeongwa-ssamjang.jpg"
};

  /* ---------- 시드: 〈고구마 들깨 영양밥〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GOGUMA_YEONGYANG_BAP = {
  "v": 1,
  "title": "고구마 들깨 영양밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 쌀 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "찹쌀 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "현미 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "+ 물 3C, ¼C",
        "noteColor": "ink",
        "group": false
      },
      {
        "text": "2. 고구마 3개 (400g)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "콩 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "통들깨 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쌀·찹쌀·현미 : 씻어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 1시간 불렸다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "체에 받쳐 물기 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "고구마 : 깍뚝썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "통들깨 : 쪄서 체에 받친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "밥솥에 쌀·고구마·콩·들깨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물·소금을 넣고 밥을 짓는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "물·소금",
          "color": "red"
        },
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/goguma-yeongyang-bap.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/goguma-yeongyang-bap-00.jpg",
      "credit": "만개의레시피 #5269171 · 풀향기 「고구마밥」",
      "source": "https://www.10000recipe.com/recipe/5269171"
    },
    {
      "src": "samples/goguma-yeongyang-bap-01.jpg",
      "credit": "만개의레시피 #6838220 · 가시장미 「아침에 먹어도 맛있는 고구마밥!」",
      "source": "https://www.10000recipe.com/recipe/6838220"
    },
    {
      "src": "samples/goguma-yeongyang-bap-02.jpg",
      "credit": "만개의레시피 #7013178 · 요리는가슴이시킨다 「쿠쿠 전기밥솥 고구마밥과 양념장 만들기 (유아식 고구마밥)」",
      "source": "https://www.10000recipe.com/recipe/7013178"
    },
    {
      "src": "samples/goguma-yeongyang-bap-03.jpg",
      "credit": "만개의레시피 #7016539 · 요리하는쮸네 「고구마밥 고구마 냄비밥 만들기」",
      "source": "https://www.10000recipe.com/recipe/7016539"
    }
  ],
  "originalScan": "originals/goguma-yeongyang-bap.jpg"
};

  /* ---------- 시드: 〈고추 된장무침〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */
  var GOCHU_DOENJANG_MUCHIM = {
  "v": 1,
  "title": "고추 된장무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 아삭이 고추 6~7개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "6~7개",
          "color": "pink"
        },
        "note": "(예) 풋고추 8개",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "된장 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마늘고추장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "아삭이 : 1.5cm~2cm",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "두께로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "미리 무치지 말고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "양념만 따로 해서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 고추에 무쳐 먹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gochu-doenjang-muchim.jpg",
      "credit": "카일 님이 2026-12-09에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gochu-doenjang-muchim-00.jpg",
      "credit": "만개의레시피 #6922487 · 집밥한그릇 「고추된장무침ㅣ마요네즈로 담백함을 살린!ㅣ밑반찬 [by.집밥한그릇]」",
      "source": "https://www.10000recipe.com/recipe/6922487"
    },
    {
      "src": "samples/gochu-doenjang-muchim-01.jpg",
      "credit": "만개의레시피 #6852788 · 꽃청춘이주부 「5분이면 뚝딱~! 아삭이 고추된장무침,밑반찬레시피」",
      "source": "https://www.10000recipe.com/recipe/6852788"
    },
    {
      "src": "samples/gochu-doenjang-muchim-02.jpg",
      "credit": "만개의레시피 #6847707 · DAS 「집밥백선생 오이고추된장무침」",
      "source": "https://www.10000recipe.com/recipe/6847707"
    },
    {
      "src": "samples/gochu-doenjang-muchim-03.jpg",
      "credit": "만개의레시피 #2026588 · 으나 「고추된장무침」",
      "source": "https://www.10000recipe.com/recipe/2026588"
    }
  ],
  "originalScan": "originals/gochu-doenjang-muchim.jpg"
};

  /* ---------- 시드: 〈고다치즈와 사과를 얹은 바게트〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GOUDA_APPLE_BAGUETTE = {
  "v": 1,
  "title": "고다치즈와 사과를 얹은 바게트",
  "head": {
    "text": "네덜란드 치즈 · 과일 · 와인과 잘 어울림",
    "color": "green"
  },
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 바게트",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "바게트",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "고다치즈",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "고다치즈",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 에멘탈 (반경성)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "사과",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "사과",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "계피가루",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "계피가루",
          "color": "pink"
        },
        "pu2": null,
        "note": "사과와 잘 어울림",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "페퍼듀",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "페퍼듀",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 토마토 · 건토마토",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "트러플 오일",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "트러플 오일",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 올리브유",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 베이비 채소 (루꼴라)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "발사믹 크림",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "발사믹 크림",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "그뤼에르",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "그뤼에르",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 파마산",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "바게트 : 1cm 어슷썰기\n고다치즈 : 슬라이스\n사과 : 얇게 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "오븐팬 — 바게트 — 고다치즈 — 사과 · 계피가루\n— 페퍼듀 다짐 1개분 — 트러플 오일 순으로 올려\n→ 200도 오븐에 8분 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "물기 적당히 빼고 다짐",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "꺼내어 베이비 채소 (루꼴라) — 발사믹 크림\n— 그뤼에르 치즈를 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 가운데 딸기 셋팅",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 1人 두쪽씩",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gouda-apple-baguette.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gouda-apple-baguette-00.jpg",
      "credit": "만개의레시피 #6852650 · 에브리맘 「제철 토마토에 바질의 향을 더한 '토마토 브루스게타'」",
      "source": "https://www.10000recipe.com/recipe/6852650"
    },
    {
      "src": "samples/gouda-apple-baguette-01.jpg",
      "credit": "만개의레시피 #6879280 · 요리가좋아in독일 「간단한 간식요리, 브런치로 좋아요. '부르스게타' 레시피!」",
      "source": "https://www.10000recipe.com/recipe/6879280"
    },
    {
      "src": "samples/gouda-apple-baguette-02.jpg",
      "credit": "만개의레시피 #5918294 · 오붓한여인 「토마토브루스게타만들기」",
      "source": "https://www.10000recipe.com/recipe/5918294"
    },
    {
      "src": "samples/gouda-apple-baguette-03.jpg",
      "credit": "만개의레시피 #6978844 · 서내 「고다치즈로 호밀빵 토스트 만들기」",
      "source": "https://www.10000recipe.com/recipe/6978844"
    }
  ],
  "originalScan": "originals/gouda-apple-baguette.jpg"
};

  /* ---------- 시드: 〈고기 부추 만두〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GOGI_BUCHU_MANDU = {
  "v": 1,
  "title": "고기 부추 만두",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 왕만두피 40개 내외",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "왕만두피",
          "color": "pink"
        },
        "pu2": null,
        "note": "칠갑농산 찹쌀 만두피 or 오뚜기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 초간장",
        "color": "red",
        "underline": "none",
        "pu": {
          "text": "* 초간장",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고춧가루 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 고추기름 ½T",
        "noteColor": "green",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 만두속",
      "labelColor": "red",
      "lines": [
        {
          "text": "다진 돼지고기 400~450g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "부추 120g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "양배추 100g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 무말랭이 말려서",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "표고 3장",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진대파 1대",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "향신즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "굴소스 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ⅓t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "달걀 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "녹말 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "만두속에 들어갈 재료들을 모두 다져\n→ 양념을 넣고 섞어 치댄다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "반죽기에 치대도 ok!",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "만두피에 물을 바르고 (반만 바른다)\n→ 속 1T을 넣고 빚는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 만두피 사이에 왼쪽 2번째 손가락 끼워 넣은 후\n엄지손가락으로 밀어 주면서 빚는다 (주름잡기)",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 속 넣고 반접어 7번 주름잡기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "김 오른 찜기에 10분간 쪄다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "초간장이나 장아찌를 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 튀김만두 : 팬에 오일 두르고 만두 넣고 물 약간 → 뚜껑 덮는다 — 바삭한 맛 뚜껑 열고 굽기",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 김치 냉장고 1주일 보관 가능 (만두속)!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gogi-buchu-mandu.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gogi-buchu-mandu-00.jpg",
      "credit": "만개의레시피 #4648460 · cookking 「부추와 참치가 듬뿍 들어가 담백한 '부추만두'」",
      "source": "https://www.10000recipe.com/recipe/4648460"
    },
    {
      "src": "samples/gogi-buchu-mandu-01.jpg",
      "credit": "만개의레시피 #6875770 · 맛따라삼만리 「백종원 부추만두응용」",
      "source": "https://www.10000recipe.com/recipe/6875770"
    },
    {
      "src": "samples/gogi-buchu-mandu-02.jpg",
      "credit": "만개의레시피 #7082444 · 노란장미 「부추만두 만드는법~ 부추 물만두 군만두」",
      "source": "https://www.10000recipe.com/recipe/7082444"
    },
    {
      "src": "samples/gogi-buchu-mandu-03.jpg",
      "credit": "만개의레시피 #7066924 · 노란장미 「부추만두 만드는법~직접 반죽해 만든 만두피,부추물만두, 부추찐만두」",
      "source": "https://www.10000recipe.com/recipe/7066924"
    }
  ],
  "originalScan": "originals/gogi-buchu-mandu.jpg"
};

  /* ---------- 시드: 〈고기 비빔국수〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GOGI_BIBIM_GUKSU = {
  "v": 1,
  "title": "고기 비빔국수",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 차돌박이 200g — 냉동구입",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "차돌박이",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 불고기감 · 채끝",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "굴소스 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물엿 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고추기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 소면 200g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "소면",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양념장 4~5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 오이채 · 김치 (배추김치 · 열무김치 등)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 130g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 130g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "와사비 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 연겨자",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "고운 고춧가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "사과쥬스 ⅓C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "사이다 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "초장 · 초무침용 (6개월 보관 가능)",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "차돌박이 : 핏물 제거 후(키친타올)\n→ 한장씩 양념 발라준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생차돌박이 — 질기다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 구워낸다 (구울 때도 한장씩 구우면 더 좋음)",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "한장씩 구우면 더 좋음",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "김치 : 국물을 짠 다음\n참기름 · 통깨에 버무려준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 2인분",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gogi-bibim-guksu.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gogi-bibim-guksu-00.jpg",
      "credit": "만개의레시피 #6851103 · 쿡따라 「굴소스로 만든 여름 면요리/굴소스 고기 비빔국수」",
      "source": "https://www.10000recipe.com/recipe/6851103"
    },
    {
      "src": "samples/gogi-bibim-guksu-01.jpg",
      "credit": "만개의레시피 #7045702 · 내맛대로요리레시피 「고기 비빔국수」",
      "source": "https://www.10000recipe.com/recipe/7045702"
    },
    {
      "src": "samples/gogi-bibim-guksu-02.jpg",
      "credit": "만개의레시피 #6907160 · hancy002 「비빔국수 만드는 법, 초간단 맛있는 백종원 비빔국수」",
      "source": "https://www.10000recipe.com/recipe/6907160"
    },
    {
      "src": "samples/gogi-bibim-guksu-03.jpg",
      "credit": "만개의레시피 #6871437 · 시크제이맘 「비빔국수 - 소박한 재료로 만든 비빔국수」",
      "source": "https://www.10000recipe.com/recipe/6871437"
    }
  ],
  "originalScan": "originals/gogi-bibim-guksu.jpg"
};

  /* ---------- 시드: 〈관자 샐러드〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var SCALLOP_SALAD = {
  "v": 1,
  "title": "관자 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 관자 4~5개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "관자",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 새우",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 소금 · 후추 · 청주",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 버터",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 샐러드 야채 (베이비 채소 · 크레송)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱 1",
      "labelColor": "red",
      "lines": [
        {
          "text": "파프리카 다짐 2T (빨강 · 주황)",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "양파 다짐 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "레몬즙 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "씨겨자 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "올리브유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "* 드레싱 2",
          "color": "red",
          "underline": "none",
          "pu": {
            "text": "* 드레싱 2",
            "color": "pink"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ⅓t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "냉장 보관시 2주",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "관자 : 얇게 슬라이스 해 (냉동에 살짝 얼렸다 슬라이스)\n→ a)에 재웠다가 팬에 버터를 두르고 살짝 굽는다 (앞·뒤로)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "접시 가장자리에 보기 좋게 담고\n위에 드레싱 1을 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "샐러드 야채에 드레싱 2를 살살 버무려\n가운데 담아낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 드레싱 1개만 만들시 — 드레싱 1 + 꿀 1T",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 접시 가장자리에 관자랑 토마토 케찹이 담고 위에 드레싱 1 뿌리고 — 가운데 샐러드 야채 담기 (레몬오일 + 발사믹 크림)",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/scallop-salad.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/scallop-salad-00.jpg",
      "credit": "만개의레시피 #6890622 · 아담여인 「관자샐러드」",
      "source": "https://www.10000recipe.com/recipe/6890622"
    },
    {
      "src": "samples/scallop-salad-01.jpg",
      "credit": "만개의레시피 #6833980 · 니콜씨 「관자샐러드 만들기~ 간단하고 쉬워요^^」",
      "source": "https://www.10000recipe.com/recipe/6833980"
    },
    {
      "src": "samples/scallop-salad-02.jpg",
      "credit": "만개의레시피 #6922800 · 동주 「관자 요리 관자 샐러드 만드는 법 상큼하고 시원하게 만들어 먹어요.」",
      "source": "https://www.10000recipe.com/recipe/6922800"
    },
    {
      "src": "samples/scallop-salad-03.jpg",
      "credit": "만개의레시피 #6939512 · 스마일로즈의건강밥상 「키조개 관자요리 관자샐러드와 관자버터구이」",
      "source": "https://www.10000recipe.com/recipe/6939512"
    }
  ],
  "originalScan": "originals/scallop-salad.jpg"
};

  /* ---------- 시드: 〈과일 처트니 부르스게타〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var FRUIT_CHUTNEY_BRUSCHETTA = {
  "v": 1,
  "title": "과일 처트니 부르스게타",
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "* 과일 처트니",
        "color": "red",
        "underline": "pink",
        "pu": {
          "text": "* 과일 처트니",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "올리브 오일 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "사과 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "토마토 (소) 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "제철과일 이용",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청포도 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "적포도 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "크랜베리 30g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 발사믹 식초 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "꿀 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "1. 치아바타",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "치아바타",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 바게트",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "브리치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아보카도",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "칼집 넣고 비틀어 씨 제거",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이비 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "슬라이스 아몬드",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "렌지에 1분간 돌려",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "양파 · 과일 : 작은 큐브로 썬다\n토마토 : 껍질 벗겨 씨 제거 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 오일을 두르고 → 양파를 먼저 볶다가\n과일을 넣고 볶는다 (1~2분 정도 살짝 볶기)\n→ 발사믹 식초 넣고 약불에 조리다가\n→ 꿀을 넣고 수분 없이 조린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "치아바타를 먹기 좋게 썰어 마른 팬에 앞·뒤로 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "예) 오븐 200도에 3~4분",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "구운 치아바타 — 처트니 — 아보카도 — 베이비채소\n— 아몬드 순으로 올리고 레몬오일 or 발사믹크림을 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 궁합 — 브리치즈 + 과일 (아오리사과)",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 까망베르 + 견과류",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 블루치즈 + 육류",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/fruit-chutney-bruschetta.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/fruit-chutney-bruschetta-00.jpg",
      "credit": "만개의레시피 #6867769 · 아름다울가 「상큼터지는 핑거푸드 브루스케타(Bruschetta)」",
      "source": "https://www.10000recipe.com/recipe/6867769"
    },
    {
      "src": "samples/fruit-chutney-bruschetta-01.jpg",
      "credit": "만개의레시피 #6849039 · CJ 제일제당 「왕교자 브루스케타」",
      "source": "https://www.10000recipe.com/recipe/6849039"
    },
    {
      "src": "samples/fruit-chutney-bruschetta-02.jpg",
      "credit": "만개의레시피 #6890618 · 로즈의 맛수다 「브루스케타 파프리카 듬뿍 넣은 브루스케타」",
      "source": "https://www.10000recipe.com/recipe/6890618"
    },
    {
      "src": "samples/fruit-chutney-bruschetta-03.jpg",
      "credit": "만개의레시피 #6918475 · 강철새잎 「#무화과요리 #무화과타파스만들기#무화과브루스케타」",
      "source": "https://www.10000recipe.com/recipe/6918475"
    }
  ],
  "originalScan": "originals/fruit-chutney-bruschetta.jpg"
};

  /* ---------- 시드: 〈과일 치킨 샐러드〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var FRUIT_CHICKEN_SALAD = {
  "v": 1,
  "title": "과일 치킨 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭가슴살 2쪽",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "닭가슴살",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금 · 후추 · 로즈마리",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 로메인 · 치커리 · 베이비채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "사과 · 무화과",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "슬라이스 아몬드",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "플레인 요거트 100g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "소와나무",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자청 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 매실청 · 레몬청",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 올리브유",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭가슴살 : a)에 재웠다가 (넉넉히 10~20분)\n→ 팬에 오일을 두르고 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "무쇠팬, 중불에서 뚜껑 덮어 굽기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "접시에 준비한 재료를 담고\n위에 드레싱을 살짝만 뿌리고 따로 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 귤, 베리류도 좋다!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/fruit-chicken-salad.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/fruit-chicken-salad-00.jpg",
      "credit": "만개의레시피 #6844730 · 아내의식탁 「닭가슴살 샐러드」",
      "source": "https://www.10000recipe.com/recipe/6844730"
    },
    {
      "src": "samples/fruit-chicken-salad-01.jpg",
      "credit": "만개의레시피 #6887379 · 아름다울가 「상큼한 오렌지 드레싱으로 훈제 닭가슴살 샐러드 만들기」",
      "source": "https://www.10000recipe.com/recipe/6887379"
    },
    {
      "src": "samples/fruit-chicken-salad-02.jpg",
      "credit": "만개의레시피 #6900480 · 왕눈이2 「상큼하고 달콤한 닭가슴살 과일샐러드!」",
      "source": "https://www.10000recipe.com/recipe/6900480"
    },
    {
      "src": "samples/fruit-chicken-salad-03.jpg",
      "credit": "만개의레시피 #6867243 · 에듀셰프요리직업전문학교 「닭고기샐러드 발사믹드레싱」",
      "source": "https://www.10000recipe.com/recipe/6867243"
    }
  ],
  "originalScan": "originals/fruit-chicken-salad.jpg"
};

  /* ---------- 시드: 〈관자 오렌지 샐러드〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var SCALLOP_ORANGE_SALAD = {
  "v": 1,
  "title": "관자 오렌지 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 관자 4~5개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "관자",
          "color": "pink"
        },
        "pu2": null,
        "note": "생관자 — 마켓컬리",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "오렌지 1개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "오렌지",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 샐러드 채소 (베이비 채소 · 루꼴라 ..)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "방울 토마토",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "래디쉬",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "유자청 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "암웨이 유자원",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다마리간장 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "씨겨자 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "관자 : 얇게 슬라이스해서 흐르는 물에 씻어서\n청주 · 후추에 재웠다가 (수분 제거)\n→ 팬에 버터 두르고 살짝 굽는다 (중·약불에)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "샐러드 재료와 구운 관자를 접시에 담고\n드레싱을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/scallop-orange-salad.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/scallop-orange-salad-00.jpg",
      "credit": "만개의레시피 #6846437 · 마체프로 「관자와 상큼한 오렌지의 만남! 관자 오렌지 샐러드 만들기」",
      "source": "https://www.10000recipe.com/recipe/6846437"
    },
    {
      "src": "samples/scallop-orange-salad-01.jpg",
      "credit": "만개의레시피 #7051945 · 뿡씨스터즈 「상큼한 오렌지 샐러드」",
      "source": "https://www.10000recipe.com/recipe/7051945"
    },
    {
      "src": "samples/scallop-orange-salad-02.jpg",
      "credit": "만개의레시피 #6733299 · 도나초코 「오렌지샐러드 만들기」",
      "source": "https://www.10000recipe.com/recipe/6733299"
    },
    {
      "src": "samples/scallop-orange-salad-03.jpg",
      "credit": "만개의레시피 #6848707 · CJ 제일제당 「자몽과 오렌지를 넣은 감베리 샐러드」",
      "source": "https://www.10000recipe.com/recipe/6848707"
    }
  ],
  "originalScan": "originals/scallop-orange-salad.jpg"
};

  /* ---------- 시드: 〈광릉식 돼지 불고기와 양파 무침〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GWANGNEUNG_DWAEJI_BULGOGI = {
  "v": 1,
  "title": "광릉식 돼지 불고기와 양파 무침",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지고기 600g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "돼지고기",
          "color": "pink"
        },
        "pu2": null,
        "note": "목살 · 앞다리살",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소고기 불고기감",
        "color": "green",
        "underline": "none",
        "pu": {
          "text": "a) 소고기 불고기감",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 파인애플링 2개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "향신즙 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "연육 작용",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 다마리간장 4T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "+ 노두유 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "색내기용",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 양파무침",
        "color": "red",
        "underline": "none",
        "pu": {
          "text": "* 양파무침",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 (중) 2개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "양파",
          "color": "pink"
        },
        "pu2": null,
        "note": "a) 대파",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "c) 고춧가루 ½T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "c)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다마리간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 깻잎 조금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "돼지고기 : 얇은 것으로 준비하여 → a)에 충분히 재워 두고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "전날 미리 재워도 ok! — 최소한 1시간 전에 재운다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ b)의 양념에 30분 재웠다가 바싹하게 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "수분 없이 굽기 / 예) 석쇠에 펼쳐 놓고 앞·뒤로 굽기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양파 : 얇게 채썰어 냉수에 담갔다가 (얼음물에 10분)\n→ 건져 먹기 전에 c)에 무친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "구운 고기와 양파무침 · 깻잎을 함께 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gwangneung-dwaeji-bulgogi.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gwangneung-dwaeji-bulgogi-00.jpg",
      "credit": "만개의레시피 #6872933 · 촌아짐 「액젓돼지불고기~[백선생 액젓불고기 따라하기]」",
      "source": "https://www.10000recipe.com/recipe/6872933"
    },
    {
      "src": "samples/gwangneung-dwaeji-bulgogi-01.jpg",
      "credit": "만개의레시피 #6869163 · 815요리사랑 「돼지 불고기 바싹하게 굽기 인기메뉴」",
      "source": "https://www.10000recipe.com/recipe/6869163"
    },
    {
      "src": "samples/gwangneung-dwaeji-bulgogi-02.jpg",
      "credit": "만개의레시피 #6855072 · 꽃청춘이주부 「백선생 돼지불고기 만드는법,불고기양념만드는법」",
      "source": "https://www.10000recipe.com/recipe/6855072"
    },
    {
      "src": "samples/gwangneung-dwaeji-bulgogi-03.jpg",
      "credit": "만개의레시피 #6832992 · 킨짱 「[돼지목살불고기] 손님상, 술안주로도 최고~ 돼지목살불고기!!」",
      "source": "https://www.10000recipe.com/recipe/6832992"
    }
  ],
  "originalScan": "originals/gwangneung-dwaeji-bulgogi.jpg"
};

  /* ---------- 시드: 〈광어회 샐러드〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GWANG_EO_SALAD = {
  "v": 1,
  "title": "광어회 샐러드",
  "head": {
    "text": "명절 · 생신상",
    "color": "green"
  },
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 광어회 — 1인당 4쪽 정도",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "광어회",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 도미회 · 연어",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "무 — 유기농무",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "무",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 양배추 · 양상추",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 슬라이서로 가늘게 채썰기",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 고명용",
        "color": "red",
        "underline": "none",
        "pu": {
          "text": "* 고명용",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "무순",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "무순",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 베이비 채소",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "날치알 (레드)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "꿀 2½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "와사비 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "레드와인식초 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "레몬즙 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "살균효과",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "다진양파 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "포도씨유 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "나중에 섞기!",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "전날 미리 만들어도 ok!",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "무 : 가늘게 채썰어 (돌돌이 채칼 or 슬라이서 이용)\n얼음물에 살짝 담갔다가 건져 물기를 제거한다\n— 돌돌 말아 준비",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "양파 : 다져서 냉수에 5~10분 담갔다가\n건져 물기를 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "양파",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "드레싱 재료는 모두 섞어 냉장고에 차게 보관한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 무채를 돌돌 말아 보기 좋게 담고 → 광어회를 올리고\n위에 무순과 날치알 약간씩을 올린다 → 드레싱을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gwang-eo-salad.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gwang-eo-salad-00.jpg",
      "credit": "만개의레시피 #6840533 · 쉬운집밥요리 「양상추연어샐러드」",
      "source": "https://www.10000recipe.com/recipe/6840533"
    },
    {
      "src": "samples/gwang-eo-salad-01.jpg",
      "credit": "만개의레시피 #6834136 · 양싸 「[연어 샐러드] 연어만 있으면 ok!! 다이어트로도 굿! 술안주로도 굿! 간단하게 만들어요 -양싸」",
      "source": "https://www.10000recipe.com/recipe/6834136"
    },
    {
      "src": "samples/gwang-eo-salad-02.jpg",
      "credit": "만개의레시피 #6899785 · 쉽게뚝딱 「생연어 샐러드,레몬소스 만들기 * 저염식다이어트식단」",
      "source": "https://www.10000recipe.com/recipe/6899785"
    },
    {
      "src": "samples/gwang-eo-salad-03.jpg",
      "credit": "만개의레시피 #6843572 · 카리스마정민 「이쁜 연어샐러드 만들기」",
      "source": "https://www.10000recipe.com/recipe/6843572"
    }
  ],
  "originalScan": "originals/gwang-eo-salad.jpg"
};

  /* ---------- 시드: 〈구운 채소를 올린 카프레제 샐러드〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GRILLED_VEG_CAPRESE = {
  "v": 1,
  "title": "구운 채소를 올린 카프레제 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 가지 1개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "가지",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "애호박 ½개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "애호박",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 주키니",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 소금",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 후레쉬 모짜렐라 ½~1개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "후레쉬 모짜렐라",
          "color": "pink"
        },
        "pu2": null,
        "note": "코스트코 — 1cm",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 토마토 2개",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "토마토",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 소금",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "4. 베이비 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후레쉬 바질 약간씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "다진양파 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "발사믹식초 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "아가베시럽 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "예) 꿀",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "올리브오일 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "건바질 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "나중에 섞기",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "가지·호박 : 1cm 두께로 썰어 → 오일을 살짝 발라\n(오일 스프레이 있으면 뿌려서 사용) 그릴에 굽고\na)를 살짝 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "토마토 : 1cm 두께로 썰고 b)를 살짝 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 베이비채소를 깔고 토마토 — 모짜렐라 — 애호박 — 가지\n— 생바질 순으로 올리고 → 위에 발사믹크림을 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "드레싱을 섞어 차갑게 보관해 두었다가 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/grilled-veg-caprese.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/grilled-veg-caprese-00.jpg",
      "credit": "만개의레시피 #6867047 · 따뚜 「토마토 모짜렐라 카프레제 샐러드」",
      "source": "https://www.10000recipe.com/recipe/6867047"
    },
    {
      "src": "samples/grilled-veg-caprese-01.jpg",
      "credit": "만개의레시피 #420422 · 김미경 「샐러드계의 베스트셀러 토마토카프레제 샐러드」",
      "source": "https://www.10000recipe.com/recipe/420422"
    },
    {
      "src": "samples/grilled-veg-caprese-02.jpg",
      "credit": "만개의레시피 #6431858 · 각설탕식구들 「카프레제 샐러드 만드는 법」",
      "source": "https://www.10000recipe.com/recipe/6431858"
    },
    {
      "src": "samples/grilled-veg-caprese-03.jpg",
      "credit": "만개의레시피 #7031363 · 달콤스윗맘 「참 쉬운 “카프레제 샐러드” 레시피」",
      "source": "https://www.10000recipe.com/recipe/7031363"
    }
  ],
  "originalScan": "originals/grilled-veg-caprese.jpg"
};

  /* ---------- 시드: 〈국물 떡볶이〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GUKMUL_TTEOKBOKKI = {
  "v": 1,
  "title": "국물 떡볶이",
  "nation": "한식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소스 1팩 (600ml) 3~4인분",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "소스 1팩",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 떡 · 오뎅 · 삶은 달걀",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 대파 · 양파 · 당근",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "4. 미나리 · 부추 · 깻잎 · 김가루 · 들기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "OPT : 라면 · 우동 · 치즈 · 떡사리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "물 7.5ℓ",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 600g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다시다 100g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추장 487g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고운 고춧가루 300g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "거친가루는 곱게 갈아 사용",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "진간장 170g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "샘표",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 800g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "청정원 흰색",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "순후추 12g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 12g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "타이 고춧가루 16g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "글로리푸드 구매",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "파우치 16개 분량",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "모든 재료를 섞은 다음 물을 붓고\n거품기로 잘 섞어준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "가스불에 올려 놓고 가끔씩 저어 주면서\n거품을 걷어내고 끓여준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "끓기 시작하면 불을 약하게 한 다음\n10분 정도 끓여준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "가장자리가 약간씩 끓어오를 정도로\n불을 줄여 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "* 실제 조리 (2-2)",
        "color": "red",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "1",
        "lead": "",
        "text": "소스 한팩에 떡 · 오뎅 · 달걀 넣고\n→ 떡에 소스가 베이도록 끓인 후\n대파 · 양파 · 당근 넣고 끓여준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "다 드신 후 남은 국물에\n→ 미나리 · 부추 · 깻잎 · 김가루 · 들기름 넣고 밥을 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "떡볶이 국물에 라면 · 우동 · 치즈 · 떡사리 넣어도 좋다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 스파우트 파우치 (15파이) 600ml 주문",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "· 밀떡 주문 — 한양식품",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gukmul-tteokbokki.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "photos/gukmul-tteokbokki-2.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진 (국물 떡볶이 2)",
      "source": ""
    },
    {
      "src": "samples/gukmul-tteokbokki-00.jpg",
      "credit": "만개의레시피 #6837050 · 아내의식탁 「국물 떡볶이」",
      "source": "https://www.10000recipe.com/recipe/6837050"
    },
    {
      "src": "samples/gukmul-tteokbokki-01.jpg",
      "credit": "만개의레시피 #6869431 · 뚱이네♡ 「국물떡볶이 제대로 만들기!」",
      "source": "https://www.10000recipe.com/recipe/6869431"
    },
    {
      "src": "samples/gukmul-tteokbokki-02.jpg",
      "credit": "만개의레시피 #6896699 · 시크제이맘 「학교앞 국물 떡볶이 레시피」",
      "source": "https://www.10000recipe.com/recipe/6896699"
    },
    {
      "src": "samples/gukmul-tteokbokki-03.jpg",
      "credit": "만개의레시피 #6853030 · 엄마의집밥이야기 「맛집보다 더 맛있는 백종원 국물떡볶이~~」",
      "source": "https://www.10000recipe.com/recipe/6853030"
    },
    {
      "src": "originals/gukmul-tteokbokki-2.jpg",
      "credit": "헵번 손글씨 원본 2쪽 (2-2 조리)",
      "source": ""
    }
  ],
  "originalScan": "originals/gukmul-tteokbokki.jpg"
};

  /* ---------- 시드: 〈국물 치즈 떡볶이〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GUKMUL_CHEESE_TTEOKBOKKI = {
  "v": 1,
  "title": "국물 치즈 떡볶이",
  "nation": "한식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 떡볶이 떡 (밀떡) 300~350g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "떡볶이 떡",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 쌀떡 — 한번 데쳐 사용",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "어묵 2~3장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "삼진 · 미도",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "모짜렐라 치즈 250cc",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "서울우유",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 멸치육수 300cc + 사골육수 200cc",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "CJ",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고운 고춧가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "1~2일 숙성시키기",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "냄비에 육수와 양념장 넣고 끓기 시작하면\n— 떡을 넣고 중불에 10분\n— 어묵 넣고 5분 끓이다가 송송 썬 대파를 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "마지막에 넣고 불 끄기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "그릇에 옮기고 위에 치즈를 올리고\n렌지에 1~2분 돌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gukmul-cheese-tteokbokki.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gukmul-cheese-tteokbokki-00.jpg",
      "credit": "만개의레시피 #6878822 · 시크제이맘 「치즈떡볶이」",
      "source": "https://www.10000recipe.com/recipe/6878822"
    },
    {
      "src": "samples/gukmul-cheese-tteokbokki-01.jpg",
      "credit": "만개의레시피 #6895344 · #*하늘슈바견☆ 「맛있는 치즈 떡볶이! 입맛저격주의!!」",
      "source": "https://www.10000recipe.com/recipe/6895344"
    },
    {
      "src": "samples/gukmul-cheese-tteokbokki-02.jpg",
      "credit": "만개의레시피 #6841130 · 각설탕식구들 「치즈떡볶이」",
      "source": "https://www.10000recipe.com/recipe/6841130"
    },
    {
      "src": "samples/gukmul-cheese-tteokbokki-03.jpg",
      "credit": "만개의레시피 #7010741 · 서리Yaam 「국물치즈떡볶이」",
      "source": "https://www.10000recipe.com/recipe/7010741"
    }
  ],
  "originalScan": "originals/gukmul-cheese-tteokbokki.jpg"
};

  /* ---------- 시드: 〈굴 배추밥〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GUL_BAECHU_BAP = {
  "v": 1,
  "title": "굴 배추밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 쌀 2C + 찹쌀 3T",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "쌀 2C + 찹쌀 3T",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 쌀 2C",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "물 1⅔C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "배추에서 수분이 나오기 때문에 물양이 적다",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 굴 300g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "굴",
          "color": "pink"
        },
        "pu2": null,
        "note": "소굴 · 중굴 — 양 조절 가능",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "속배추 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자청 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "암웨이 유자원",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "고춧가루 ⅔T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "먹기 바로 전에 섞기",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쌀 : 씻어 30분 불린다 (물기 제거)\n굴 : 옅은 소금물에 흔들어 씻어 둔다 (껍질 제거)\n배추 : 2cm 폭으로 썰어 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 참기름 1T를 두르고 → 쌀을 볶고\n→ 물과 배추를 넣고 밥을 짓는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "끓으면 불을 줄이고(약불) 뜸을 들이다가 (최대한 오래)\n→ 굴을 넣고 5분간 더 뜸 들이고 불을 끈다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "· 압력밥솥 이용시 ; 굴은 살짝 찌거나 데쳐서 나중에 섞는다",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gul-baechu-bap.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gul-baechu-bap-00.jpg",
      "credit": "만개의레시피 #6901654 · hancy002 「굴밥, 굴밥 만드는 법, 백종원 굴밥 만들기, 전기밥솥 굴밥 만들기」",
      "source": "https://www.10000recipe.com/recipe/6901654"
    },
    {
      "src": "samples/gul-baechu-bap-01.jpg",
      "credit": "만개의레시피 #6880239 · 판교댁쏭아 「압력밥솥 굴밥 만드는 법 달래양념장」",
      "source": "https://www.10000recipe.com/recipe/6880239"
    },
    {
      "src": "samples/gul-baechu-bap-02.jpg",
      "credit": "만개의레시피 #6500249 · kim12 「굴밥 만든는법」",
      "source": "https://www.10000recipe.com/recipe/6500249"
    },
    {
      "src": "samples/gul-baechu-bap-03.jpg",
      "credit": "만개의레시피 #6859584 · 팬이맘 「영양만점 영양 굴밥 만들기」",
      "source": "https://www.10000recipe.com/recipe/6859584"
    }
  ],
  "originalScan": "originals/gul-baechu-bap.jpg"
};

  /* ---------- 시드: 〈굴비 고사리 조림〉 (2026-12-13 카일 님이 보낸 스캔) ---------- */
  var GULBI_GOSARI_JORIM = {
  "v": 1,
  "title": "굴비 고사리 조림",
  "head": {
    "text": "오일 스킬렛 : 230도, 끓기 시작하면 150도로 줄이고 은근하게 끓인다",
    "color": "green"
  },
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 굴비(조기) 600g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "굴비(조기)",
          "color": "pink"
        },
        "pu2": null,
        "note": "병어 · 고등어 · 갈치 · 가자미 · 민어",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "불린 고사리 250g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "불린 고사리",
          "color": "pink"
        },
        "pu2": null,
        "note": "예) 고구마순",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "무 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "멸치육수 3C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "고춧가루 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진생강 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추기름",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "나중에",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "굴비 : 비늘, 지느러미, 아가미를 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생물 : 소금 후추 뿌려서",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "고사리 : 1.5cm 길이로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "고사리",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "무 : 큼직하게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "무",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비 바닥에 무를 깔고\n→ 육수 1C과 양념 ⅓을 넣고 중불에 먼저 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "고사리, 양파채를 위에 깔고 손질한 굴비를 올리고\n→ 양념장 ⅔, 육수 2C, 대파를 넣고 끓기 시작하면\n→ 중불에 30~40분 은근하게 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "마지막에 포도씨 오일이나 고추기름을 넣어준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gulbi-gosari-jorim.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "samples/gulbi-gosari-jorim-00.jpg",
      "credit": "만개의레시피 #6931856 · lee쉐프 「고사리 고등어 조림」",
      "source": "https://www.10000recipe.com/recipe/6931856"
    },
    {
      "src": "samples/gulbi-gosari-jorim-01.jpg",
      "credit": "만개의레시피 #6881637 · 요리쿡조리쿡 「굴비조림 비린내 없이 맛있는 밥반찬~」",
      "source": "https://www.10000recipe.com/recipe/6881637"
    },
    {
      "src": "samples/gulbi-gosari-jorim-02.jpg",
      "credit": "만개의레시피 #6861792 · 카리스마정민 「굴비조림」",
      "source": "https://www.10000recipe.com/recipe/6861792"
    },
    {
      "src": "samples/gulbi-gosari-jorim-03.jpg",
      "credit": "만개의레시피 #6756612 · 찌블리 「굴비조림 간장양념」",
      "source": "https://www.10000recipe.com/recipe/6756612"
    }
  ],
  "originalScan": "originals/gulbi-gosari-jorim.jpg"
};

  var DOC_GYUGATSU = {
  "v": 1,
  "title": "규가츠",
  "nation": "일식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소고기 (채끝등심) 400~500g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "소고기",
          "color": "green"
        },
        "pu2": null,
        "note": "한우 or) 미국산 살치살",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 올리브 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금. 후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 밀가루. 달걀물. 빵가루 (파슬리)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 양배추. 양파",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 야채소스",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "통깨 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마요네즈 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "물엿 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "레몬즙 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "와사비 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "물 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "포도씨유 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "4. 쯔유 · 와사비",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "즉석에서 뿌린다",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 규가츠소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "사과 ¼개. 양파 ⅓개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "데미글라스소스 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "돈까스소스 3T — 불독",
          "color": "ink",
          "underline": "none",
          "pu": {
            "text": "— 불독",
            "color": "pink"
          },
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "케쳡 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금. 후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "마지막간",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "소고기 : 2.5cm 두께로 썰어 핏물제거 하고\n→ a)에 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "키친타올에",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "밀가루 — 달걀물 — 빵가루 순서로 입힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "얇게",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "파마산 치즈가루 섞어도 좋다",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "2분 ~ 2분 30초 튀긴다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "— 미디엄레어",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "먹기 좋게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "규가츠소스 재료를 약불에 끓여",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "약불에 끓여",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "농도가 나면 소금·후추로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "양배추와 양파는 얇게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "최대한 얇게",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉수에 담갔다가 건지고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "5분 · 채반에 받쳐",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 썬 재료는 먹기 직전에 간다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "접시에 규가츠. 야채. 소스. 쯔유. 와사비를 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "제일 맛있다",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "소고기 (채끝) — 냉장고에서 1시간 ~ 1시간 30분 전에 꺼내 놓는다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gyugatsu.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/gyugatsu.jpg"
};
  var DOC_GYUL_JJAM = {
  "v": 1,
  "title": "귤쨈",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 귤 (실량) 1.5kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "껍질까지 양",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "설탕 350g ~ 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "6개월 분량",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 레몬 쏘스 — 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "브랜디 1T (or +)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "귤 : 믹서에 갈아\n냄비에 설탕과 함께 넣고 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓기 시작하면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "중불에서 저어가며",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "45~50분 더 끓이다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 레몬과 브랜디를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한소끔 더 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gyul-jjam.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/gyul-jjam.jpg"
};
  var DOC_KKODEUL_MUSAENGCHAE = {
  "v": 1,
  "title": "꼬들 무생채",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 무 1kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "올리고당 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "멸치액 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "보들보들하게 해주는 역할",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고춧가루 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "or) 참치액",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "식초 ½T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "쪽파 3대",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "무 : 5~6cm 길이로 굵게 채썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "잎은 무사용",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "색이 좋다하면 줄기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 절임액에 4시간 절인 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "체에 받쳐 수분을 빼고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "다시 꼭 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "고춧가루에 무 먼저 버무리고",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "고춧가루에 무 먼저 버무리고",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "나머지 양념 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "전날 미리 해 놓기",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "쪽파. 수육과 곁들임 !",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkodeul-musaengchae.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkodeul-musaengchae.jpg"
};
  var DOC_GREENBEAN_BOKKEUM = {
  "v": 1,
  "title": "그린빈 (껍질콩) 볶음",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 껍질콩 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "그린팡에서 구매",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "돼지고기 150g",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "돼지고기 150g",
          "color": "pink"
        },
        "pu2": null,
        "note": "안심·등심",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "짜사이 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 포도씨유 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다진마늘 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진생강 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 라오간마 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "붉아야 맛이↑",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "b) 간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "설탕 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "껍질콩 : 손질해서\n2~3등분 하여",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓는물에 삶은것",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는 기름에 넣고 살짝 튀긴후",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "끓는 물에 살짝 데쳐서",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "기름은 빼다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "돼지고기 : 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "짜사이 : 염기를 빼둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "물기 제거",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일을 두르고\n→ a)를 볶아 향이 오르면\n돼지고기 — 라오간마. 짜사이\n— 튀긴 껍질콩 순으로 볶아가\n→ b)를 넣고 섞으면서 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "센불에 재빨리 볶기",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "껍질콩 — 아스파라거스 · 알배추 · 죽순 (줄기 굵게 채썰어)",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/greenbean-bokkeum.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/greenbean-bokkeum.jpg"
};
  var DOC_KIMCHI_BOKKEUMBAP = {
  "v": 1,
  "title": "김치 볶음밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 다진 김치 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— + 김치즙 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다마리 간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "굴소스 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 고추기름 1T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "포도씨유",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 베이컨 2~3줄",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "스팸·햄",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "다진 양파 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 밥 400g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "조미김 2장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 오뚜기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "달걀 후라이 or 피자치즈",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "Sunny-side up으로",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "김치 : 속을 털어내고 송송썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "밥 : 밥해서 김 빠진 상태의 밥",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "마지근한 상태의 밥 (1인분 150~200g)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 고추기름을 두르고\n→ 다진 김치와",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a)를 넣고 볶아가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)를",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 베이컨 · 양파를 넣고 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "밥을 넣고 볶고\n조미김을 부셔 넣는다\n→ 위에 피자치즈 얹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/kimchi-bokkeumbap.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kimchi-bokkeumbap.jpg"
};
  var DOC_KIMCHI_GIMBAP_TERIYAKI = {
  "v": 1,
  "title": "김치 김밥 (테리야끼 스팸)",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 김치 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 매실액 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 깻잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 스팸 0.5cm 두께 3쪽 (스팸 마일드)",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "0.5cm 두께 3쪽",
          "color": "pink"
        },
        "pu2": null,
        "note": "스팸 대신 베이컨",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "b) 테리야끼 소스 ½T (다마리간장으로 대체)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 테리야끼소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 50ml",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "미림 50ml",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "건포도 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "건고추 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "대파 ½대",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통후추 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 50g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "→ 중약불에 ½로 졸인다",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "김치 : 속을 털어내고 송송 썰어\n수분을 꼭 짠다\n→ a)에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "오이 : 3~4등분\n돌려 깎아 채썐다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "스팸 : 김밥용으로 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "길이로 4등분",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 데친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 마른팬에 구운후 b)넣고 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "김 — 밥 (150~180g)",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "밥 (150~180g)",
          "color": "pink"
        },
        "pu2": null,
        "note": "밥을 김에 골고루 펴서 재료를 놓쳐 준다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 깻잎 2~3장 — 김치 —",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오이채 — 스팸 넣고 돌돌 만다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "돌돌",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "일인김밥 5~6줄 분량",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kimchi-gimbap-teriyaki.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kimchi-gimbap-teriyaki.jpg"
};
  var DOC_KIMCHI_GIMBAP_JEOYEOM = {
  "v": 1,
  "title": "김치 김밥 (마일드 저염 스팸)",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 김치 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 매실액 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 깻잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "스팸",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "마일드 저염",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 테리야끼 소스 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 김밥용 김 5~6장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "김치 : 속을 털어내고 송송 썰어\n수분을 꼭 짠다\n→ a)에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "스팸 : 김밥용으로 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "스팸 대신 베이컨",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 데친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 끓는물에 데쳐서 살짝 굽는다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 마른팬에 구운 후\n데리야끼. 청주를 넣고 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "다마리간장으로 대체",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "오이 : 3~4등분\n돌려 깎아 채썰기 (써져서)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "김 — 밥 150~180g —\n깻잎 2~3장 — 김치 — 오이채\n— 스팸 순으로 돌돌 만다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/kimchi-gimbap-jeoyeom.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kimchi-gimbap-jeoyeom.jpg"
};
  var DOC_KIMCHI_MILSSAM_DWAEJI = {
  "v": 1,
  "title": "김치 밀쌈 과 돼지고기 김치 볶음",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 송송 썬 김치 1C — 잎부분",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "국물有 (양념걷어내고)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 육수 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "달걀 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 밀가루 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 돼지고기 (안심) 200g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "or) 소고기 (채끝·우둔)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "b) 향신즙 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "매실액 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "c) 다마리간장 1.5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고추장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 채썬 김치 100g — 줄기 부분",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "수분짠다",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "4. 숙주 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "5. 영양부추 100g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "달래·파·부추도 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 오일 살짝 두르고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 따로 먼저 볶아 두었다가 고명으로 얹어도 ㅇㅋ !",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "양념",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 겨자초장",
      "labelColor": "red",
      "lines": [
        {
          "text": "연겨자 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "김치·육수·달걀을 믹서에 갈아\n밀가루를 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "냉장 숙성 — 냉장에서 3~4시간 숙성, 전날 미리 해도 좋다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 한수저씩 (⅔T) 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "얇게 밀쌈을 부친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": "40장 내외"
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 b)에 재운\n돼지고기를 볶아가\n→ 양념과 김치를 넣어 볶고\n숙주를 살짝 볶는다\n→ 불고, 부추를 넣는다\n밀쌈과 함께 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "겨자초장을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "밀쌈 — 잔열에 팬을 달군 후 오일을 두르고 키친타올로 닦아 내고 얇게 부친다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kimchi-milssam-dwaeji.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kimchi-milssam-dwaeji.jpg"
};
  var DOC_KIMCHI_KONGNAMUL_BAP = {
  "v": 1,
  "title": "김치 콩나물 밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 쌀 2.5C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "찹쌀 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물 3C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 김치 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "콩나물 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 돼지고기 (불고기감) 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "오리고기 다진 것도 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 다마리간장 1.5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "달래 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "영양부추도 ok",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "간장 ⅓C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "생략가능",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "→ 물이 들어간 양념장은 오래 두고 먹지X",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쌀 : 씻어서 1시간 정도 불린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "멥쌀 — 마른 불림 / 찹쌀 — 1시간 이상 불림",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "돼지고기 : 작게 썰어 a)에 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "솥에 돼지고기 — 송송 쓴 김치\n— 쌀·물을 넣고 밥을 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "속 털어내고 송송 썰고 물기 짠다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뜸 들일 때 콩나물을 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "전기 압력밥솥\n— 콩나물 삶아서\n그 국물로 밥을 짓다\n— 나중에 콩나물 섞기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/kimchi-kongnamul-bap.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kimchi-kongnamul-bap.jpg"
};
  var DOC_CALAMARI_TWIGIM = {
  "v": 1,
  "title": "깔라마리 튀김",
  "head": {
    "text": "술안주·간식 !",
    "color": "green"
  },
  "nation": "양식",
  "kind": "튀김",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 오징어 2마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "밑간",
        "color": "green",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "파프리카 파우더 1½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "마늘가루 1½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "튀김옷",
        "color": "green",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "밀가루 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "빵가루 2T (전분으로 대체 ok)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "파마산 치즈 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레몬 제스트 약간 (or +)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "레몬 껍질 곱게 다져 놓은것",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "디핑소스",
        "color": "green",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마요네즈 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "바질 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "샐러리 다진 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "화이트 와인 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레몬즙 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 튀김기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "코레솔 (베이비 쵸소)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "비트채",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "오징어 : 내장 제거하고\n껍질 벗겨 링으로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "몸통 1cm 두께 · 다리 2개씩",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 물기를 제거하고\n밑간 양념에 잠시 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "튀김옷을 입혀",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "비닐봉지에 오징어·튀김옷 넣고 공기 정어 넣어 섞기 !",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 10분 정도 방치",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 170도 기름에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "노릇하게 튀겨 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 담고\n소스와 야채를 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/calamari-twigim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/calamari-twigim.jpg"
};
  var DOC_KKAESOSE_YONGEUN_MUCHIM = {
  "v": 1,
  "title": "깨소스 연근 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 연근 400g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 깨소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "통깨간것 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마요네즈 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "미소 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "와사비 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1t",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1t — 꿀",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "연근 : 껍질 벗겨 3~4mm 두께로 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는물에 3분 데친다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "깨소스에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/kkaesose-yongeun-muchim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkaesose-yongeun-muchim.jpg"
};
  var DOC_KKAENNIP_JJIM = {
  "v": 1,
  "title": "깻잎 찜",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 깻잎 120~150장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "간장 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "향신즙 5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "매실·양파즙",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "2. 포도씨 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "깻잎 : 깨끗이 씻어 물이 쪽으로",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 1시간 재웠다가",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "국물을 꼭 따라내어\n양념과 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 깻잎 2~3장에\n양념을 바른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬을 예열하여\n포도씨 오일을 두르고\n→ 3~4장씩 앞뒤로 굽어\n살짝 익힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "찜기로 찔 때 — 중불로 5분 이상",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkaennip-jjim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkaennip-jjim.jpg"
};
  var DOC_KKOTGE_JORIM = {
  "v": 1,
  "title": "꽃게 조림",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 꽃게 1kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개 — 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 ⅓대 — 길게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청양고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "홍고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "어슷썰기",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 조림장",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "된장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "미림 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "생강가루 ½t로 대체",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다시마물 300cc",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "꽃게 : 깨끗이 씻어 손질 후 4등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "청주 부려 해동",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 양파를 깔고\n→ 손질한 꽃게를 올리고\n조림장을 넣고 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "조림장을 끼얹어 가며 조려가다가\n국물이 자박해지면\n→ 대파와 고추를 넣고 마저 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "다시마물 — 물 2ℓ + 다시마 20cm",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkotge-jorim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkotge-jorim.jpg"
};
  var DOC_KKOTGE_JJIM = {
  "v": 1,
  "title": "꽃게 찜",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 꽃게 4마리",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "선동냉동 꽃게 구매",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 전분 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "새우살 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 파프리카 80g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 60g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다진대파 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청·홍고추 ½개씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "달걀 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 간장 1½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "미림 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "깨소금 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고춧가루 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 고명 : 삶은 달걀 노른자 4알",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "완숙",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "양념",
      "color": "green",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "게 : 깨끗하게 손질 후 게딱지 떼어내고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "찐 껍질 안 남기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 반 갈라 속살 발라 놓기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "새우살을 살갛이게 다져서 게살과 함께",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "잘게 다져서 준비 해 놓은 채소들 다 넣고\n양념들 넣어 게살 속재료 준비",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "손질한 게딱지 안은 전분으로 코팅해 놓고\n(게살과 접착)\n→ 게딱지 안에 준비한 게살\n톡톡하게 채워주기\n(흐르지 않을 정도로 최대한 채우기)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "한김 오른 찜통에 게딱지 올려서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "양파채·당근채 위에 올리기",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "10분 정도 쪄낸 후",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "10분 정도",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "상에 내기 전 달걀노른자 고명\n곱슬곱슬하게 올려 완성하기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "차게 먹어도 맛있다!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkotge-jjim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkotge-jjim.jpg"
};
  var DOC_KKOTGE_TANG = {
  "v": 1,
  "title": "꽃게 탕",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 꽃게 1kg — 大3마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "조개 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "무 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "애호박 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청·홍고추 1개씩",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "청양고추 2개로 대체",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "물 2ℓ",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추장 4T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "고춧가루 + 소금간",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "→ 생략하지, 먹으면서 생략가능 !",
          "color": "pink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진생강 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "새우젓 1T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "다시마 + 멸치 육수",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "굵은소금 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "꽃게 : 분리해 손질하여",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "4등분 · 아가미·모래주머니 제거",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 청주를 붓려 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "무 : 큼직하게 썰다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "애호박 : 반 갈라 반달썰기 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "두툼하게 썰기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "냄비에 물 2ℓ와\n양념장 넣고 끓으면\n무 — 꽃게·조개 — 양파·호박\n— 대파 — 고추 순으로 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "무 4~5분 · 꽃게 15분 · 양파·호박 4~5분 · 대파 한소끔",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "무 — 큼직하게 썰어 넣어도 ok !",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkotge-tang.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkotge-tang.jpg"
};
  var DOC_KKUL_DAK = {
  "v": 1,
  "title": "꿀닭",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭날개 800g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "닭봉도 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— + 생강가루 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 녹말 4T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "100% 감자전분",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭 : 깨끗이 씻어 수분을 제거하고\n→ a)에 밑간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "녹말을 묻혀 기름에 2번 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "녹말이 닭에 베이도록 10분간 방치",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1번 : 165도에서 튀긴다\n완전히 식힌다\n2번 : 170도 튀긴다 — 먹기전에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 소스를 넣고 바글바글 끓으면\n→ 튀긴 닭을 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 담고 위에 견과류를 뿌린다\n→ 레몬은 함께 섹팅 !",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "오일 스프레이 — 200도 15~20분",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "땅콩 or 호박씨",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/kkul-dak.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/kkul-dak.jpg"
};
  var DOC_NAMUL_YANGNYEOM_GONGSIK = {
  "v": 1,
  "title": "나물 반찬들 양념 공식",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "재료 : 손질된 나물 200g당 양념 4T가 적당함",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "된장 소스 : 된장 2T. 고추장 ½T. 멸치다시마 육수 2T\n맛술 1T. 설탕 ½T. 매실 2T. 다진마늘 1T\n다진생강 ½t. 깨소금 1T. 들기름 1T\n→ 데친 시금치 (2단) 400g 무칠 수 있는 양",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "구수한 맛 · 고추장은 해찬들",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "간장 소스 : 맛술 2T. 국간장 ½T. 설탕 1T. 사과식초 1T\n고춧가루 ½T. 설탕 1t. 다진대파 2T. 다진마늘 1T\n깨소금 1T. 참기름 1T\n→ 콩나물 400g 무칠 수 있는 양",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "깔끔한 맛",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "액젓소스 : 액젓 1½T. 맛술 1T. 사과식초 1T. 고춧가루 1T\n설탕 1T. 다진마늘 ½T. 깨소금 1T. 참기름 1T\n→ 참나물 120g 무칠 수 있는 양",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "삼게 피시소스",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "고추장 소스 : 고추장 1T. 고춧가루 1T. 설탕 1T. 맛술 ½T\n사과식초 1½T. 다진마늘 1t. 깨소금 ½T\n→ 버섯 데친 것 200g 무칠 수 있는 양",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "새콤·달콤 · 고춧가루는 해찬들",
        "noteColor": "green",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "큰 재료의 맛 살리기 — 재료보다 양념이 많으면 안된다 !",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/namul-yangnyeom-gongsik.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/namul-yangnyeom-gongsik.jpg"
};
  var DOC_NAKJI_BOKKEUM_SOMYEON = {
  "v": 1,
  "title": "낙지 볶음 과 소면",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 낙지 500g — 3~4마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "오징어·주꾸미도 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 밀가루 약간 · 향신채",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생강·청주·대파…",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 양파 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 ½대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "굵은채(대파)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청·홍고추 1개씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "깻잎 10장 — 4등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 소면 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "어슷썰기",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 고추장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "향신즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "양념장 (A) 미리 섞어 숙성시킨다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "(A)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "낙지 : 밀가루를 넣고 박박 문질러\n물에 씻은후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는물에 향신채를 넣고\n살짝 데친 후 5cm 길이로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "정확",
        "noteColor": "red",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 물기를 제거한다 (체에 받쳐서)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "고추기름을 (1T) 두르고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "포도씨 오일·향신기름 — 덜 맵다",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "손질한 양파·대파·고추를\n→ 센불에 볶아 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "팬에 (A) 넣고 저어가며 졸이다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "수분이 날아갈정도로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 낙지와 볶아 둔 야채를 넣고 볶는다\n깻잎과 참기름 넣고 마무리 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "끓는물에 소면을 삶아 냉수에 헹구어\n→ a)에 버무려 낙지볶음과 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 깻잎 잘고 위에 소면 돌돌 말아\n올리고 홍양자 뿌리기 !",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "낙지볶음 맛있게 하려면 !",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "1. 낙지는 반드시 데친다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "2. 야채는 볶아 건져낸다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "3. 양념장은 수분없이 졸여서 (촉촉한 정도에)",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "4. 토치로 그을린다 → 불맛↑ 버리지말자",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/nakji-bokkeum-somyeon.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/nakji-bokkeum-somyeon.jpg"
};
  var DOC_NAKJI_SAMGYEOPSAL_CHOMUCHIM = {
  "v": 1,
  "title": "낙지 삼겹살 초무침",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 낙지 200g — 大2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "주꾸미·오징어는 링썰기",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "삼겹살 (사태용) 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 오이 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "미나리 60g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ⅓개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "사과 ⅓개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "배로 대체 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "청고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "홍고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 황태채 10g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "무침용",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 다른 재료 먼저 양념장에 버무린후 맨 나중에 살짝 섞기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "어슷썰기",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "배 100g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "→ 미리 만들어 숙성해도 ok !",
          "color": "green",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 2½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고배식초 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "현미식초 3T로 대체",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "포도당 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "물이 안 생기고 뒷맛이 깔끔한 포도당",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "올리고당·물엿으로 대체",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "고추장",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "나중에 섞기",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "나중에 섞기",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "낙지 : 손질한 낙지를 (밀가루 이용)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "향신채 — 생강·청주·대파…",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는물에 향신채를 넣고 데쳐서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "《 주꾸미는 살짝 데치기 》",
        "noteColor": "red",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 먹기 좋게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "삼겹살 : 맥주에 데쳐서",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "향신채·잡내 X",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한입으로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "오이 : 반 갈라 어슷썬다\n미나리 : 4~5cm 길이로 채썐다\n양파 : 채썐다\n— 매우면 냉수에 10분 담갔다가\n사과 : 껍질째 얇게 편썬다\n고추 : 반 갈라 어슷썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "볼에 준비한 재료와\n→ 삶은 낙지를 넣고\n양념장을 넣어\n살짝 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "소면 2~3묶음",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/nakji-samgyeopsal-chomuchim.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/nakji-samgyeopsal-chomuchim.jpg"
};
  var DOC_NALCHIAL_MARI_GIMBAP = {
  "v": 1,
  "title": "날치알 말이 김밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 날치알 (홍)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "재첩 or 무순",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "장아찌 (오이 장아찌)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "오이장아찌 하나로",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "— 수분제거후 참기름 3~4방울 + 깨",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 깻잎 — 2등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 김밥용 김 — ⅔장씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 마요소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "마요네즈 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "→ 튜브에 넣어 사용 !",
          "color": "green",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "날치알 : 냉동실에서 꺼내 전분을 부어\n냉장고에서 해동한다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "오렌지주스나 물에 청주를 화석해서\n30분 담근다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 체에 키친타올 2장 깔고\n물기 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "김 — 밥 (150~180g)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "김에 잘 꾹 펴서 놓치준다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 마요소스 — 깻잎 — 장아찌\n— 날치알 (1T 정도) — 무순 순서로 돌돌말아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "미니김밥 12~14줄 !",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/nalchial-mari-gimbap.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/nalchial-mari-gimbap.jpg"
};
  var DOC_NAENG_MOMIL = {
  "v": 1,
  "title": "냉모밀",
  "nation": "일식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "모밀면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "다진파 · 무즙 · 와사비 · 김채 · 오이절임",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 농축쥬스",
      "labelColor": "red",
      "lines": [
        {
          "text": "a) 다시마 30cm",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "건표고 5개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "양파 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "무 300g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강 1톨",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통후추 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "미림 3C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "b) 멸치 (국산) 30g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "머리·내장 제거",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "c) 찬물 2ℓ",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "가쓰오부시 50g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "d) 간장 2C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 120g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "혼다시 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쥬스 만들기 : 냄비에 a) 넣고\n하룻밤 불렸다가 불에 올려 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 다시마는 건져내고\n멸치를 넣고 20분 끓이고 불 끈다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 따뜻한 물에\n가쓰오부시를 넣고 5분 뒀다가",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓인 육수와 같이 면보에 거른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 다시 냄비에 넣고 d)를 넣어\n약불에 10분 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "약불에 10분 끓인다",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "끓는물에 모밀면을 삶아\n여러번 냉수에 헹구어 수분제거",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "그릇에 담고 차게 식힌 육수를 붓고\n위에 다진파 · 김채 · 간 무\n와사비 올린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "농축쥬스 1 : 물 4 — 배율로 섞어 냉장보관",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "다진파 · 무즙 · 와사비 · 김채 · 오이절임",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/naeng-momil.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/naeng-momil.jpg"
};
  var DOC_NAENG_JAPCHAE = {
  "v": 1,
  "title": "냉잡채",
  "head": {
    "text": "쏘스·재료 모두 차갑게 !",
    "color": "green"
  },
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 당면 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 참기름 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "콩나물 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "굵고 긴것",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 소고기 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살치살 이용 · 닭가슴살도 ok",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "b) 다마리간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "새우 8~10마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "들러붙는것 방지",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 쏘스",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈 · 양반식초 1½T",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "설탕 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "연겨자 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "당면 : 찬물에 1시간 정도 담갔다가\n끓는물에 1분 정도 데친후\n찬물에 헹구어 — 물기제거\n→ a)에 버무려 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "찬물에 1시간 · 끓는물에 1분",
        "noteColor": "red",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 냉장고에 두고 소고기무침·불고기에…",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "콩나물 : 꼬리를 제거하고\n끓는물에 살짝 데쳐 식히고\n찬기운 물에 헹궈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "청오이 : 4~5등분하여\n돌려 깎아 채 썰고\n소금에 살짝 절였다가\n물기를 꼭 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "양파 : 채 썰어\n오일 두른 팬에 살짝 볶고\n소금 약간으로 간하고\n— 센불에 재빨리 볶기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "소고기 : 채 썰어 b)에 밑간 한후\n수분없이 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "밑간 20분 정도",
        "noteColor": "red",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "새우 : 데쳐 반 갈라둔다\n끓는 물에 향신채 넣고\n물이 끓으려고 할 때 새우 넣고\n색이 변하면 뚜껑 덮어 5~10분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생강·대파·청주…",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "접시에 준비한 재료를 보기좋게 담고\n→ 소스를 곁들여 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/naeng-japchae.jpg",
      "credit": "카일 님이 2026-12-15에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/naeng-japchae.jpg"
};
  var DOC_GULJEON = {
  "v": 1,
  "title": "굴전",
  "nation": "한식",
  "kind": "전·부침",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 굴 (굴전것) 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "냉장것",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "부침가루 (밀가루) ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 달걀 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "쪽파 약간 (생략가능)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "쪽파·홍고추",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "← 달걀물 풀어서 체에 반드시 거른다\n다져지 않는다 — 새우젓도 ok !",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 초간장",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청양고추 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파 약간 — 다진",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "굴 : 엷은 소금물에 해감한 뒤\n물기를 제거하고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "키친타올로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 밀가루에 묻혀\n달걀물에 1개씩 넣었다 건져",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 오일 두르고 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "초간장을 곁들이다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/guljeon.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/guljeon.jpg"
};
  var DOC_GUPNE_CHICKEN = {
  "v": 1,
  "title": "굽네치킨",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭봉 1.5kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "통깨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "흑설탕 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매운고추 8개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "베트남 고추",
          "color": "pink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "중국간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "샤브샤브용",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭봉 : 깨끗하게 씻어 채반에 올려\n물기를 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "물기 제거한 닭에 양념을 잘 녹여\n2~3시간 숙성한다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "에어프라이어 or 오븐에 종이호일을 깔고\n170~180도에 30~35분 약하게 굽다",
        "color": "ink",
        "underline": "green",
        "pu": {
          "text": "170~180도에 30~35분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "( 오븐사양에 따라 다르지만\n45분 정도 지나면 거의 안쪽까지 잘 익고\n맛있어 보이는 노릇한 색이 나오면\n꺼내서 통깨를 뿌려 주세요 )",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "양념에 재운 닭은 지퍼백에 담아 냉장보관 하시면 간이 더 쎄게 배일 거예요",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "→ 통깨는 오븐에 굽기 전에 뿌려 주시면 됩니다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gupne-chicken.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/gupne-chicken.jpg"
};
  var DOC_GUNGJUNG_BIBIM_SOMYEON = {
  "v": 1,
  "title": "궁중식 비빔 소면",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소고기 200g — 우둔살",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소면 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "미나리 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "숙주 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "생표고 100g (4개)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "계란 6개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청·홍고추 1개씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 소고기·표고 양념",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 맛간소스 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "미림 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "깨소금 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 쏘스",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "맛간소스 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "사과식초 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "깨소금 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "소고기·표고버섯 : a)에 재웠다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 이 중 양념 3T은 채썬 표고버섯에\n양념하고 나머지는\n소고기에 양념해서 볶기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "숙주 : 빳빳한 것 살려 손질 후\n기름 두른 팬에서\n소금간 약간 해 볶아주기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "달걀 : 황백 지단으로 부쳐 채썰어 놓기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "미나리 : 줄기만 손질해서\n끓는 물에 소금 약간 넣어 데친후\n찬물로 헹궈 물기짜고 4~5cm 길이로 썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "숙주 : 끓는물에 소금 약간 넣어\n앞뒤로 10초씩 뒤집어 데친후",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "6",
        "lead": "",
        "text": "청·홍고추 : 링 썰어 준비",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "7",
        "lead": "",
        "text": "쏘스 : 분량의 재료들 잘 섞어 완성",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "8",
        "lead": "",
        "text": "소면 : 찬물 2~3회 부어가며\n삶아서 건지고\n찬물에 헹군 후 타래 잡아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "9",
        "lead": "",
        "text": "접시에 재료들을 둘러 담은 후\n가운데 소스 붓고 비벼 먹기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/gungjung-bibim-somyeon.jpg",
      "credit": "카일 님이 2026-12-13에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/gungjung-bibim-somyeon.jpg"
};

  var DOC_NOGAK_MUCHIM = {
  "v": 1,
  "title": "노각 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 노각 (손질양) 700~800g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "1.2kg 노각 1개",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 1.5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "절임재료",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "초장 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "< 초장 >",
          "color": "red",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "1. 황설탕 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자청 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "양위이 유자원",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매실청 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 150g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유기농설탕 160g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "사과식초 1C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "노각 : 껍질 벗겨",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "껍질 벗겨",
          "color": "pink"
        },
        "pu2": null,
        "note": "필러로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "속을 긁어내고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "모양대로 얇게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 30분 절인후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "그대로 수분을 꼭 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "초장 : 냄비에 모두 넣고 끓기 시작하면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 중불에 10분 끓인후",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "식혀 냉장보관",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "샐러드·냉채·초장 등 단맛·신맛이 나는 모든 요리에 활용",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/nogak-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/nogak-muchim.jpg"
};
  var DOC_NOKDU_JEON = {
  "v": 1,
  "title": "녹두전",
  "head": {
    "text": "— 15개 정도!",
    "color": "pink"
  },
  "nation": "한식",
  "kind": "전·부침",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 녹두 130g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "불린양 250g",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 녹두 불린물 150cc",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 김치 100g ~ 150g 까지",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "속을 제거",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 대파 100g — 길이로 십자로 갈라 송송썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 돼지고기 100g or 굴",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "작게 썬다",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양파간장",
      "labelColor": "red",
      "lines": [
        {
          "text": "양파 500g (2개 반정도) — 채썰기",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청양고추 6개 — 송송 썰기",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "홍고추 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 2T — 비율 유성",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "녹두 : 여러 번 씻어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물을 충분히 붓고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "5~6시간 불린 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "여름: 냉장불림",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 불린 물을 옮겨가며 껍질을 거른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 불린 물을 넣고 믹서에 간다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "반죽에 양념한 김치",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "송송 썬 대파를 섞고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 오일을 넉넉히 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "포도씨오일 : 들기름 = 3 : 1",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 반죽을 올리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 돼지고기나",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": "위에 풋고추"
      },
      {
        "no": "",
        "lead": "",
        "text": "굴을 올려 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": "위에 쑥갓잎"
      }
    ],
    "tips": [
      {
        "text": "양파 간장: 느끼한 음식 먹을 때 곁들임으로 OK! — 10일 정도 보관",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/nokdu-jeon.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/nokdu-jeon.jpg"
};
  var DOC_DANMUJI_MUCHIM = {
  "v": 1,
  "title": "단무지 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 단무지 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하선정 4無 치자 단무지 / 싱그람 꼬들 단무지",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "물엿 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "식초 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "입맛에 따라 가감",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "단무지 : 채 썰거나 편 썰어 꼭 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념에 조물조물 무친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "김밥 — 단무지무침 + 스팸 + 달걀 (상추·깻잎 넣고 — 속은 나물채와) — 미니 김밥으로 OK!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/danmuji-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/danmuji-muchim.jpg"
};
  var DOC_DANHOBAK_GOGUMA_SALAD = {
  "v": 1,
  "title": "단호박 고구마 샐러드",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 단호박 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "밤고구마 400g → 총 900g (손질양)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 버터 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "우유 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 생크림",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "마요네즈 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "플레인요거트 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "소와나무",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "단호박 : 필러를 이용해 껍질제거 — 익힌후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "고구마 : 단호박과 같이 깍둑 썰어 랩 씌워",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "랩 꼼꼼히? 살짝 없애두기 (판독 불확실)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 각각 렌지에 7~8분 돌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "김 오븐 찜기에 쪄도 OK!",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "* 단호박·고구마 같이 돌릴 때 13~14분 돌린다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 뜨거울 때 으깬다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "합해서 버터 — 소금까지 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "뜨거울 때 넣기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉장고에 차게 보관한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "샌드위치에도 OK!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "아이스크림 스쿱 사용해서 셋팅 — 플레인 요거트 + 유자청 위에 살짝 뿌려도 좋다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/danhobak-goguma-salad.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/danhobak-goguma-salad.jpg"
};
  var DOC_DANHOBAK_SAGWA_SOUP = {
  "v": 1,
  "title": "단호박 사과 스프",
  "nation": "양식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 버터 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "단호박 400g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "사과 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "홍옥이 제일 잘 어울린다",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 부사 + 레몬즙 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 육수 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "종쿡스푼 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 치킨스톡 1개",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "3. 생크림 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 우유 1C",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "얇게 slice",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "냄비에 버터를 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "중불에 약간 달군 후",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 양파를 넣어 투명해지도록 볶다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "색이 나면 X",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 단호박을 넣고 조금 더 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "육수를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "10분간 끓이다가 반투명 상태",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 사과를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "10분간 더 끓이고 반투명 상태",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한 김 식힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "믹서기에 곱게 갈아 냄비에 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 생크림·소금·후추를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살짝 텁텁하는 정도",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 더 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "그릇에 담고 생크림·파슬리참을 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "생크림·파슬리 참",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "단호박 선택 요령 — 겉면이 노란게 많을수록 잘 익은 것. 렌지에 랩 씌워 5분 정도 돌려서 자른다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/danhobak-sagwa-soup.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/danhobak-sagwa-soup.jpg"
};
  var DOC_DANHOBAK_SIKHYE = {
  "v": 1,
  "title": "단호박 식혜",
  "head": {
    "text": "— 붓대추·잣 장식!",
    "color": "pink"
  },
  "nation": "한식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 엿기름 250g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "나비골(하나로)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "물 1.5L",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 밥 1공기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "단호박 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "작은것 1개",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 1.8L",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강반톨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통후추 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 설탕 150cc",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "입맛에 따라 가감",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "유자청 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "양위이(유자원)",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "엿기름에 물을 넣고 주물러 한후 고운체에 거르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 30분 정도 그대로 두어 전분을 가라 앉힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 10~20분 후에 거르거나 바로 걸러도 된다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "전기밥통에 밥을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 1번의 가라앉힌 엿기름 물 윗의 맑은물만 약전히(?) 부어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "4시간 정도 보온한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 밥알이 동동 떠오르면 성공",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "그 사이 단호박은 껍질 벗겨 쪄 두고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 씨를 냄비에 넣고 끓기 시작하면 중·약불에 30분간 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 망 덮어 단호박 쪄도 OK!",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "3의 끓인물 2C와 쪈 단호박을 → 믹서기에 곱게 갈아 놓는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "4시간 후 밥알이 떠 오르면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 생강 끓인 물과 갈아 둔 단호박을 넣고 15분 정도 끓인후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 설탕과 유자청을 넣고 식힌 후 냉장보관 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "설탕",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "분활해서 냉동보관 가능!",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "장식용: 붓대추, 잣",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "단호박 고를 때 — 겉면이 노란 부분이 많을수록 잘 익은 것. 랩 씌워 렌지에 5분 정도 돌려서 자른다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/danhobak-sikhye.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/danhobak-sikhye.jpg"
};
  var DOC_DALGYAL_MARI = {
  "v": 1,
  "title": "달걀 말이",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 달걀 6개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "유정란 or 유기농 달걀",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 스팸 다짐 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "쪽파 다짐 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "우유 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "미림 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "국간장 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 참나물잎 1장씩 깔고 셋팅한다!",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "다짐",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "달걀을 풀어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a)를 모두 섞는다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬을 달궈 오일을 얇게 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 중·약불에",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "달걀물을 적당히 붓고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 익으면 돌돌 말고 남은 달걀물을 나누어 가며 익혀 말아준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "먹기 좋게 썬다 — 사선으로 cut — 엇갈리게 장식",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dalgyal-mari.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dalgyal-mari.jpg"
};
  var DOC_DALGYAL_BACON_GAMJA = {
  "v": 1,
  "title": "달걀과 베이컨을 곁들인 감자 튀김과 토마토 칠리 소스",
  "head": {
    "text": "— 미국 스타일 브런치!",
    "color": "pink"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 냉동감자 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 파마산 치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "달걀 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이컨 4~5줄",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소시지",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "존슨빌 or 에센벨(?)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 샐러드 야채",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 올리브 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레몬즙",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "발사믹 크림",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 예: 레몬오일 + 발사믹크림",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 토마토 칠리소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 올리브 오일 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진 양파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진 마늘 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "파프리카 파우더 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "방울토마토 15개 (½등분)",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 아가베 시럽 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T — 하인즈",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "파슬리참 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "감자 : 170도 기름에 노릇하게 튀긴다 → a)를 살짝 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "달걀 : Sunny Side Up으로 한면만 익히는 것",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "익히거나 수란을 만든다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "수란틀에 오일을 바르고 달걀을 넣어 렌지에 30~45초 돌린다 (1개씩)",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "베이컨 : 노릇하게 구워 기름을 뺀다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "소시지 : 잔 칼집 내서 물에 데치거나 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "샐러드 야채 : b)에 살짝 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 오일을 두르고 → 다진양파·마늘·파프리카파우더·토마토를 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓이듯이 볶는다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 믹서에 B)와 함께 갈아준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 준비한 재료를 보기 좋게 돌려 담고 → 소스를 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dalgyal-bacon-gamja.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dalgyal-bacon-gamja.jpg"
};
  var DOC_DALGYAL_HAEM_BOKKEUMBAP = {
  "v": 1,
  "title": "달걀 햄 볶음밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 밥 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 달걀 4개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 마요네즈 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "햄 100g — 깍둑썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "스팸 사용",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 오일 or 버터 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "포도씨",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "팬에 오일 두르고 다진파 — 잘게 썬 햄을 볶다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "나른하게 숨이 죽으면",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 간장·후추를 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "달걀을 풀고 반쯤 익으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "따로 볶은것 보다 더 고소하다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 밥을 넣고 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 오일이나 버터를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "코팅효과",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "윤기를 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "밥 — 고슬고슬하게 짓기 적당히 식은 밥",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dalgyal-haem-bokkeumbap.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dalgyal-haem-bokkeumbap.jpg"
};
  var DOC_DAKGANGJEONG = {
  "v": 1,
  "title": "닭강정",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭다릿살 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 과일즙 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 과일즙 + 양파즙 / 향신즙",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청주 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 녹말가루 6T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 포도씨유 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마늘 10~15개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마른고추 2~3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 청양고추",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "캐슈넛(땅콩) 한줌",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "굴소스 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭고기 : 한입으로 썰어 (껍질·지방제거) → a)에 20~30분 재웠다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "에 전분",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "체에 받쳐 수분을 빼고 녹말에 묻혀 바삭하게 두번 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위생팩에 넣고 5분 정도 방치후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1차: 170도 3~4분 완전히 익힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "2차: 170도 2분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬 — 포도씨유 — 마늘 — 고추 → 소스 넣고 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "졸임",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "튀긴 닭과 캐슈넛을 넣고 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dakgangjeong.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakgangjeong.jpg"
};
  var DOC_DAKGOGI_YEONGYANGBAP = {
  "v": 1,
  "title": "닭고기 영양밥",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 쌀 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 쌀 1½C + 찹쌀 ½C",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "닭다리살 5쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 닭가슴살",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 향신즙 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 양파즙·생강즙 ½T",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 다마리간장 1T",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "(조림장)",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "불린표고 4장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 생표고",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 청오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "소금 1t",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "수삼 1뿌리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "5년근 이하 (작고 긴것 · 잔뿌리 X)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대추 3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "잣 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "은행 20알",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓는물에 은행 넣고 체를 이용해 살살 문질러 주면 껍질이 잘 벗겨진다",
        "noteColor": "pink",
        "group": false
      }
    ],
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "육수 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 물",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "— 양념장 2 —",
          "color": "red",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 달래 ½T",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "고춧가루 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "text": "닭다리살 : 껍질과 지방을 제거하고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 사방 1.5cm 크기로 썰어 a)에 밑간 해 둔다",
        "lead": "",
        "color": "red",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "표고버섯 : 같은 크기로 썬다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "청오이 : 얇게 썰어 — 슬라이서 이용",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 소금에 10분 정도 절였다가 물기를 꼭 짠다 (헹구지 X)",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "수삼 : 뇌두는 제거하고 깨끗이 씻어 길이로 반 갈라 어슷썬다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "대추 : 돌려깎아 4등분 한다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "text": "팬에 오일을 살짝 두르고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 오이를 넣고 살짝 볶아 건져 내고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "수삼·대추를 넣고 볶다가 잣과 은행을 넣고 볶아 주고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 소금 약간을 넣고 간한다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "text": "재워 둔 닭고기를 팬에 넣고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 70% 정도 익히다가 조림장(b) 넣고 조리다가 표고를 넣고 마저 조린다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "text": "고슬하게 지은 밥에",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 닭고기와 표고 조린 것 반을 섞어 접시에 담고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "→ 나머지를 위에 뿌리고",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "text": "3을 올려 담고 양념장을 곁들인다",
        "lead": "",
        "color": "ink",
        "underline": "none",
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "소제목: 계반",
        "color": "green"
      },
      {
        "text": "2-2 원문에 \"3을 올려 담고\"로 표기돼 있어요 (2번 볶은 재료 오이·수삼·대추·잣·은행을 올린다는 뜻으로 보임)",
        "color": "pink"
      }
    ]
  },
  "originalScan": "originals/dakgogi-yeongyangbap.jpg",
  "samples": [
    {
      "src": "photos/dakgogi-yeongyangbap.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    },
    {
      "src": "originals/dakgogi-yeongyangbap-2.jpg",
      "credit": "헵번 손글씨 원본 2쪽 (a-2)",
      "source": ""
    }
  ]
};
  var DOC_DAKGOGI_CHIJEU_SPRINGROLL = {
  "v": 1,
  "title": "닭고기 치즈 스프링롤과 요거트 소스",
  "head": {
    "text": "— 파티요리!",
    "color": "pink"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭가슴살 2쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청주",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대파잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 카레가루 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 치즈 — 모짜렐라·고다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "깻잎 (작은것) 10장 내외",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "춘권피 (작은것) 20장 내외",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "향신채",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 요거트 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "플레인 요거트 1통",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "소와나무",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "청양고추 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭가슴살 : 물에 a) 넣고 끓으면 → 닭가슴살 넣고 9~10분 삶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "중불로 줄이고",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 불 끄고 10분간 방치",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "치즈 : 0.5~0.6cm 두께 4cm 길이로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "맛을 봐서 짜면 얇게 / 안짜면 굵게 cut!",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "깻잎 : 씻어서 물기제거 후 2등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "삶은 닭고기는 넓게 반 갈라 새끼손가락 굵기로 썰어 → 카레가루에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "춘권피 위에 깻잎 깔고 → 닭고기·치즈 올려 돌돌 말아 튀김 기름에 노릇하게 튀긴다 160도",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "접시에 담고 소스와 과일을 곁들여 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "곁들임 — 생파인애플·산딸기·키위 등",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "튀김 기름에 나무젓가락 넣어 기포가 서서히 올라오면 140도 / 기포가 바로 올라오면 160도",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dakgogi-chijeu-springroll.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakgogi-chijeu-springroll.jpg"
};
  var DOC_DAKKKOCHI = {
  "v": 1,
  "title": "닭꼬치",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭다리살 정육 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 양송이 12개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "꽈리고추 12개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "매운고추 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 청양고추",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다마리간장 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "핫칠리소스 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "굴소스 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자원 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 꿀·물엿",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭다리살 : 껍질을 제거하고 → 한입으로 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "6등분",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 10~20분 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양송이 : 껍질 벗겨 2등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "꽈리고추 : 칼집 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "큰것은 ½cut",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일을 두르고 → 닭고기를 익힌 후 건진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "팬에 오일을 두르고 → 양송이를 먼저 볶다가 꽈리고추를 넣고 → 살짝 더 볶아 건진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "소스를 팬에 넣고 바글바글 끓여 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "꼬치로 안할 경우 — 소스가 끓으면 양송이·닭고기 넣어 수분없이 바짝 졸인 후 꽈리고추 넣고 살짝 볶는다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "6",
        "lead": "",
        "text": "꼬치에 닭고기 — 양송이 — 고추 — 닭고기 — 양송이 — 고추 — 닭고기 순으로 꽂아 소스를 발라 직화로 한번 더 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "한 꺼으로 요리(?) — 스탬프 문구",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dakkkochi.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakkkochi.jpg"
};
  var DOC_DAKNALGAE_TWIGIM = {
  "v": 1,
  "title": "닭날개 튀김",
  "nation": "양식",
  "kind": "튀김",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭날개 500~600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 마리네이드",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청주 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "마늘 3쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강 10g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 소금 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레드페퍼크러시드 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "오일 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 녹말가루 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "100% 감자전분",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "튀김기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 카레가루 + 소금 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "황금",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "강황가루",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "믹서에 간다",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭날개 : 깨끗이 씻어 → 물기를 거두고 마리네이드액에 (4시간 이상 재운다)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 재워 둔 닭날개를 체에 받쳐 수분을 없애고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 녹말가루를 묻혀",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "10분 정도 방치후",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 튀김 기름에 2번 바삭하게 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1차: 160도에서 3분 — 완전히 익혀서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "2차: 먹기 전에 1~2분 정도 튀기기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "카레소금과 야채절임을 곁들여 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "160도: 나무젓가락 넣었을 때 바로 기포가 올라온다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/daknalgae-twigim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/daknalgae-twigim.jpg"
};
  var DOC_DAKBONG_JORIM = {
  "v": 1,
  "title": "닭봉 조림",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭봉(닭볶음) 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 오일 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "다진마늘 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "건고추 2개 — 1cm cut",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 청양고추 2개 / 월남고추 10개",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "3. 양파 ½개 — 깍둑썰기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "표고버섯 3개 — 기둥제거후 4등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 양송이·새송이",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "조랭이떡 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 가래떡",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 2½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "중국간장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "노두유",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자청 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "양위이 유자원",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "오렌지쥬스 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭봉 : 깨끗이 씻어 칼집을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "2~3군데",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 미리 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 냉동닭봉: 전날 냉장해동 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "우유에 30분 담갔다가 사용 (헹구지 않고 사용)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 오일을 두르고 충분히 익힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "90% 이상 익히기",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일 약간을 두르고 → 마늘·건고추를 넣고 볶다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "향이 나면",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 양념재료를 넣고 끓으면 구운 닭봉·양파·버섯 조랭이 떡을 넣고 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓기 시작하면 약불에 — 반뚜껑 상태로",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dakbong-jorim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakbong-jorim.jpg"
};
  var DOC_DAKBULGOGI_YACHAE_MUCHIM = {
  "v": 1,
  "title": "닭불고기와 야채무침",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭다릿살 6~7쪽 (손질양 500g)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 돼지고기 목살·앞다리살 — 덮밥으로",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 다마리간장 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "중국간장 (노두유) 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물엿 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진생강 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 야채 (홍쌈추·깻잎·참나물·양파·부추등) 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 고춧가루 1T — 먼저 버무린다",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 다마리간장 2T — 나중에 버무린다",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭다릿살 : 껍질과 지방을 제거하고 넓게 펼쳐",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "저며서 펼친다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한입 크기로 썰어 → 양념에 (a) 20분 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬을 달구어 닭고기를 수분없이 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "야채를 깨끗이 씻어 수분제거 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "얼음물에 10분 담가",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "먹기 좋게 썰어 양념장에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 닭불고기와 야채무침을 담아낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dakbulgogi-yachae-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakbulgogi-yachae-muchim.jpg"
};
  var DOC_DAKHANMARI_GUKSU_JEONGOL = {
  "v": 1,
  "title": "닭한마리 국수 전골",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭 1마리 (800~1kg)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 닭볶음",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "느타리 버섯 한줌",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "팽이 버섯",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "쑥갓 한줌",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "깻잎 1봉지",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "부추 70g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 면 (칼국수 or 우동면)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "따로 삶아서 넣기",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 육수",
      "labelColor": "red",
      "lines": [
        {
          "text": "육거움(한살림) 3C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 3C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "매운맛 / a) 청양고추",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "고추장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진생강 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "— 소스 —",
          "color": "red",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "파인애플즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "와사비 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭 : 토막 내어 끓는 물에 → 향신채 넣고 데쳐 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "청주 1T · 통후추 1t · 생강편 2쪽 / 레몬 슬라이스 (잡내·상큼효과)",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 육수와 닭을 넣고 끓으면 → 10~15분 정도 더 끓이다가 야채를 넣고 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "닭과 야채를 소스에 찍어 먹고 → 남은 국물에 면을 삶아 먹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "불낙전골도 OK! + 당면·양파·버섯류 넣어",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dakhanmari-guksu-jeongol.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dakhanmari-guksu-jeongol.jpg"
};
  var DOC_DAEJEO_TOMATO_MARINATE = {
  "v": 1,
  "title": "대저 토마토 마리네이트",
  "nation": "양식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 대저 토마토 10개",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "제철 / a) 방울토마토",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "후레쉬 모짜렐라 치즈 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 페타치즈 — 짜다",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "올리브 오일 ¼T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "발사믹식초 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "alitalia",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬즙 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "바질 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "토마토 : 한입크기로 썰고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "4등분 → 8등분 / 작은것 → 반cut",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "모짜렐라 : 깍둑썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "소금·후추·바질에 따로 재운다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "토마토에 소스 재료를 버무려 냉장고에 1시간 숙성 시킨다 → 모짜렐라와 버무려 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/daejeo-tomato-marinate.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/daejeo-tomato-marinate.jpg"
};
  var DOC_DAECHU_JAT_DAKGANGJEONG = {
  "v": 1,
  "title": "대추와 잣을 입힌 닭강정",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지 등갈비 1kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "향신즙 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "— 녹말가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "튀김기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 다진 대추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진 잣",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "세터기(?)에 곱게 간다",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "노두유 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "중국간장",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레몬즙 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강 1쪽",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "대파 반대",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매운고추 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 청양고추 2개",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쪽으로 자른 등갈비를 1시간 정도 찬물에 담가 핏물을 제거하고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "중간중간 2~3번 물 갈아가며",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 밑간 재료에 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "전날 미리 재워 두는게 좋다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "녹말가루를 입혀 10분 방치후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "수분 제거후",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 160도에 4분간 바삭하게 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살이 많은 것: 8분",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냄비에 양념장을 넣고 바글바글 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 튀긴 등갈비를 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "대추와 잣을",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "조리듯 뒤적이며",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "묻힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "대추 : 곱게 채썰어 뿌려도 OK!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "160도 4분 → 식힌다 / 160도 3분",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/daechu-jat-dakgangjeong.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/daechu-jat-dakgangjeong.jpg"
};
  var DOC_DEODEOK_GOCHUJANG_GUI = {
  "v": 1,
  "title": "더덕 고추장 구이",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 더덕 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "유장(?)",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "더덕 : 껍질 벗겨 반 갈라 방망이로 두드린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살살",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 끓는물에 담갔다 꺼내면 진듯 없어지고 잘 꺾인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 버무려 마른팬에 앞·뒤로 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념에 버무려",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "그냥 먹어도 OK!",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 석쇠나 토치로 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 담고 쪽파를 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/deodeok-gochujang-gui.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deodeok-gochujang-gui.jpg"
};
  var DOC_DEODEOK_GOCHUJANG_YANGNYEOM_MUCHIM = {
  "v": 1,
  "title": "더덕 고추장 양념 무침",
  "head": {
    "text": "— 명절에도 OK!",
    "color": "pink"
  },
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 더덕 (손질양) 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하나로 구매 / 250g 까지",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추기름 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "쪽파 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "더덕 : 길이로 2~4등분 하여 → 170도 오븐에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "색이 나지 않게",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "9~10분 구워",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 마른팬에 굽기 (중·약불에)",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 수분을 뺀다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "도시락용",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 작게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념장에 무친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "명절 요리 : 더덕 길이 길게",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "전날 미리 해도 좋다!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "피더덕 — 껍질째 깨끗이 씻어 필러로 껍질 제거 (껍질 제거 한 후에는 물이 닿지 않게 한다) — 뇌두 제거",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/deodeok-gochujang-yangnyeom-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deodeok-gochujang-yangnyeom-muchim.jpg"
};
  var DOC_DEODEOK_HEUGIMJA_DRESSING_SALAD = {
  "v": 1,
  "title": "더덕 흑임자 드레싱 훈제오리 샐러드",
  "head": {
    "text": "— 건강 샐러드 / 어른 생신상, 명절요리!",
    "color": "green"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 훈제오리 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 닭가슴살 / (다향오리 구매)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 청주",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 오이 1개 — 소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "송화버섯 (소) 3~4개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 미니 새송이·양송이",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "베이비 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "과일 (사과·토마토·딸기·블루베리등)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "산딸기·블루베리.. 적양파링",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "더덕 80g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "손질양",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "흑임자 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "플레인 요거트 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "소와나무",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 2.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "훈제오리 : a)에 재웠다가 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "기름기제거",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 적당히 cut",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "오이 : 얇게 슬라이스 → 소금에 절였다가 수분제거",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "15~20분 (헹구지 않고 수분제거)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "송화버섯 : 슬라이스 한다 → 팬에 오일 두르고 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "수분 없어질 때까지 볶기 — 소금·후추 간",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "베이비 채소 : 얼음물에 담가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "10분 정도",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "수분제거 후 사용",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "* 적양파 : 링썰기 후 얼음물에 15~20분 담갔다 물기제거",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "드레싱 : 믹서에 간다 → 포도씨유 6T와 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 포도씨유 4T + 레몬오일 2T",
        "noteColor": "green",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/deodeok-heugimja-dressing-salad.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deodeok-heugimja-dressing-salad.jpg"
};
  var DOC_DEODEOK_MUCHIM = {
  "v": 1,
  "title": "더덕 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 더덕 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "흰대파 2대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "실부추 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "들기름 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "발아들기름",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "더덕 : 껍질 벗겨 가늘게 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "흰대파 : 채썰어 → 냉수에 15분 담갔다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "15분",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "수분제거 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "실부추 : 4cm 길이로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "준비한 재료에 양념을 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "먼저 코팅시킨 후 나머지 양념 넣기!",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 유자청과 배추전을 담고 → 더덕무침을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "밑반찬·비빔밥에 넣어도 OK! (베이비 채소 곁들여)",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/deodeok-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deodeok-muchim.jpg"
};
  var DOC_TEMAKI_SUSHI = {
  "v": 1,
  "title": "테마끼 스시",
  "nation": "일식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 밥 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 식초 2.5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ⅓t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 구운김 8장 — 4~6등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "Today",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "깻잎 2등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 크래미 140g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 칵테일 날개살(?)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 마요네즈 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "플레인요거트 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "소와나무",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "4. 달걀 3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "c) 청장 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "5. 무순 1팩 · 오이 1개 · 당근 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아보카도 1개 · 스팸 150g · 날치알 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "채썰을수도?",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "배합초",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 와사비간장",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "와사비 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "뜨거운 밥에 배합초를 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "원래 식성대로?",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "크래미는 찢고 양파는 채썰어 b)에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "달걀은 풀어 c)를 섞어 지단을 부쳐 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "오이·당근 : 채썬다 — 얇게",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "4등분·돌려까기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "스팸 : 굵게 채썰어 끓는물에 데친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "날치알 : 오렌지쥬스에 담갔다 사용",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "김·깻잎에 밥과 준비한 재료를 올려 와사비간장과 함께 먹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/temaki-sushi.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/temaki-sushi.jpg"
};
  var DOC_DEMIGLACE_MOKSAL_STEAK = {
  "v": 1,
  "title": "데미글라스 소스의 목살 스테이크",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 목살 600~700g — 1cm 두께",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 향신즙 5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 과일즙",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "로즈마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 밀가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 버터",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 파인애플 3~4쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "달걀 후라이",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "버터 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마늘 5쪽",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "양파 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "데미글라스소스 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "케첩 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레드와인 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 청주",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다마리간장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 150cc",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 물",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "소금",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "편썰기 (후에)",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "목살은 a)를 뿌려 1시간 이상 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "칼집 넣기 / 전날 미리 해도 OK",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "(— 냉장보관)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 밀가루를 묻혀 팬에 버터를 두르고 중불에 서서히 익힌다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비 — 버터 — 채썬 양파를 갈색이 나도록 볶은 후 마늘 볶고 나머지 소스 재료 넣고 끓여 소스를 만든다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살짝 조린다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "소금·후추로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "파인애플을 팬에 살짝 굽고 달걀 후라이를 만들어 구운고기와 함께 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "함박스테이크·돈까스·오므라이스에 곁들여도 좋다!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/demiglace-moksal-steak.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/demiglace-moksal-steak.jpg"
};
  var DOC_DORAJI_OJINGEOCHAE_MUCHIM = {
  "v": 1,
  "title": "도라지 오징어채 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 도라지 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 더덕",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 설탕 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 오징어채 80g — 국산",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "절임액",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마요네즈 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "도라지 : 먹기 좋게 가늘게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "최대한 가늘게",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 절임액에 20분 절인후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "그대로 수분을 꼭 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "진미채와 함께 양념장을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "먹기 좋게 함께 cut",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "조물조물 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/doraji-ojingeochae-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/doraji-ojingeochae-muchim.jpg"
};
  var DOC_DOENJANG_KALGUKSU = {
  "v": 1,
  "title": "된장 칼국수",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 칼국수 2mm 320g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 통마늘 ½양 (슬라이스)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "— 포도씨오일 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. (양) 배추 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "시원한 맛↑ / 2가지 다 사용해도 OK (중간맛을 위해)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "표고버섯 60g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 느타리 — 손으로 찢어",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "차돌박이 (불고기감) 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "고소한 맛↑",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다시마 우린물 2ℓ",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다담된장 5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "나가사키 짬뽕스프 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 미나리 60g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "숙주 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청·홍고추 1개씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "c) 다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진생강 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "d) 된장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "짬뽕스프 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "e) 대파 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "8~90% → 마지막 간하기",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "칼국수 : 찬물에 미리 30분정도 불려두기 — 부드러우면서도 심지가 남아있는 정도로!",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "달궈진 냄비에 오일 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "최대한 약불",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 마늘 볶아 향이 올라오면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "배추 — 표고버섯 — 차돌박이",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "노란 부분만 사용",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "순서로 넣어 볶기 (기름을 조금 사용하고 볶음을 해줌)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "배추가 50% 익으면 a)를 넣어주고 부르르 끓어오르면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "불려놓은 칼국수 넣어 주기 (이때부터 순식간에 완성할 것)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "다시 끓어 오르면 b)를 넣어주고 a를 넣어 맛의 포인트 찍고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "6",
        "lead": "",
        "text": "d) 안에서 입맛에 맞게 80~90% 간하기 — 마지막 간한 후 엷썰은 대파 넣고 후추로 마무리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "불순물 제거 방법 — 고기: 불순물 다 걷어낸다 / 해산물: 처음에만 거르고 나중에는 걷어내지 X (아미노산 맛)",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "시원한 국물 (배추국): 맥된장 + 멸치된장 (맥된장?) / 재애(?): 다담된장",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "key point: 잔은 약하게, 간은 나눠서 하기",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/doenjang-kalguksu.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/doenjang-kalguksu.jpg"
};
  var DOC_ARANCINI = {
  "v": 1,
  "title": "아란치니",
  "head": {
    "text": "— 라이스크로켓 (도시락)",
    "color": "pink"
  },
  "nation": "양식",
  "kind": "튀김",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 버터 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이컨 4줄",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "육수 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "물 + 종쿡스프 한알만큼 / 물 + 치킨스톡 ½개",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 밥 400g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "할라피뇨다짐 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "파마산치즈가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "파슬리가루 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 모짜렐라치즈 200~250g (1.5cm 큐브)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "* 밀가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "달걀물 (달걀 3개 + 우유 3T)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "빵가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 토마토소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "올리브오일 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진양파 ½개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "페퍼론치니 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "토마토소스 2.5C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "폴케(?)",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "육수 ½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "물 ½C + 종쿡스프 한알만큼 / 물 + 치킨스톡 ½개",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "설탕 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "바질 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "팬 — 버터 — 양파 — 베이컨 — 육수 넣고 끓이다가 불끄고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "밥·할라피뇨·파마산·파슬리가루를 넣고 고루 섞어 작은 오렌지크기로 빚어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "60g",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "구운데 모짜렐라 치즈를 넣고 밀가루 — 달걀물 — 빵가루 순서로 묻혀",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "170도 기름에 튀긴다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "1번 (20초) 튀기기",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "따뜻한 토마토소스와 함께 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 케찹",
        "noteColor": "green",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "토마토소스 : 냄비에 오일 두르고 마늘·양파·페퍼 순서로 볶다가 토마토소스·육수·설탕·바질 넣고 약불에 30분 끓인다. 소금·후추로 간한다",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/arancini.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/arancini.jpg"
};
  var DOC_JANGAJJI_MUCHIM = {
  "v": 1,
  "title": "장아찌 무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 오복채 장아찌 (시판용) 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 오이 고추 장아찌",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "청양고추 2~3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 고운고춧가루 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물엿 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 (먹을 때)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "장아찌를 그대로 썰어 a)에 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "(도시락) — 공휴일 쌈밥 2-2 쪽에 함께 적힌 레시피",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/jangajji-muchim.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/jangajji-muchim.jpg"
};
  var DOC_CHARDOL_GOGUMA_MISOGUK = {
  "v": 1,
  "title": "차돌 고구마 미소국",
  "nation": "일식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 차돌박이 120g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓는물에 살짝 데쳐서",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "고구마 200~250g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 육수 6C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "표고·다시마",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "미소 3~3.5T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "미소 1½T + 된장 1½T",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "쪽파다짐",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "육수가 끓으면 차돌·고구마를 작게 썰어 넣어 끓이고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 쑥갓·쇠고기·곤약사리 (얇은거)",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "미소를 섞어 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "(도시락) — 장아찌 무침과 같은 2-2 쪽에 함께 적힌 레시피 (사진 없이 스캔에만 있음)",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/chardol-goguma-misoguk.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/chardol-goguma-misoguk.jpg"
};
  var DOC_GOMCHWI_SSAMBAP = {
  "v": 1,
  "title": "곰취 쌈밥",
  "head": {
    "text": "— 도시락",
    "color": "pink"
  },
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 곰취 — 소금 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 밥 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금 두꼬집",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 소고기 (불고기감) 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 데리야끼소스 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "향신즙 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "굴소스 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "4. 장아찌무침",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "곰취 : 끓는물에 소금 약간을 넣고 살짝 데친후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "5초",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "찬물에 헹구어 수분제거",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "살짝 눌러서 짠다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "밥 : a)를 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "곰취는 펴서 연결해서 깔고 위에 밥을 얇게 펴고 → 불고기와 장아찌를 올려 빙빙하게 돌돌 말아 먹기 좋게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "2-2 쪽의 〈장아찌 무침〉·〈차돌 고구마 미소국〉이 이 도시락의 곁들임",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/gomchwi-ssambap.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/gomchwi-ssambap.jpg"
};
  var DOC_MINI_OMURICE = {
  "v": 1,
  "title": "미니 오므라이스",
  "head": {
    "text": "— 도시락",
    "color": "pink"
  },
  "nation": "양식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 밥 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 데미글라스소스 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다마리간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "케첩 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금·후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "당근 40g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이컨 3줄",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 달걀 3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 마요네즈 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "딱딱해지지 않게",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "체에 내린다",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "양파·당근·베이컨 : 작게 썰어 오일을 두르고 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 밥과 a)를 넣고 고루 섞어 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "한입 크기로 뭉친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬에 오일을 살짝 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "코팅용 정도로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "달걀물을 한입크기로 길게 부쳐 뭉친 밥을 올려 돌돌 말아준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/mini-omurice.jpg",
      "credit": "카일 님이 2026-12-23에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/mini-omurice.jpg"
};

  var DOC_DOGANI_SEUJI_GOMTANG = {
  "v": 1,
  "title": "도가니 스지 곰탕",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 도가니·스지 1.2kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "잡뼈 (마구리) 2kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 6ℓ",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "무 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대파 2대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "마늘 10개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강 1통",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통후추 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "인삼 2뿌리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대추 10알",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 청장 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "푹쿡스프(?) 1개(?)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 달걀지단",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "도가니·스지·마구리 : 물에 담가 핏물을 빼고 헹구어 → 물을 붓고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "부르르 끓으면 5분간 더 끓였다가",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "헹구어 지방을 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "손질한 재료와 a)를 모두 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓기 시작하면 2시간 정도 푹 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "고기는 따로 분리해서 먹기 좋게 썰고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "국물을 걸러",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "썰어 둔 도가니와 스지를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ b)로 간해 다시 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "부족한 간은 소금으로 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "그릇에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "달걀지단·송송 썬 파·후추를 뿌려낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dogani-seuji-gomtang.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dogani-seuji-gomtang.jpg"
};
  var DOC_DOTORIMUK_KIMCHI_MUCHIM = {
  "v": 1,
  "title": "도토리묵 김치무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 도토리묵 400~500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "배추김치 200g",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "주먹만",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "오이 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "조미김 2~3장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "무순",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "매실청 1t",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "매실엿(?) 3t",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "식초 1t",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "먹기전에 넣기",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "도토리묵 : 한입 크기로 썰어",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "숟가락 크기로 채썰거나 □ 썰기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 씻지X",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 접시에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 양념장 소스를 바른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "김치: 속을 털어 내고 송송썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 국물을 짜서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 나머지 양념에 버무리고",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "소양념(?)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오이: 채썰고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "김: 부순다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "도토리묵 — 김치무침",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 오이채 — 김 — 무순",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "듬뿍 올린다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "손으로 올려 담는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dotorimuk-kimchi-muchim.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dotorimuk-kimchi-muchim.jpg"
};
  var DOC_DOTORIMUK_NAENGGUK = {
  "v": 1,
  "title": "도토리묵 냉국",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 도토리묵 1모 (400g)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생략 가능",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 배추김치 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 매실청 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통깨 조금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 오이 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "김치 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "부숴서 사용해도 OK!",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "조미김·김밥김",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "실파총 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 육수",
      "labelColor": "red",
      "lines": [
        {
          "text": "멸치 다시마 육수 2½C",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "동치미 육수 1C",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "c) 동치미 냉면육수",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "국간장 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1½T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "육수 : 재료를 모두 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냉장고에 차게 식혀 둔다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "살짝 얼려도 ok!",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "도토리묵 : 길게 채 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a)를 뿌려 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "김치 : 속을 털어내고 송송썰어",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "주먹만",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ b)를 넣고 버무려 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "오이 : 4등분 해서 돌려깎기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "곱게 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "그릇에 도토리묵을 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 김치·오이·실파총·김채를 올려",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "담고, 차가운 육수를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "자작자리로 부어 담는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dotorimuk-naengguk.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dotorimuk-naengguk.jpg"
};
  var DOC_DONKKASEU_KIMCHINABE = {
  "v": 1,
  "title": "돈까스 김치나베",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돈가스 2~3쪽",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "시중에 파는 것 구매 (이마트)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 배추김치 250g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 포도씨유 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 멸치육수 2.5C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 고춧가루 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "4. 양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "스팸 60g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "대파 ½대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "5. 모짜렐라 치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "냄비에 김치와 오일을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "충분히 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 멸치육수와 a)를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "10분 정도 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양파·스팸·대파를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한소끔 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "튀긴 돈까스를 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "가지런히 올리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 위에 치즈를 뿌리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뚜껑을 닫아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "치즈가 녹으면 서빙한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "마늘쫑과 쪽파쫑을 올려도 ok!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/donkkaseu-kimchinabe.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/donkkaseu-kimchinabe.jpg"
};
  var DOC_DWAEJI_GALBI_BIJI_JJIGAE = {
  "v": 1,
  "title": "돼지갈비 비지찌개",
  "nation": "한식",
  "kind": "국·찌개",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 콩 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 돼지 등갈비 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 2ℓ",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "마늘 5쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강 1쪽",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "통후추 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 배추김치 ½포기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "4. 대파 ½대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "홍고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "국간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참치액 1t",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "한라 참치액 프리미엄",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "콩 : 물을 넉넉히 붓고 6~8시간 불린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "돼지갈비 : 한입 크기로 잘라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "흐르는 물에 깨끗이 씻은 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)를 넣고 센불에 삶는다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓기 시작하면 불을 줄이고 50분 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "갈비를 건져내고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "육수는 체에 걸러 받아둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "김치를 송송 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "갈비와 함께 양념에 버무려",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냄비에 넣고 볶는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "받아둔 육수를 붓고 푹 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 먼저 5C 넣고 끓이다 육수양 조절",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "6",
        "lead": "",
        "text": "불린 콩은 껍질을 적당히 제거하고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물 1½C을 믹서기에 넣고 간 다음",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "나머지 ½C를 넣고 갈아준다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냄비에 넣고 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "푹 연고(?)",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "( 비지를 위에 부어 끓이면 눌어붙지X )",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "7",
        "lead": "",
        "text": "어슷썬 대파와 홍고추를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "조금 더 끓이고 소금 간 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "콩이 익을 때까지 절대 젓지X — 콩이 삭는다",
        "color": "pink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "—— 콩이 익으면 저어준다 (비지)",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dwaeji-galbi-biji-jjigae.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dwaeji-galbi-biji-jjigae.jpg"
};
  var DOC_DWAEJI_GOGI_NAENGCHAE_SALAD = {
  "v": 1,
  "title": "돼지고기 냉채 샐러드",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지고기 (목살용) 300g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 소고기",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 향신채",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 샐러드 야채",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 참나물·비타민·루꼴라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "베이비 채소·겨자잎·로메인…",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "만가닥 버섯 조금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생으로",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 백만송이",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "오일 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "돼지목살 : 냄비에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물과 향신채를 넣고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "생강·양파·대파·청주·통후추…",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "돼지고기를 익혀낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양파 : 링썰기 해서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉수에 10~15분 담갔다 물기제거",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "드레싱 일부에 고기를 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "간을 들인다",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "샐러드 야채와 양파에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "남은 드레싱을 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "5",
        "lead": "",
        "text": "접시에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 위에 버섯 약간과 핑크페퍼를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dwaeji-gogi-naengchae-salad.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dwaeji-gogi-naengchae-salad.jpg"
};
  var DOC_DWAEJIMOKSAL_STEAK = {
  "v": 1,
  "title": "돼지목살 스테이크",
  "head": {
    "text": "— 참치 바질 샐러드(?) 곁들이면 ok!",
    "color": "green"
  },
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지목살 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 와인",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "white wine · 매취순",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 생파인애플",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "작은것·링썰기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아스파라거스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 가지·호박·파프리카·버섯…",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "b) 올리브 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 올리브 오일 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "a) 포도씨 오일",
          "color": "green",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진양파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레드페퍼크러시드 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 토마토 소스 5T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "a) 물 3T + 케첩 2T",
          "color": "green",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "핫칠리소스 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다마리간장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "레드와인 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "돼지목살 : 도톰하게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 1시간 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)에 1시간",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 오일 두른 팬에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "앞·뒤로 노릇하게 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "고기 구운 팬에 오일을 살짝 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 파인애플·양파·아스파라거스를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "굽고 소금·후추로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일을 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 마늘·양파·레드페퍼를 볶아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "향이 올라오면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 와인을 넣고 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "와인",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "중약불로 줄여 졸이다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "최대한 약불 — 저어 주면서",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 구운 목살을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "간이 베어도록 좀 더 졸인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 목살과 구운 야채를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "보기 좋게 담아낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dwaejimoksal-steak.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dwaejimoksal-steak.jpg"
};
  var DOC_DWAEJI_TTEOKGALBI = {
  "v": 1,
  "title": "돼지 떡갈비",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 돼지 (목살) 다짐 600g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 목살 300g + 아롱사태 300g",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "떡볶이 떡 10개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "a) 양파 1개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "대파 1대",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "b) 간장 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 2.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생강즙 1T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "a) 생강가루 ½T",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "물엿 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "미림 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "녹말가루 4T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "후추",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "양파 : 다져 오일 두른 팬에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 투명하게 볶아 식힌다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 다진 양파에 소금 약간 넣고",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "10분간 방치후 꼭 짜서",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "사용해도 ok!",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 양파 수분 제거 위해",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "돼지고기와 양념을 모두 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "치댄다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "— 적당히 엉길 정도로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 10개로 분할해",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "안에 떡을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "가래떡 2cm 두께로 썰어도 ok!",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "동글 납작하게 빚는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "팬에 오일을 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 앞뒤로 노릇하게",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "겉면만 구운 후",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 180도 오븐에 20분 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a) 팬에 최대한",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "약불로",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뚜껑 덮어 굽기",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "냉동실 보관시 — 팬에 오일을 두르고 / 앞·뒤로 색이 나게 구운 후 / 팬에 1개씩 포장해 / 지퍼백에 보관후 냉동보관!",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "—— 먹을 때 해동하지 않고 바로 오븐에 굽기",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "도시락이나 밥반찬으로 ok! — 동그랑땡 크기로",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dwaeji-tteokgalbi.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dwaeji-tteokgalbi.jpg"
};
  var DOC_DOENJANG = {
  "v": 1,
  "title": "된장",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 메주가루 1kg",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "장월동(?) 제품 이용 (발효가 잘된 것)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "쌀누룩 1kg",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "이인자 소금 누룩이라는 제품 (인터넷)",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "2. 물 1.5ℓ",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "정제수 사용 (생수)",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 350g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "주원염전(?)",
        "noteColor": "green",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "물과 소금을 섞어 녹인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "굵은소금 : 물에 끓여서 녹인 뒤 식혀서 사용",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 메주가루·쌀누룩을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "고루 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "소독한 용기에 담는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 2~3일에 한번씩 저어준 뒤",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "발효가 잘된다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "(조금은(?) 소독한 장독을 끼고 주물러(?) 한 뒤 실온에 …)",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "실온에 20일 발효 시킨 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉장보관 한다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 비닐 or 다시마 덮은 뒤 소금 뿌려서",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "숙성 될수록 깊은 맛이 난다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "용기 도해 — 된장 담은 통 위에 비닐 or 통다시마 덮고 굵은소금 뿌린 뒤 랩으로 덮어!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/doenjang.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/doenjang.jpg"
};
  var DOC_DOENJANG_SOSE_SAESONGI_CHADOL = {
  "v": 1,
  "title": "된장소스 새송이구이와 차돌야채말이",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 새송이 버섯 3~4개",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "길쭉하고 큰것",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 가지",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "차돌박이 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다마리간장 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "영양부추 한줌",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "5cm 길이",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "사과 ½개",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 배·단감",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 된장소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "미소된장 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "피넛버터 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "연겨자 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "나중에",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "된장소스 : 재료를 렌지에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 살짝 돌려 고루 섞는다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "40초 · 계량으로",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 식혀서 참기름을 섞는다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "새송이 버섯 : 3~4mm 두께로",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "편썰기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "썰어 그릴팬에 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "기름 두르지X",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "소고기 : a)에 10분간 재운 후",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)에 10분간",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "볶는다 — 중불에 볶기(?)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "키친타올에 핏물제거 후",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 구운 고기에 된장소스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "약간을 넣고 버무리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 영양부추와 사과채를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 구운 버섯을 돌려 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 3을 올리고 된장소스를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "가지 — 얇고 길쭉한것 준비 / — 사선으로 얇게 Cut / — 그릴에 구워!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "레시피 2배 — 소스는 동량!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/doenjang-sose-saesongi-chadol.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/doenjang-sose-saesongi-chadol.jpg"
};
  var DOC_DOENJANG_SOSE_YACHAE_MUCHIM = {
  "v": 1,
  "title": "된장소스 야채무침",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 오이 고추 3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "알배추 2~3장",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "줄기만 —— 잎이 들어가면 지저분하다",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마 150g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "산마",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "밤 5개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "slice",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 된장소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "된장 2T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "해찬들 구수한 집된장",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "미소 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "양파다짐 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "견과류 다짐 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "렌지에 1분 30초간 돌린다 — 식혀서 커터기에 순간적으로 3회 다진다!",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "준비한 재료를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 큼직하게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "먹기 전에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 된장소스에 버무려 낸다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "루꼴라 위에 얹어 낸다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "한국식 샐러드 + 사과·배·단감… — 제철과일",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/doenjang-sose-yachae-muchim.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/doenjang-sose-yachae-muchim.jpg"
};
  var DOC_DUREUP_NAENGI_BAP = {
  "v": 1,
  "title": "두릅 냉이밥과 달래 양념장",
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 두릅 1팩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "잎만 사용",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "냉이 (손질양) 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 쌀 3C + 물 3C",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "불리지 않은 쌀 : 물 = 1:1",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 간장 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "들기름 1T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 참기름",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "다시마 10cm",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "A) 달래 30g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "송송썰기",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 ½T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "a) 홍고추 다짐",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "설탕 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "B) 통깨 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "참기름 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "먹기 바로 전에 섞기",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "쌀 : 씻어서 30분 불렸다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "30분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a) 넣고 고슬하게 밥을 짓는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "끓는물에 소금을 넣고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 두릅과 냉이를 살짝 데친 후",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1분 이내로 따로 데친다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냉수에 헹구어",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "냉수에",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물기를 꼭 짜고 송송썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "밥이 지어지면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 두릅과 냉이를 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "그릇에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 달래 양념장을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "봄나물 (머위·취…) + 굴 (제철 해산물)",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "청장 — 국간장 : 멸치액젓 : 참치액젓 = 2 : 1 : 1 (참치액젓 — 한라 프리미엄)",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dureup-naengi-bap.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dureup-naengi-bap.jpg"
};
  var DOC_DUBU_GUI_1 = {
  "v": 1,
  "title": "두부구이 1",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 두부 1모 (부침용) 420g",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "하나로 국산두부",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 소금",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "약간씩",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 녹말가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "밀가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "op+) 베이비 채소·새싹채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "두부 : 수분제거 후 8등분",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "키친타올에",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)를 뿌려둔다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 두부에 b)를 묻혀",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오일 두른 팬에 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "구운 두부를 접시에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "양념장을 뿌리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 베이비 채소를 올린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dubu-gui-1.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dubu-gui-1.jpg"
};
  var DOC_DUBU_GUI_2 = {
  "v": 1,
  "title": "두부구이 2",
  "nation": "한식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 두부 1모 (420g)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 ½t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 녹말가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "밀가루 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 1.5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "물엿 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "통깨 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "두부 : 수분을 제거하고 8등분",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "키친타올에",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)를 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "앞·뒤로 바른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ b)에 두부를 묻혀",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "노릇하게 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "접시에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "양념장을 얹어낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/dubu-gui-2.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dubu-gui-2.jpg"
};
  var DOC_DUBUJEON_SALAD = {
  "v": 1,
  "title": "두부전 샐러드",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 두부 (부침용) 300g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "하나로 콩가정(?) 손두부",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파다짐 ½개",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "표고버섯 2장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 다진파 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "녹말가루 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금·후추·통깨 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 샐러드 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "연근 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "석류알",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진 양파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1.5T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "연겨자 2t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "포도씨유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "두부 : 무거운 것으로 30분 정도",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "눌러 놓았다가 으깨고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 나머지 재료를 넣고 섞은 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "먹기 좋은 크기로 완자를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "만들어 밀가루를 묻혀",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 포도씨유에 지진다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "연근 : 껍질 벗겨 얇게",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "슬라이스 하여",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는물에 식초 약간을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 데친다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "10초",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "설날 남은 동그랑땡으로 활용 — a) 두부 지져서 활용!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dubujeon-salad.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dubujeon-salad.jpg"
};
  var DOC_DUREUP_MUNEO_CHOMUCHIM = {
  "v": 1,
  "title": "두릅 문어 초무침",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 자숙문어 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 오징어·쭈꾸미·관자 — 살짝 데쳐서",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "두릅 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "미나리 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "달래 30g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "생략하고 두릅양 늘려도 OK!",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "오이 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 양념장",
      "labelColor": "red",
      "lines": [
        {
          "text": "고추장 2T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "해찬들",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고춧가루 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "향신즙 ½T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "a) 배즙·양파즙",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "다마리간장 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "유자청 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고배식초 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "참기름 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "나중에",
        "color": "green",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "문어 : 얇게 편 썰어 둔다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "살짝 냉동해서 편썰기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "두릅 : 손질하여",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 소금 살짝 넣고 데쳐",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉수에 헹군다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "먹기 좋게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "미나리·달래 : 다듬어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "4~5cm 길이로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오이 : 반 갈라 어슷썬다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "양념장을 모두 섞어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 문어에 일부 넣어 무치고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "야채를 넣고 버무린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 통깨 넣어 마무리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "양념장은 전날 미리 만들어 숙성!",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "비빔국수에도 ok! — 김치·야채 넣고",
        "color": "pink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "—— 각각의 재료의 맛 중화!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/dureup-muneo-chomuchim.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/dureup-muneo-chomuchim.jpg"
};
  var DOC_DEULKKAE_SOSE_SAEWOO_HAEPARI_NAENGCHAE = {
  "v": 1,
  "title": "들깨소스의 새우해파리 냉채",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 해파리 500g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "식초 5T",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "하인즈",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 새우 12~15마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "코스트코 21~25 size",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 향신채 (대파·생강·통후추…)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 배 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청오이 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "파프리카 (홍) ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 들깨소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "들깨가루 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 5T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "배즙 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "설탕 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "연겨자 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        }
      ],
      "group": {
        "label": "+ 다진마늘 — 해파리 냉채소스",
        "color": "green",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "해파리 : 물에 헹구어 소금기를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "제거하고 80~90도의 따끈한 물을 부어",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 20분 정도 두었다가 헹군다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a)에 재운다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "새우 : 해동후 향신채 넣은 물에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "데친다 (불끄고 뚜껑 덮어 10분 방치)",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "배·파프리카 : 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오이 : 청경(?) 부분만 돌려깎기 해서 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "준비한 재료들을 접시에 보기 좋게 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "소스를 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/deulkkae-sose-saewoo-haepari-naengchae.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deulkkae-sose-saewoo-haepari-naengchae.jpg"
};
  var DOC_DEULKKAE_JEONBOKJUK = {
  "v": 1,
  "title": "들깨 전복죽",
  "head": {
    "text": "— 식사용 2~3인",
    "color": "green"
  },
  "nation": "한식",
  "kind": "밥·죽",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 전복 (중) 2마리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "참기름 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 밥 300g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 찬밥",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "뜨거운 물 2.5C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 들깨가루 5T",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "거피콩",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "물 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 청장 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 약간",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "3. 김가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "쪽파 다짐",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "전복 : 내장은 다지고",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "잘게",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "오래된 내장은 사용하지X",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살은 슬라이스 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "김오른 쩡기는(?) 분",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 10초 데쳐 분리",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 참기름 — 내장 —",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "전복슬라이스 — 밥 순서로",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "참기름에 살짝 볶아 건져내서",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "마지막에 고명으로 올리는게 맛있다!",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "볶다가 뜨거운 물을 붓고 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "밥이 퍼지면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "들깨가루물을 넣고 끓인다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 끓이기 — 오래 끓이면 향이 날아간다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 청장·소금으로 간한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "그릇에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "김가루와 쪽파를 올린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "찹쌀 : 멥쌀 = 1 : 1 — 지게(?) 밥을 한다 / 냉동실에 보관!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/deulkkae-jeonbokjuk.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deulkkae-jeonbokjuk.jpg"
};
  var DOC_DEUNGGALBI_SIRAEGI_JJIM = {
  "v": 1,
  "title": "등갈비 시래기찜",
  "head": {
    "text": "— 워머에 세팅!(?)",
    "color": "green"
  },
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 등갈비 900g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 목살·돼지갈비",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 다마리간장 2½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "향신즙 2T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 양파즙",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "된장 1T",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "해찬들",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진생강 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고추오일 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "2. 시래기 (무청) 800g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 우거지",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "b) 된장 2½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청장 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 멸치육수 5C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "c) 대파 1대",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "송송썰기",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "홍고추 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청양고추 2개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "들깨가루 6T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "등갈비 : 냉수에 담가 핏물을 빼고",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "30분 정도 물 갈아가며",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 양념에 1시간 이상 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "1시간 이상",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "시래기 : 껍질을 벗기고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "10cm 길이로 썰어 b)에 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "냄비에 등갈비와 시래기를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 멸치육수를 붓고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "중·약불에 50분 정도",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뭉근하게 오래",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "푹 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "대파·고추·들깨가루를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "한소끔 끓인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "냉동실 보관시 — 물기가 흠건한(?) 상태로 냉동 / 섬유질이 살아있다",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "고추가루·고춧가루 넣으면 뼈다귀 해장국 (+ 감자)",
        "color": "pink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/deunggalbi-siraegi-jjim.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/deunggalbi-siraegi-jjim.jpg"
};
  var DOC_TTALGI_BANANA_JYUSEU = {
  "v": 1,
  "title": "딸기 바나나 쥬스",
  "nation": "기타",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 딸기 (냉동) 200g",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "홈플러스 구매",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 큰것: 10개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "작은것: 15개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "바나나 1개",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "스위티오 大",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "물 1C",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 우유·탄산수",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "아가베 시럽 2T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 꿀 2½T",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "모든 재료를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 믹서기에 넣고 간다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "당도에 따라 조절",
        "color": "pink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ttalgi-banana-jyuseu.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-banana-jyuseu.jpg"
};
  var DOC_TTALGI_BROCCOLI_SALAD = {
  "v": 1,
  "title": "딸기 브로콜리 샐러드",
  "head": {
    "text": "— 비트채 장식!",
    "color": "green"
  },
  "nation": "양식",
  "kind": "밑반찬",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 딸기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "브로콜리 1통",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양상추·베이비 채소",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "견과류 (슬라이스 아몬드…) 조금",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "땅콩·호두·잣…",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "발사믹 크림",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "딸기 150g",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "a) 키위·망고",
          "noteColor": "green",
          "group": false
        },
        {
          "text": "플레인 요거트 1통",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "소와나무",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "마요네즈 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "씨겨자 1T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "홀그레인 머스타드",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 1½T",
          "color": "ink",
          "underline": "pink",
          "pu": null,
          "pu2": null,
          "note": "하인즈",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 약간",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "딸기 : 씻어 반 자른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "브로콜리 : 한입씩 떼어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 끓는물에 소금 약간을 넣고 데쳐",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "20초 정도",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냉수에 헹군다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "드레싱 재료를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "믹서에 갈아 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 샐러드 재료를 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 위에 발사믹 크림을",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살짝 뿌리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 드레싱을 곁들인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "견과류 — 마른팬에 볶거나(약불) / — 렌지에 1분 30초 돌려 사용!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "딸기 당도에 따라 설탕과 식초양 조절!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ttalgi-broccoli-salad.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-broccoli-salad.jpg"
};
  var DOC_TTALGI_SYAMPEIN_SEOBET = {
  "v": 1,
  "title": "딸기 샴페인 서벳",
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 딸기 200g (냉동딸기)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 망고",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "루비 자몽쥬스 200ml",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "샴페인 250ml",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "설탕시럽 200ml",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓여서 식혀 사용",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— a) 아가베시럽·꿀",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 블루베리",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "장식용",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "산딸기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "민트잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "딸기·자몽쥬스·샴페인·시럽을",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "모두 믹서기에 갈고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 냉동실에 4시간 정도 얼린다",
        "color": "ink",
        "underline": "green",
        "pu": {
          "text": "4시간 정도",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "꺼내어 포크로 긁어준다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "꺼내어",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 3~4번 반복",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 밀푀유(?) 까지 긁어 준 다음",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉동실에 2~3시간 얼렸다",
        "color": "green",
        "underline": "none",
        "pu": {
          "text": "2~3시간",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "꺼내어 긁어주기를 3~4번",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "반복한다",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "볼에 서벳을 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "베리류와 민트잎을 장식한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/ttalgi-syampein-seobet.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-syampein-seobet.jpg"
};
  var DOC_TTALGI_SAENDEUWICHI = {
  "v": 1,
  "title": "딸기 샌드위치",
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 사각식빵",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "딸기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 생크림 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 15g",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "생크림양의 10% 넣기",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "바닐라엑 ⅓t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "a) 럼레진·브랜디·브랜드·뱅얼뚜르(?)",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "휘핑한다",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 커스터드크림",
      "labelColor": "red",
      "lines": [
        {
          "text": "달걀노른자 2개",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "우유 250cc",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 15g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "바닐라엑 ⅓t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "밀가루 20g",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "미리 체에 내려서 섞기",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "휘핑한 생크림과 식힌 커스터드 크림을",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "최강지(?)",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "살살 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "식빵 가장자리를 잘라내고 1을 펴 바른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 딸기를 올리고 — 9개 정도",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "9개 정도",
          "color": "pink"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "다시 크림을 발라 식빵을 덮은 뒤",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "랩에 싸서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉장고에 1시간 두었다가 자른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "커스터드크림: 모두 거품기로 섞어 체에 내린다 / 약불에 올려 저어가며 끓인 뒤 식힌다 — 걸쭉해질 때까지 / * 계속 저어서 식힌 다음 렌지에 섞는다(?)",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "간단 — 식빵 그득뿐(?) 해서 생크림+커스터드 크림 짜주머니에 넣어 짜고 딸기 올림 —— 크래커 위에 올려도 ok!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "사각링이나 무스링에",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ttalgi-saendeuwichi.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-saendeuwichi.jpg"
};
  var DOC_TTALGI_PIJA = {
  "v": 1,
  "title": "딸기 피자",
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 냉동 파이지 (또띠아 등)",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 냉동피자도우 / 10인치",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 스퀘어 파이지 (서울식품 구매)",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 바질 페스토 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "씨겨자 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "3. 딸기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대추 토마토",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "4등분",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후레쉬 모짜렐라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "루꼴라",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 베이비 채소",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "4. 발사믹 크림",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "올리브 오일 (트러플 오일)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "냉동 파이지 : 살짝 녹여",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "차가운 기가 있을때 성형",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "밀대로 얇게 밀어",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "최대한 얇게 밀기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 피게한다(?)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "포크로 구멍 내주기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "200도 예열 오븐에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "7~8분 굽는다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "꺼내어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "바질페스토 — 씨겨자",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 루꼴라 — 딸기 —",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "토마토 — 모짜렐라",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 발사믹크림 — 오일",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "순으로 올린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/ttalgi-pija.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-pija.jpg"
};
  var DOC_TTALGI_JJAEM = {
  "v": 1,
  "title": "딸기잼",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 딸기 1kg",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "MP5에 1.5kg이 적당!",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "설탕 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 레몬즙 2T",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "시판용",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "딸기 : 꼭지 씻어 꼭지를 제거한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "MP5를 230도 예열후",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 딸기 넣고 주걱이나 손으로 으깬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "설탕 넣고 바포가 올리면(?)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 180도에서 30분",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뚜껑 열고 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "거품 걷어낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "레몬즙 넣는다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "식으면 더 되직해진다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "뜨거울 때 소독한 병에 담는다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "잼 상태가 되어 오래 보관할 수 있다",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "냉동보관 가능!",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ttalgi-jjaem.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-jjaem.jpg"
};
  var DOC_TTALGI_CHEONG = {
  "v": 1,
  "title": "딸기청",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 딸기 1kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "유기농 설탕 800g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 설탕 500g — Today",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "3. 레몬즙 5~6T",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "시판용",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "딸기 : 깨끗이 씻어 꼭지를 제거하고",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "믹서에 곱게 간다",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 딸기와 설탕을 넣는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 중약불에 끓인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "부르르 끓으면 레몬즙을 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 거품을 걷어낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "MP5 (샐러드마스터) — 1. MP5에 딸기 1.5kg + 설탕 1.05kg을 넣고 (끓게 간것(?)) → 200도로 설정한다 / 바포 소리가 나면 레몬즙을 넣고 위에 거품을 걷어낸다 / → 뚜껑 닫고 바포 소리가 나고 끓으면 불을 끈다",
        "color": "green",
        "pu": null,
        "pu2": null
      },
      {
        "text": "2. 소독한 병에 담아 냉장보관 한다",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ttalgi-cheong.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ttalgi-cheong.jpg"
};
  var DOC_TTEOKGALBI = {
  "v": 1,
  "title": "떡갈비",
  "nation": "한식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 소고기 600g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "갈비살·채끝·불고기감",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 향신즙 3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "꿀 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 밤 4개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "거리에 다진다(?)",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "대추 4개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "잣 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "c) 다마리간장 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진마늘 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "다진파 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "참기름 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "찹쌀가루 1T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 밀가루",
        "noteColor": "green",
        "group": true
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "소고기 : 핏물제거 하고",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "키친타올에",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "칼로 다진다",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 다진 고기보다 칼로 다진게 더 맛있다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 10분 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)에 10분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "b)를 다져서 1)에 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "b)",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ c)에 버무려 잠시 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "c)에",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "재운 고기를 8~10등분 하여",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "동글 납작하게 빚어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "너무 두껍지 않게 빚는다 — 작아야 된다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 팬을 중불로 하여 앞·뒤로 굽는다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "중불로",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "도구로 눌러내어 접시에 낸다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "4",
        "lead": "",
        "text": "접시에 담고 잣가루를 뿌린다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "크레송으로 장식 — 발사믹 살짝 뿌려냄",
        "color": "green",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/tteokgalbi.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/tteokgalbi.jpg"
};
  var DOC_RABENDEO_SIREOP_GWAIL = {
  "v": 1,
  "title": "라벤더 시럽의 과일",
  "head": {
    "text": "—— 디저트!",
    "color": "green"
  },
  "nation": "양식",
  "kind": "간식·기타",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "수박·키위·메론",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "+ 청포도 / 망고",
        "noteColor": "green",
        "group": true
      },
      {
        "text": "바나나·체리 등",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "* 라벤더 시럽",
        "color": "red",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 물 2C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "설탕 ½C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "b) 라벤더 티백 3개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "레몬 1개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 다른 허브 시럽도 ok!",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "레몬 : 굵은 소금으로 문질러",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "물에 깨끗이 헹군 후",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "끓는물에 세척 후",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "겉질의 노란 부분만 벗기고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "즙도 짜준다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "도마에 레몬 올린후",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "굴려서 즙을 짜면 더 잘 짜진다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "냄비에 물·설탕을 넣고 끓이다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 설탕이 녹으면 불을 끄고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "라벤더 티백·레몬즙·",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "레몬 껍질을 넣고 뚜껑 덮어",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 10분 정도 우려낸다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "10분 정도",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "체에 걸러 냉장고에 차게 둔다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "과일을 먹기 좋게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "라벤더 시럽과 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/rabendeo-sireop-gwail.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/rabendeo-sireop-gwail.jpg"
};
  var DOC_RICEPAPER_MARI_JJIM = {
  "v": 1,
  "title": "라이스페이퍼 말이찜",
  "nation": "중식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 라이스페이퍼 14~15장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "불린 해삼 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 갑오징어·새우",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "돼지고기 100g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "안심·목살·등심 / a) 닭가슴살·소고기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 간장 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 2t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "청주 : 미림 = 1 : 1",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강가루",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "불린표고 2~3장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "죽순 (캔) 50g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "끓는물에 살짝 데치기",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청·홍피망 ½개씩",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "a) 고추·파프리카",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "부추 30g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 물녹말",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 물 1T + 녹말 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "참기름 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "굴소스 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "두반장 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "중국간장 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "설탕 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "조미료 역할",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "하인즈 / 느끼한 맛 ↓",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "고추기름 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진마늘 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "다진생강 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "해삼 : 채썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "돼지고기 : a)에 버무려",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)에",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 10분 정도 재운다",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "10분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 고추기름 (라유) 두르고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "라유",
        "noteColor": "green",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "마늘과 생강을 볶아 향이 나면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 재워 둔 해삼·돼지고기",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "채썬 피망·표고·죽순",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "부추·소스 순으로 볶고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "센불에 재빨리",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 물녹말 섞고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "참기름 넣고 마무리 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "라이스페이퍼를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "찬물에 살짝 담갔다가 건져서",
        "color": "ink",
        "underline": "red",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 위에 볶은 재료를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1½T를 넣고 감싸 말아",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 김 오른 찜기에 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "3분간 찐 다음 꺼낸다",
        "color": "ink",
        "underline": "green",
        "pu": {
          "text": "3분간",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "표고 불리기 — 미지근한 물에 1시간 불린다 / 기둥제거 후 채썬다 / —— 기둥 : 국물 낼 때·된장찌개 이용",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "해삼 불리기 — 미지근한 물에 담가둔다 (넉넉한 물양, 1시간 정도) / —— 중간중간 물을 갈아준다 / —— 부드러워지면 끓는물에 청주 약간 넣고 살짝 데친다 (잡내제거)",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "찜기가 없으면 — 찜솥에 들어 갈 만한 접시에 담고 / 찜솥에 쪄서 바로 상에 낸다",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "팥빵과 곁들여도 ok!",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ricepaper-mari-jjim.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ricepaper-mari-jjim.jpg",
  "scans": [
    "originals/ricepaper-mari-jjim.jpg",
    "originals/ricepaper-mari-jjim-2.jpg"
  ]
};
  var DOC_RACLETTE = {
  "v": 1,
  "title": "라클렛 (Raclette)",
  "head": {
    "text": "— 스위스 가정요리!",
    "color": "green"
  },
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 라클렛 그릴",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "라클렛 치즈",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "딜리 머스타드",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 소고기 (구이용)",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "등심·갈비살·부채살…",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "단호박 —— 얇게 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "애호박",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "링썰기",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "양파",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "가지",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "미리 썰어 놓으면 갈변",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "감자",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 고구마",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "새송이 버섯",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "팽이 베이컨 말이",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소시지 —— 길이로 2~4등분",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "존슨빌·에센벨등(?)",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "파프리카 —— 한입 크기로 큼직하게 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "배추 김치 등",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 미니 양배추",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 가래떡·떡볶이 떡",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "감자 : 두껍게 썰어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 소금물에 반 정도 익힌다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "새송이 : 길이로 4등분 후",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "슬라이스 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "배추김치 : 물에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "가볍게 흔들어 쭉 짠다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "접시에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "준비한 재료들을 담아 낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "그릴에 재료를 올려 익히고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 치즈가 녹으면 싸 먹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/raclette.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/raclette.jpg"
};
  var DOC_LEMON_CHICKEN = {
  "v": 1,
  "title": "레몬치킨",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 닭날개 500g",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "윗날개 — 20개 내외",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "a) 청주 1T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "생강즙 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 1t",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "후추",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 녹말 2~3T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "100% 감자전분",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 레몬 슬라이스",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "point!",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "파슬리찹",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 소스",
      "labelColor": "red",
      "lines": [
        {
          "text": "다마리간장 1½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "청주 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 2T",
          "color": "ink",
          "underline": "green",
          "pu": null,
          "pu2": null,
          "note": "a) 아가베",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "닭날개 : 깨끗이 씻어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)에 30분 재웠다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)에 30분",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "전날 미리 재워도 ok!",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "체에 물기를 제거하고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 녹말을 묻혀 잠시 두었다가",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "기름에 2번 튀긴다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "170도",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "1번 : 튀기기 — 식힌다",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "2번 : 먹기 전에 튀긴다",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 소스를 넣고 바글바글 끓으면",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 튀긴 닭을 넣고 수분없이 졸인다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "뒤적여 가며",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "접시에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 닭과 레몬슬라이스를 켜켜이 담고",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 다진 파슬리를 뿌려낸다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/lemon-chicken.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/lemon-chicken.jpg"
};
  var DOC_RICOTTA_CHIJEU_SALAD = {
  "v": 1,
  "title": "리코타 치즈 샐러드",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 리코타 치즈 1C",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "방울토마토 150g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "청포도 10알",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "크렌베리 2T",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 건포도",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "블랙 올리브 8개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아보카도 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "다진양파 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "화이트 와인 비네거 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "홀소(?) 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "오일 3T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "— 리코타치즈 —",
          "color": "red",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "우유 500ml",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "생크림 250ml",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "식초 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "냉장고에서 1주일 보관 가능!",
          "noteColor": "green",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "방울토마토 : 2등분 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "청포도 : 2등분 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "블랙 올리브 : 3등분",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "아보카도 : 깍둑썰기 한다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "버무리기 전에 썰기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 미리 썰어 놓으면 갈변한다",
        "color": "pink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "손질해 놓은 각각의 재료를",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 볼에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "드레싱에 버무리고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "리코타치즈를 넣고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "맨 나중에 넣기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 살살 버무린다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "대충 섞기",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "빵과 함께 곁들인다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "치아바타·포카치아",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": [
      {
        "text": "리코타치즈 : 일반 샐러드 위에 큼직큼직 올리거나 까나페 위에 올려도 ok!",
        "color": "ink",
        "pu": null,
        "pu2": null
      },
      {
        "text": "리코타치즈 만들기 — 냄비에 우유·생크림을 넣고 → 불을 켜고 끓으려고 하면 식초와 소금을 넣고 → 중·약불에 5분 정도 끓인후 멍울이 생기도록 그대로 둔다 → 면보에 받쳐 4시간 정도 수분을 빼서 (체에 면보 깔고) 치즈를 완성",
        "color": "ink",
        "pu": null,
        "pu2": null
      }
    ]
  },
  "samples": [
    {
      "src": "photos/ricotta-chijeu-salad.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ricotta-chijeu-salad.jpg"
};
  var DOC_RUGOLLA_SALAD_WITH_TORTILLA = {
  "v": 1,
  "title": "루꼴라 샐러드 with 또띠아",
  "nation": "양식",
  "kind": "메인요리",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 또띠아 (10인치)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "—— 고추기름",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "2. 루꼴라",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 베이비 채소·어린시금치",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "베이컨 2~3장",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "참치 (캔)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "아보카도",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "방울 토마토 (4등분)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "있는 과일 이용 바나나…",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 대추 토마토",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "그뤼에르·파마잔 치즈",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 리코타·까망베르·브리치즈…",
        "noteColor": "green",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": true,
      "label": "* 드레싱",
      "labelColor": "red",
      "lines": [
        {
          "text": "발사믹 식초 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "꿀 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "씨겨자 1t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "소금 ½t",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        },
        {
          "text": "올리브유 2T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "a) 올리브 오일 3T / 나중에 섞기",
          "noteColor": "green",
          "group": true
        },
        {
          "text": "트러플 오일 1T",
          "color": "ink",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": true
        },
        {
          "text": "a) 레몬오일·고추기름",
          "color": "green",
          "underline": "none",
          "pu": null,
          "pu2": null,
          "note": "",
          "noteColor": "pink",
          "group": false
        }
      ],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "또띠아 : 마른팬에 살짝 굽는다",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "베이컨 : 구워 작게 자른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "참치 : 수분제거",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "아보카도 : 0.8cm 큼직로 썬다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 안익은건 얇게 편썰기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "앞·뒤로 구운 또띠아에",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 고추기름을 얇게 펴 바른다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "3",
        "lead": "",
        "text": "위에 루꼴라 — 베이컨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "— 참치 — 아보카도 —",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "토마토 — 드레싱 2T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 치즈 2가지 뿌린다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "갈아서",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/rugolla-salad-with-tortilla.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/rugolla-salad-with-tortilla.jpg"
};
  var DOC_MA_GAMJAJEON = {
  "v": 1,
  "title": "마 감자전",
  "nation": "한식",
  "kind": "전·부침",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 감자 300g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "마 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "양파 ½개",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 참기름 ½T",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "소금 ⅔t(?)",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 부침가루 ½C",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "a) 튀김가루",
        "noteColor": "green",
        "group": false
      },
      {
        "text": "* 고명용",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "홍고추링",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "쑥갓잎",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "감자·마 : 껍질을 벗겨",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 양파와 함께 커터기에 갈아",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "대충갈기",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "a) 얇게 채썬다",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a)를 섞어 10분쯤 두었다가",
        "color": "ink",
        "underline": "none",
        "pu": {
          "text": "a)를 섞어 10분쯤",
          "color": "red"
        },
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "부침가루를 섞는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "팬에 포도씨유와 참기름을",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "섞어 두르고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ 한수저씩 떠서",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "위에 홍고추링이나 쑥갓잎을 얹어",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "노릇하게 부친다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/ma-gamjajeon.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/ma-gamjajeon.jpg"
};
  var DOC_MANEUL_GOCHUJANG = {
  "v": 1,
  "title": "마늘 고추장",
  "nation": "한식",
  "kind": "양념·소스",
  "by": "헵번",
  "leaf": true,
  "ingredients": {
    "label": "재료",
    "items": [
      {
        "text": "1. 물 1ℓ",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "소금 200g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "5년이상 간수뺀 것",
        "noteColor": "pink",
        "group": false
      },
      {
        "text": "a) 마늘 1.2kg",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "조청 1.2kg",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "엿인쌀조청(?)",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "메주가루 250g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "고춧가루 (일반) 600g",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "청주 (소주) 100cc",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "처음처럼 (청록색)",
        "noteColor": "pink",
        "group": true
      },
      {
        "text": "—— 마늘 : 주석(주서기)에서 갈아서 사용",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "group": false
      }
    ],
    "group": {
      "label": "",
      "color": "pink",
      "lineColor": "purple"
    },
    "box": {
      "show": false,
      "label": "* 양념",
      "labelColor": "red",
      "lines": [],
      "group": {
        "label": "",
        "color": "pink",
        "lineColor": "purple"
      }
    }
  },
  "steps": {
    "label": "만들기",
    "items": [
      {
        "no": "1",
        "lead": "",
        "text": "물과 소금을 저어가며 녹인다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "→ a) 넣고 고루 풀어준다",
        "color": "ink",
        "underline": "pink",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "거품기로 섞는다. 손 X",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "2",
        "lead": "",
        "text": "소독한 용기에 담고",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "청주나 소주로 — 스프레이를 이용",
        "color": "pink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "실온에 2~3주 숙성 후",
        "color": "ink",
        "underline": "green",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "냉장보관 한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "( 날씨가 더울땐 냉장고에서 숙성한다 )",
        "color": "green",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 재료볶음·약고추장 나물무침에 사용한다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      },
      {
        "no": "",
        "lead": "",
        "text": "—— 100일 후에 먹는다",
        "color": "ink",
        "underline": "none",
        "pu": null,
        "pu2": null,
        "note": "",
        "noteColor": "pink",
        "bubble": ""
      }
    ],
    "tips": []
  },
  "samples": [
    {
      "src": "photos/maneul-gochujang.jpg",
      "credit": "카일 님이 2026-12-25에 보낸 완성 사진",
      "source": ""
    }
  ],
  "originalScan": "originals/maneul-gochujang.jpg"
};

  var SEED_ID = "hwangtae-jangajji";
  var DAMARI_ID = "damari-ganjang";
  var YUKJEON_ID = "yukjeon";
  var SEEDS = [
    { id: "hwangtae-jangajji", doc: HWANGTAE },
    { id: "damari-ganjang", doc: DAMARI },
    { id: "yukjeon", doc: YUKJEON },
    { id: "gimbap-bap", doc: GIMBAP_BAP },
    { id: "gaji-denbura", doc: GAJI_DENBURA },
    { id: "gaji-oven", doc: GAJI_OVEN },
    { id: "yaksik", doc: YAKSIK },
    { id: "beef-steak-ganjang", doc: BEEF_STEAK },
    { id: "galic-steak", doc: GALIC_STEAK },
    { id: "mneul-chip", doc: GARLIC_CHIP },
    { id: "steak", doc: STEAK },
    { id: "yachae-gui", doc: YACHAE_GUI },
    { id: "galic-seafood", doc: GARLIC_SEAFOOD },
    { id: "galbitang", doc: GALBITANG },
    { id: "galbitang-2", doc: GALBITANG_2 },
    { id: "gambas", doc: GAMBAS },
    { id: "strachiatella", doc: STRACCHIATELLA },
    { id: "myeolchi-mareul-bokkeum", doc: MYEOLCHI_MAREUL },
    { id: "minari-gomtang-topping", doc: MINARI_TOPPING },
    { id: "potato-salad", doc: POTATO_SALAD },
    { id: "gamja-chae-jeon", doc: GAMJA_CHAE_JEON },
    { id: "gamja-tang", doc: GAMJA_TANG },
    { id: "gang-doenjang", doc: GANG_DOENJANG },
    { id: "gaeseong-jangtteok", doc: GAESEONG_JANGTTEOK },
    { id: "dureup-saewoo-salad", doc: DUREUP_SAEWOO_SALAD },
    { id: "gyeongwa-ssamjang", doc: GYEONGWA_SSAMJANG },
    { id: "goguma-yeongyang-bap", doc: GOGUMA_YEONGYANG_BAP },
    { id: "gochu-doenjang-muchim", doc: GOCHU_DOENJANG_MUCHIM },
    { id: "gouda-apple-baguette", doc: GOUDA_APPLE_BAGUETTE },
    { id: "gogi-buchu-mandu", doc: GOGI_BUCHU_MANDU },
    { id: "gogi-bibim-guksu", doc: GOGI_BIBIM_GUKSU },
    { id: "scallop-salad", doc: SCALLOP_SALAD },
    { id: "fruit-chutney-bruschetta", doc: FRUIT_CHUTNEY_BRUSCHETTA },
    { id: "fruit-chicken-salad", doc: FRUIT_CHICKEN_SALAD },
    { id: "scallop-orange-salad", doc: SCALLOP_ORANGE_SALAD },
    { id: "gwangneung-dwaeji-bulgogi", doc: GWANGNEUNG_DWAEJI_BULGOGI },
    { id: "gwang-eo-salad", doc: GWANG_EO_SALAD },
    { id: "grilled-veg-caprese", doc: GRILLED_VEG_CAPRESE },
    { id: "gukmul-tteokbokki", doc: GUKMUL_TTEOKBOKKI },
    { id: "gukmul-cheese-tteokbokki", doc: GUKMUL_CHEESE_TTEOKBOKKI },
    { id: "gul-baechu-bap", doc: GUL_BAECHU_BAP },
    { id: "gulbi-gosari-jorim", doc: GULBI_GOSARI_JORIM },
    { id: "gyugatsu", doc: DOC_GYUGATSU },
    { id: "gyul-jjam", doc: DOC_GYUL_JJAM },
    { id: "kkodeul-musaengchae", doc: DOC_KKODEUL_MUSAENGCHAE },
    { id: "greenbean-bokkeum", doc: DOC_GREENBEAN_BOKKEUM },
    { id: "kimchi-bokkeumbap", doc: DOC_KIMCHI_BOKKEUMBAP },
    { id: "kimchi-gimbap-teriyaki", doc: DOC_KIMCHI_GIMBAP_TERIYAKI },
    { id: "kimchi-gimbap-jeoyeom", doc: DOC_KIMCHI_GIMBAP_JEOYEOM },
    { id: "kimchi-milssam-dwaeji", doc: DOC_KIMCHI_MILSSAM_DWAEJI },
    { id: "kimchi-kongnamul-bap", doc: DOC_KIMCHI_KONGNAMUL_BAP },
    { id: "calamari-twigim", doc: DOC_CALAMARI_TWIGIM },
    { id: "kkaesose-yongeun-muchim", doc: DOC_KKAESOSE_YONGEUN_MUCHIM },
    { id: "kkaennip-jjim", doc: DOC_KKAENNIP_JJIM },
    { id: "kkotge-jorim", doc: DOC_KKOTGE_JORIM },
    { id: "kkotge-jjim", doc: DOC_KKOTGE_JJIM },
    { id: "kkotge-tang", doc: DOC_KKOTGE_TANG },
    { id: "kkul-dak", doc: DOC_KKUL_DAK },
    { id: "namul-yangnyeom-gongsik", doc: DOC_NAMUL_YANGNYEOM_GONGSIK },
    { id: "nakji-bokkeum-somyeon", doc: DOC_NAKJI_BOKKEUM_SOMYEON },
    { id: "nakji-samgyeopsal-chomuchim", doc: DOC_NAKJI_SAMGYEOPSAL_CHOMUCHIM },
    { id: "nalchial-mari-gimbap", doc: DOC_NALCHIAL_MARI_GIMBAP },
    { id: "naeng-momil", doc: DOC_NAENG_MOMIL },
    { id: "naeng-japchae", doc: DOC_NAENG_JAPCHAE },
    { id: "guljeon", doc: DOC_GULJEON },
    { id: "gupne-chicken", doc: DOC_GUPNE_CHICKEN },
    { id: "gungjung-bibim-somyeon", doc: DOC_GUNGJUNG_BIBIM_SOMYEON },
    { id: "nogak-muchim", doc: DOC_NOGAK_MUCHIM },
    { id: "nokdu-jeon", doc: DOC_NOKDU_JEON },
    { id: "danmuji-muchim", doc: DOC_DANMUJI_MUCHIM },
    { id: "danhobak-goguma-salad", doc: DOC_DANHOBAK_GOGUMA_SALAD },
    { id: "danhobak-sagwa-soup", doc: DOC_DANHOBAK_SAGWA_SOUP },
    { id: "danhobak-sikhye", doc: DOC_DANHOBAK_SIKHYE },
    { id: "dalgyal-mari", doc: DOC_DALGYAL_MARI },
    { id: "dalgyal-bacon-gamja", doc: DOC_DALGYAL_BACON_GAMJA },
    { id: "dalgyal-haem-bokkeumbap", doc: DOC_DALGYAL_HAEM_BOKKEUMBAP },
    { id: "dakgangjeong", doc: DOC_DAKGANGJEONG },
    { id: "dakgogi-yeongyangbap", doc: DOC_DAKGOGI_YEONGYANGBAP },
    { id: "dakgogi-chijeu-springroll", doc: DOC_DAKGOGI_CHIJEU_SPRINGROLL },
    { id: "dakkkochi", doc: DOC_DAKKKOCHI },
    { id: "daknalgae-twigim", doc: DOC_DAKNALGAE_TWIGIM },
    { id: "dakbong-jorim", doc: DOC_DAKBONG_JORIM },
    { id: "dakbulgogi-yachae-muchim", doc: DOC_DAKBULGOGI_YACHAE_MUCHIM },
    { id: "dakhanmari-guksu-jeongol", doc: DOC_DAKHANMARI_GUKSU_JEONGOL },
    { id: "daejeo-tomato-marinate", doc: DOC_DAEJEO_TOMATO_MARINATE },
    { id: "daechu-jat-dakgangjeong", doc: DOC_DAECHU_JAT_DAKGANGJEONG },
    { id: "deodeok-gochujang-gui", doc: DOC_DEODEOK_GOCHUJANG_GUI },
    { id: "deodeok-gochujang-yangnyeom-muchim", doc: DOC_DEODEOK_GOCHUJANG_YANGNYEOM_MUCHIM },
    { id: "deodeok-heugimja-dressing-salad", doc: DOC_DEODEOK_HEUGIMJA_DRESSING_SALAD },
    { id: "deodeok-muchim", doc: DOC_DEODEOK_MUCHIM },
    { id: "temaki-sushi", doc: DOC_TEMAKI_SUSHI },
    { id: "demiglace-moksal-steak", doc: DOC_DEMIGLACE_MOKSAL_STEAK },
    { id: "doraji-ojingeochae-muchim", doc: DOC_DORAJI_OJINGEOCHAE_MUCHIM },
    { id: "doenjang-kalguksu", doc: DOC_DOENJANG_KALGUKSU },
    { id: "arancini", doc: DOC_ARANCINI },
    { id: "jangajji-muchim", doc: DOC_JANGAJJI_MUCHIM },
    { id: "chardol-goguma-misoguk", doc: DOC_CHARDOL_GOGUMA_MISOGUK },
    { id: "gomchwi-ssambap", doc: DOC_GOMCHWI_SSAMBAP },
    { id: "mini-omurice", doc: DOC_MINI_OMURICE },
    { id: "dogani-seuji-gomtang", doc: DOC_DOGANI_SEUJI_GOMTANG },
    { id: "dotorimuk-kimchi-muchim", doc: DOC_DOTORIMUK_KIMCHI_MUCHIM },
    { id: "dotorimuk-naengguk", doc: DOC_DOTORIMUK_NAENGGUK },
    { id: "donkkaseu-kimchinabe", doc: DOC_DONKKASEU_KIMCHINABE },
    { id: "dwaeji-galbi-biji-jjigae", doc: DOC_DWAEJI_GALBI_BIJI_JJIGAE },
    { id: "dwaeji-gogi-naengchae-salad", doc: DOC_DWAEJI_GOGI_NAENGCHAE_SALAD },
    { id: "dwaejimoksal-steak", doc: DOC_DWAEJIMOKSAL_STEAK },
    { id: "dwaeji-tteokgalbi", doc: DOC_DWAEJI_TTEOKGALBI },
    { id: "doenjang", doc: DOC_DOENJANG },
    { id: "doenjang-sose-saesongi-chadol", doc: DOC_DOENJANG_SOSE_SAESONGI_CHADOL },
    { id: "doenjang-sose-yachae-muchim", doc: DOC_DOENJANG_SOSE_YACHAE_MUCHIM },
    { id: "dureup-naengi-bap", doc: DOC_DUREUP_NAENGI_BAP },
    { id: "dubu-gui-1", doc: DOC_DUBU_GUI_1 },
    { id: "dubu-gui-2", doc: DOC_DUBU_GUI_2 },
    { id: "dubujeon-salad", doc: DOC_DUBUJEON_SALAD },
    { id: "dureup-muneo-chomuchim", doc: DOC_DUREUP_MUNEO_CHOMUCHIM },
    { id: "deulkkae-sose-saewoo-haepari-naengchae", doc: DOC_DEULKKAE_SOSE_SAEWOO_HAEPARI_NAENGCHAE },
    { id: "deulkkae-jeonbokjuk", doc: DOC_DEULKKAE_JEONBOKJUK },
    { id: "deunggalbi-siraegi-jjim", doc: DOC_DEUNGGALBI_SIRAEGI_JJIM },
    { id: "ttalgi-banana-jyuseu", doc: DOC_TTALGI_BANANA_JYUSEU },
    { id: "ttalgi-broccoli-salad", doc: DOC_TTALGI_BROCCOLI_SALAD },
    { id: "ttalgi-syampein-seobet", doc: DOC_TTALGI_SYAMPEIN_SEOBET },
    { id: "ttalgi-saendeuwichi", doc: DOC_TTALGI_SAENDEUWICHI },
    { id: "ttalgi-pija", doc: DOC_TTALGI_PIJA },
    { id: "ttalgi-jjaem", doc: DOC_TTALGI_JJAEM },
    { id: "ttalgi-cheong", doc: DOC_TTALGI_CHEONG },
    { id: "tteokgalbi", doc: DOC_TTEOKGALBI },
    { id: "rabendeo-sireop-gwail", doc: DOC_RABENDEO_SIREOP_GWAIL },
    { id: "ricepaper-mari-jjim", doc: DOC_RICEPAPER_MARI_JJIM },
    { id: "raclette", doc: DOC_RACLETTE },
    { id: "lemon-chicken", doc: DOC_LEMON_CHICKEN },
    { id: "ricotta-chijeu-salad", doc: DOC_RICOTTA_CHIJEU_SALAD },
    { id: "rugolla-salad-with-tortilla", doc: DOC_RUGOLLA_SALAD_WITH_TORTILLA },
    { id: "ma-gamjajeon", doc: DOC_MA_GAMJAJEON },
    { id: "maneul-gochujang", doc: DOC_MANEUL_GOCHUJANG }
  ];
  /* 기존 9건은 참고 사진을 4~5장으로 줄인다 (사용자가 찍은 실제 사진은 맨 앞 그대로) */
  SEEDS.forEach(function (s) { trimSamples(s.id, s.doc); });
  /* 사진을 4~5장으로 줄인 결과 — Firebase 쪽 기존 문서에도 같은 목록을 반영할 때 쓴다 */
  var SAMPLE_Q = {};
  SEEDS.forEach(function (s) { SAMPLE_Q[s.id] = (s.doc.samples || []).slice(); });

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
    normDoc: normDoc, matches: matches, sortDocs: sortDocs, plainText: plainText, stripSiot: stripSiot,
    inlineHtml: inlineHtml, lineClass: lineClass, underlineClass: underlineClass,
    groupRuns: groupRuns, fmtTime: fmtTime, histKey: histKey,
    seasonOf: seasonOf, bandOf: bandOf, skyLabel: skyLabel, moodOf: moodOf,
    recommend: recommend, scoreDoc: scoreDoc, hash01: hash01,
    summary: summary, HWANGTAE: HWANGTAE, SEED_ID: SEED_ID,
    DAMARI: DAMARI, DAMARI_ID: DAMARI_ID,
    YUKJEON: YUKJEON, YUKJEON_ID: YUKJEON_ID, SEEDS: SEEDS, SAMPLE_Q: SAMPLE_Q
  };
})();
if (typeof window !== "undefined") window.RC_CORE = RC_CORE;

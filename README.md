# 헵번 레시피 (kyle-recipes)

헵번의 손글씨 레시피를 **원본 서식 그대로** 옮겨 모으는 집안 레시피 보물함입니다.
첫 시범판은 〈황태 장아찌〉 1건과 웹에서 모은 참고 사진 10장으로 시작했고, 지금은 〈황태 장아찌〉·〈다마리 간장〉·〈육전〉·〈김밥 밥짓기〉·〈가지 덴부라〉·〈가지 오븐구이〉·〈간단 약식〉·〈간장소스 비프스테이크〉·〈갈릭 스테이크〉 9건이 들어 있습니다.

- 앱: <https://kchkim7554-debug.github.io/kyle-recipes/>
- 친구 공유(조회 전용): <https://kchkim7554-debug.github.io/kyle-recipes/?mode=view>

## 화면

- **첫 화면 순서 (v2026.12.07o~)**: 위에서부터 ① 낮게 압축한 초록 헤더 ② 검색창 ③ 나라별·종류별을 합친 **한 줄 필터**(좌우로 밀어 고름) ④ 장수 표시 ⑤ 레시피 목록 ⑥ 🌤️ 오늘의 추천 음식 ⑦ ⭐ 많이 본 즐겨찾기 ⑧ 휴지통·안내문. 레시피를 빨리 찾는 사람을 위해 목록을 먼저 두고, 추천·즐겨찾기 묶음은 목록 아래로 내렸습니다.
- **목록 아래 — 🌤️ 오늘의 추천 음식**: Open-Meteo 실시간 날씨(파주 금촌)와 계절·시간대·종류·키워드·조회수 가중치로 오늘 어울리는 레시피 1~2개를 고르고 추천 이유를 한 줄로 보여줍니다. 날씨를 못 받으면 월·계절 기준으로 대신 고릅니다. 카드 어디를 눌러도 그 레시피로 갑니다.
- **목록 아래 — ⭐ 많이 본 즐겨찾기**: 레시피 상세를 열 때마다 조회수를 올리고(같은 기기·같은 레시피는 30분에 1회), ♥ 하트로 찜한 레시피와 🔥 조회수 상위 레시피를 카드 칩으로 나눠 보여줍니다. 카드·상세의 ♡/♥ 하트로 담고 뺍니다. 하트로 담은 것은 `♥ 내 즐겨찾기`, 조회수 상위는 `🔥 많이 본`으로 나눠 보여줍니다.
- **목록**: 제목·재료 실시간 검색, 나라별(한식/일식/중식/양식/기타)·종류별(장아찌·절임/밑반찬/국·찌개/밥·죽/메인요리/전·부침/튀김/양념·소스/간식·기타) 필터를 한 줄에 모아 좌우 스크롤로 고름, 카드에 `조회 N회` 배지. 카드 어디를 눌러도 상세로 가고, 카드 위 ♡/♥ 하트만 즐겨찾기를 토글합니다.
- **목록 카드 배치 (A/B)**: 기본은 **A안 — 1열 리스트**(왼쪽 92px 정사각 사진 · 오른쪽 제목 한 줄과 메타 · 오른쪽 끝 하트, 재료 미리보기는 감춤). **B안 — 2열 카드 그리드**(사진 위·제목 아래 2줄까지)는 주소에 `?list=b` 를 붙이면 보이고, 기본으로 삼으려면 `index.html` 의 `<body>` 에 `class="list-b"` 를 넣으면 됩니다. CSS만 다르고 마크업·동작은 같습니다.
- **상세**: 원본 스캔의 서식 재현 — 〈 〉 제목, 오른쪽 위 초록 머리글(예: `—— 전라도 지방!`), 나뭇잎 포인트, 초록 밑줄 머리글, 빨간 테두리 양념 박스와 `* 양념`, 초록/분홍 글씨와 밑줄, `방부제 역할`·`200`·육전 `a)` 묶음 같은 ㄷ자 연결선, `생략가능` 분홍 구름 말풍선, 아래 초록 팁(줄마다 색·강조 가능)
- **관련 레시피**: 다른 레시피의 이름이 재료·만들기에 나오면 상세 본문 바로 아래(참고 사진 위)에 `🔗 관련 레시피` 로 이어 줍니다(예: 육전 ↔ 다마리 간장, 황태 장아찌 ↔ 다마리 간장).
- **참고 사진**: `samples/` 갤러리(라이트박스) — 기본은 3장만 보이고 `사진 더 보기 (N장)`으로 펼침 · **원본 스캔**: `originals/` — 카드 폭을 꽉 채운 큰 이미지, 누르면 라이트박스(캡션·조작 안내는 사진 아래 단에 있어 사진을 가리지 않음)
- **대표 사진**: 카일 님이 올린 실제 완성 사진이 있으면 그것을 `samples` 맨 앞에 두어 목록·추천 카드의 대표 사진으로 씁니다(`photos/`). 없으면 웹 참고 사진 1번, 그것도 없으면 손글씨 스캔을 씁니다.
- **편집**(기본 모드): 모든 줄의 글자·글자색(검정/초록/분홍/빨강)·밑줄색(없음/초록/분홍)·부분 밑줄·주석·주석색, 양념 박스 제목, 연결선 라벨, 말풍선, 팁을 직접 고치고 줄을 추가·삭제
- **원본 보관**: Firebase 에 `original`(최초 등록, 화면에서 고치지 않음) / `current`(현재 편집본) / `history`(저장할 때마다 그 전 본)를 나눠 저장. `↺ 원본으로` 1클릭 복원, `🕘 수정 이력`에서 시점별 복원
- **삭제**: 목록에서 빼면 `trash` 로 옮겨 복원 가능(완전 삭제는 따로 확인)
- **PWA**: 홈 화면 설치(`manifest.json` + 아이콘), 새 버전은 `version.json` 차이를 감지해 `지금 업데이트` 배너로만 갱신
- **검색 차단**: `<meta name="robots" content="noindex, nofollow">` + `robots.txt` Disallow

## 저장 위치 (Firebase RTDB · grandfirst-board 프로젝트)

```
/board/recipes_v1_kyle
  schema: 1
  recipes/{id}
    original {doc, at}                    최초 등록 스냅샷 (고치지 않음)
    current  {doc, at, by}                지금 편집본
    history/{h<ms>} {doc, at, savedAt, action}   수정 전 본 / 되돌리기 전 본
    createdAt, updatedAt
    views, lastViewedAt                   상세를 열 때마다 트랜잭션으로 +1
  favorites/{id} {at, by}                 ♥ 하트로 담은 즐겨찾기
  trash/{id} {node, at}                   삭제한 레시피(복원용)
```

- 이 프로젝트의 기존 규칙은 `/board/**` 만 인증 없이 읽고 쓰기를 허용합니다.
  그래서 계획서의 `/recipes_v1_kyle`(루트 바로 아래)은 `Permission denied`(401)여서
  같은 프로젝트의 열린 경로 `/board/recipes_v1_kyle` 을 씁니다.

## 문서 형식 (doc)

```js
{
  v: 1, title: "육전", head: { text: "전라도 지방!", color: "green" },
  nation: "한식", kind: "전·부침", by: "헵번", leaf: true,
  ingredients: {
    label: "재료",
    group: { label: "", color: "pink", lineColor: "purple" },   /* 재료 쪽 ㄷ자 묶음 */
    items: [{ text, color, underline, pu:{text,color}|null, pu2, note, noteColor, group }],
    box: {
      show: true,                    /* false 면 양념 박스를 그리지 않는다 */
      label: "* 양념", labelColor: "red",
      lines: [{ text, color, underline, pu, pu2, note, noteColor, group }],
      group: { label: "방부제 역할", color: "pink", lineColor: "purple" }
    }
  },
  steps: {
    label: "만들기",
    items: [{ no, lead, text, color, underline, pu, pu2, note, noteColor, bubble }],
    tips: [{ text, color, pu, pu2 }]   /* 글자만 쓴 예전 형식도 그대로 읽는다 */
  },
  samples: [{ src, credit, source }],
  originalScan: "originals/yukjeon.jpg"
}
```

`color`: ink | green | pink | red · `underline`: none | green | pink · `pu` = 부분 밑줄(그 글자만) · `pu2` = 두 번째 강조 단어
`head` = 제목 위 오른쪽 초록 한 줄 · `box.show:false` = 원본에 양념 박스가 없을 때

## 파일

| 파일 | 설명 |
| --- | --- |
| index.html | 화면 뼈대 + 스타일(민트 바탕, 손글씨 글꼴) |
| core.js | 분류·정규화·검색·서식 HTML·시드 데이터 (window.RC_CORE) |
| app.js | 목록/상세/편집/이력, Firebase 동기화, 공유 모드 |
| pwa.js · sw.js | 설치·버전 알림, 캐시 없는 서비스 워커 |
| manifest.json · icons/ | PWA 매니페스트와 아이콘(생성: `python3 icons/gen_icons.py`) |
| originals/ | 헵번 손글씨 원본 스캔 |
| photos/ | 카일 님이 올린 실제 완성 사진(대표 사진) |
| samples/ | 참고 사진 10장 (`samples/CREDITS.md` 에 출처) |

## 배포

`main` 브랜치에 push 하면 GitHub Pages(<https://kchkim7554-debug.github.io/kyle-recipes/>)에 바로 반영됩니다.
새 버전을 낼 때는 `index.html` 의 `RC_APP_VERSION`, `sw.js` 의 `VERSION`, `version.json` 세 곳을 같은 값으로 올립니다.

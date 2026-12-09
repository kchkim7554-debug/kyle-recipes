# -*- coding: utf-8 -*-
import json

def L(text, color="ink", underline="none", pu=None, pu2=None, note="", noteColor="pink", group=False):
    d = {"text": text, "color": color, "underline": underline, "pu": pu, "note": note, "noteColor": noteColor, "group": group}
    if pu2: d["pu2"] = pu2
    return d

def S(no, text, color="ink", underline="none", pu=None, pu2=None, note="", noteColor="pink", bubble=""):
    d = {"no": no, "lead": "", "text": text, "color": color, "underline": underline, "pu": pu, "note": note, "noteColor": noteColor, "bubble": bubble}
    if pu2: d["pu2"] = pu2
    return d

def PU(text, color="pink"):
    return {"text": text, "color": color}

def box(label, lines):
    return {"show": True, "label": label, "labelColor": "red", "lines": lines, "group": {"label": "", "color": "pink", "lineColor": "purple"}}

NOBOX = {"show": False, "label": "* 양념", "labelColor": "red", "lines": [], "group": {"label": "", "color": "pink", "lineColor": "purple"}}

def samples(slug, items):
    out = [{"src": "photos/%s.jpg" % slug, "credit": "카일 님이 2026-12-09에 보낸 완성 사진", "source": ""}]
    for i, (rid, title, author) in enumerate(items):
        out.append({"src": "samples/%s-%02d.jpg" % (slug, i),
                    "credit": "만개의레시피 #%s · %s 「%s」" % (rid, author, title),
                    "source": "https://www.10000recipe.com/recipe/%s" % rid})
    return out

D = {}

D["GAMJA_CHAE_JEON"] = {
  "v": 1, "title": "감자채전", "nation": "한식", "kind": "전·부침", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 감자 (껍질 벗긴양) 350g"),
      L("파마산치즈 2T"),
      L("표고즙 2T"),
      L("청고추 1개")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 양념장", [
      L("간장 1T"),
      L("설탕 ½T", pu=PU("설탕 ½T")),
      L("식초", color="pink"),
      L("매실청 ½T"),
      L("청양고추 1개"),
      L("통깨약간")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "감자 : 가늘게 채썰어"),
      S("", "물에 한번 헹군다", pu=PU("물에 한번 헹군다"), note="갈변방지", noteColor="pink"),
      S("", "→ 파마산치즈와 섞은 후"),
      S("", "팬에 오일을 두르고"),
      S("", "중.약불에 노릇하게 지진다"),
      S("", "(처음에 뚜껑 닫고 지지고", color="green"),
      S("", "나중에 뚜껑 열고 지진다 — 바삭)", color="green"),
      S("2", "양념장과 함께 낸다")
    ],
    "tips": []
  },
  "samples": samples("gamja-chae-jeon", [
    ("6871961", "백선생 레시피, 겉은 바삭 속은 쫀득한 감자채전 만들기", "뽕림이"),
    ("6919328", "감자채전", "해피송가네농장"),
    ("6874142", "감자채전 백종원 새둥지 감자채전 감자전 내맘대로 레시피", "로즈의 맛수다"),
    ("6833190", "[감자요리]감자채전 감자전 만드는법", "꽃청춘이주부")
  ]),
  "originalScan": "originals/gamja-chae-jeon.jpg"
}

D["GAMJA_TANG"] = {
  "v": 1, "title": "감자탕", "nation": "한식", "kind": "국·찌개", "by": "헵번", "leaf": True,
  "head": {"text": "여름 보양식 (4人~6人)", "color": "green"},
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 돼지 등뼈 3kg"),
      L("— 대파·생강·월계수잎·통후추"),
      L("+ 소주나 청주", color="green"),
      L("a) 물 6L", pu=PU("a)", "red"), group=True),
      L("된장 3T", group=True),
      L("2. 우거지 800~1kg", pu=PU("우거지", "green"), note="얼갈이·시래기·묵은지", noteColor="green"),
      L("→ 헹구어 염분 제거", color="pink"),
      L("b) 된장 3T", pu=PU("b)", "red"), pu2=PU("된장 3T", "pink"), note="해찬들", noteColor="pink"),
      L("고춧가루 6T", group=True),
      L("청장 5T", group=True),
      L("다진마늘 4T", group=True),
      L("다진 생강 1T", group=True),
      L("후추", group=True),
      L("소금", group=True),
      L("3. 찐 감자 4~5개", pu=PU("찐 감자 4~5개"), note="큰것 2~3개", noteColor="pink"),
      L("→ 통깨 까기", color="pink"),
      L("대파 2대 — 어긋썰기", pu=PU("어긋썰기")),
      L("깻잎 한줌 — 깨숯 사용", note="부드러운 것은 나중에 넣어 대고 생것은 약친다", noteColor="green"),
      L("팽이 버섯"),
      L("4. 콩깨죽"),
      L("c) 물 5C", pu=PU("c)", "red"), group=True),
      L("날콩가루 4T", group=True),
      L("들깨가루 4T", group=True),
      L("→ 재미 걸쭉", color="pink"),
      L("5. 겨자소스 — 간장1T·물1T·식초1½T", pu=PU("1½T"), note="핵인즈", noteColor="pink"),
      L("설탕1t·겨자 ½T")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": NOBOX
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "돼지 등뼈 : 2~3시간 정도"),
      S("", "물을 갈아가며 핏물을 뺀다 ✳", pu=PU("물을 갈아가며 핏물을 뺀다")),
      S("", "→ 냄비에 물을 넉넉히 붓고"),
      S("", "향신채를 넣고 끓으면 ✳", pu=PU("향신채를 넣고 끓으면", "green"), note="고기 냄새 잡아 준다", noteColor="pink"),
      S("", "핏물 뺀 등뼈를 넣고", pu=PU("핏물 뺀 등뼈를 넣고", "green"), note="육즙이 덜 빠져 나간다", noteColor="green"),
      S("", "15분 정도 삶아", pu=PU("15분", "red")),
      S("", "→ 물은 버리고"),
      S("", "뼈를 찬물에 헹군다", pu=PU("뼈를 찬물에 헹군다"), note="핏물 제거", noteColor="pink"),
      S("2", "냄비에 삶은 등뼈와"),
      S("", "물과 된장을 넣고", pu=PU("된장을"), note="냄새 제거", noteColor="pink"),
      S("", "→ 15~30분 정도", pu=PU("15~30분", "red"), note="중불에 끓인다", noteColor="green"),
      S("3", "우거지에 b)를 버무려", pu=PU("b)", "red")),
      S("", "같이 넣고 푹 끓인다", pu=PU("푹 끓인다"), note="40~50분 정도", noteColor="pink"),
      S("", "→ 찐 감자 · 대파 · 깻잎"),
      S("", "콩깨죽을 넣고 더 끓인다"),
      S("", "소금 간한다"),
      S("4", "그릇에 담고"),
      S("", "위에 팽이 버섯과 들깨가루를", pu=PU("팽이 버섯과 들깨가루를", "green")),
      S("", "부려 낸다 + 청양고추·홍고추", pu=PU("+ 청양고추·홍고추", "green"))
    ],
    "tips": [
      {"text": "• 생감자 일 경우 : 우거지 끓일 때 같이 넣기", "color": "green", "pu": None, "pu2": None}
    ]
  },
  "samples": samples("gamja-tang", [
    ("6842008", "감자탕", "꼰닢캔디"),
    ("6848254", "얼갈이배추로 시원한 감자탕끓이기", "심술이네집밥이야기"),
    ("6863372", "묵은지감자탕 맛있게 만들기", "각설탕식구들"),
    ("6873935", "백종원 감자탕 레시피, 생각보다 너무 쉽고 맛있어요", "엘린84")
  ]),
  "originalScan": "originals/gamja-tang.jpg"
}

D["GANG_DOENJANG"] = {
  "v": 1, "title": "강된장", "nation": "한식", "kind": "밑반찬", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 소고기 100g"),
      L("등심·홍두깨 — 기름기 적은 부위", pu=PU("등심·홍두깨", "green"), pu2=PU("기름기 적은 부위")),
      L("a) 청주 1t", pu=PU("a)", "red")),
      L("참기름 1t", group=True),
      L("후추", group=True, note="10분정도 재다", noteColor="pink"),
      L("무 100g"),
      L("양파 ½개", note="깍뚝썰기", noteColor="pink"),
      L("2. 오징어 1마리"),
      L("큰것: 몸통만 / 작은것: 다리채로", color="green"),
      L("애호박 ½개", note="깍뚝썰기", noteColor="pink"),
      L("표고버섯 2장", note="기름제거", noteColor="pink"),
      L("3. 청양고추 2개"),
      L("대파 ½대", note="다짐", noteColor="pink")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 양념", [
      L("멸치육수 1C"),
      L("된장 3T", pu=PU("된장 3T", "green"), note="해찬들 1½T + 청정원장 1½T", noteColor="green"),
      L("고추장 1T"),
      L("콩가루 5T"),
      L("다진마늘 1T"),
      L("멸치가루 1T"),
      L("", note="머리·내장 제거 후", noteColor="green"),
      L("", note="팬지에 1분 30초 돌려 식힌 후 커터기에 갈거나 절구에 빻아 사용", noteColor="green")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "냄비에 재료1과 양념을"),
      S("", "먼저 넣고 끓기 시작하면"),
      S("", "→ 약불로 줄여 10분간 끓인다", pu=PU("약불로 줄여 10분간", "red")),
      S("2", "재료2 넣고"),
      S("", "좀 더 끓이다가", pu=PU("좀 더 끓이다가", "green"), note="5분 정도", noteColor="green"),
      S("", "→ 불을 끄고"),
      S("", "청양고추와 대파를 넣는다")
    ],
    "tips": [
      {"text": "• 보리밥 — 보리알·양배추 쪄서 먹기!", "color": "green", "pu": None, "pu2": None}
    ]
  },
  "samples": samples("gang-doenjang", [
    ("6847029", "짜지않아 더 맛있는 밥도둑 '강된장'", "서재인"),
    ("6832483", "[강된장] 쌈싸먹을때 정말 맛있는 두부강된장 만들어볼까요", "양싸"),
    ("6894819", "입맛돋우는 별미음식, 강된장 만드는법", "메이플대니얼"),
    ("6878710", "강된장", "꽁이랑찡이랑")
  ]),
  "originalScan": "originals/gang-doenjang.jpg"
}

D["GAESEONG_JANGTTEOK"] = {
  "v": 1, "title": "개성장떡", "nation": "한식", "kind": "전·부침", "by": "헵번", "leaf": True,
  "head": {"text": "— 도시락 반찬", "color": "green"},
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 찹쌀가루 (습식) 9C", pu=PU("9C"), note="1kg", noteColor="pink"),
      L("2. 부추 50g", note="다진다", noteColor="pink"),
      L("청양고추 3~4개"),
      L("대파 1대")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 양념", [
      L("고추장 5T", pu=PU("고추장 5T"), note="해찬들", noteColor="pink"),
      L("된장 2T", pu=PU("된장 2T"), note="해찬들", noteColor="pink"),
      L("청장 1T"),
      L("꿀 1t"),
      L("다진마늘 2T"),
      L("생강즙 1t"),
      L("참기름 2T"),
      L("통깨 3T")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "찹쌀가루 : 잘게 썬 부추·고추"),
      S("", "파와 나머지 양념재료들을 넣고"),
      S("", "고루 반죽한다"),
      S("2", "둥글 납작하게 빚어", pu=PU("둥글 납작하게 빚어")),
      S("", "파래과의 함께 말리기", pu=PU("파래과의 함께 말리기"), note="2시간 안팎으로 말리기", noteColor="pink"),
      S("", "* 지퍼백에 담아 냉동", color="green"),
      S("", "→ 팬에 기름을 넉넉히 두르고"),
      S("", "약불에 지진다"),
      S("", "서서히 익히기", pu=PU("서서히 익히기"))
    ],
    "tips": []
  },
  "samples": samples("gaeseong-jangtteok", [
    ("6926501", "고추장 장떡:투박하지만 참 정겨운 맛~", "재미마미"),
    ("7007628", "고추장장떡 장떡 만드는 법 고추장떡 부침개 황금 양념 비율", "쌀코지일흔집밥"),
    ("7008881", "장떡 만드는법~ 고추장장떡 부추장떡", "노란장미"),
    ("7045025", "매콤하고 맛있는 고추장장떡, 간단하고 쉬운 고추장떡 만들기", "쑤니이")
  ]),
  "originalScan": "originals/gaeseong-jangtteok.jpg"
}

D["DUREUP_SAEWOO_SALAD"] = {
  "v": 1, "title": "겨자 들깨 드레싱 두릅 새우 샐러드", "nation": "양식", "kind": "메인요리", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 두릅 15개", pu=PU("15개"), note="제철", noteColor="pink"),
      L("새우 15개 (중)", note="큰것: 10마리", noteColor="green"),
      L("사과"),
      L("베이컨 약간"),
      L("베이비 채소")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 겨자들깨드레싱", [
      L("다마리 간장 1½T"),
      L("식초 1½T", note="하인즈", noteColor="pink"),
      L("꿀 1T"),
      L("연겨자 ½T"),
      L("들깨가루 1½T", note="거피한것", noteColor="pink"),
      L("포도씨유 2T"),
      L("", note="해산물·과일에 잘 어울림 (오징어 찜·튀김)", noteColor="green"),
      L("", note="냉장 보관시 들깨는 먹을 때 넣", noteColor="green")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "두릅 : 손질해서"),
      S("", "끓는물에 소금을 넣고"),
      S("", "살짝 데친 후", pu=PU("살짝 데친 후"), note="1분 정도", noteColor="pink"),
      S("", "→ 바로 얼음물에 헹군다"),
      S("2", "새우 : 해동 후"),
      S("", "끓는물에 청주 넣고 데친다"),
      S("", "(색이 변하면 불 끄고", color="pink"),
      S("", "뚜껑 덮어 10분)", color="pink"),
      S("3", "사과 : 4등분 — 얇게 슬라이스"),
      S("", "베이컨 : 잘게 썰어", pu=PU("베이컨", "green"), note="칩", noteColor="green"),
      S("", "팬에 바삭하게 굽는다"),
      S("4", "접시에 두릅·새우·사과를"),
      S("", "돌려 담고"),
      S("", "위에 베이컨칩을 뿌린다"),
      S("", "→ 가운데 베이비채소를 담고"),
      S("", "드레싱을 곁들여 낸다")
    ],
    "tips": []
  },
  "samples": samples("dureup-saewoo-salad", [
    ("7075020", "두부 두릅 샐러드 만들기, 제철 두릅요리 간단 레시피", "부엌"),
    ("6888155", "두릅무침", "오마이쿡"),
    ("6838881", "두릅된장무침", "동주"),
    ("7013784", "담백한 새우샐러드", "EMYY")
  ]),
  "originalScan": "originals/dureup-saewoo-salad.jpg"
}

D["GYEONGWA_SSAMJANG"] = {
  "v": 1, "title": "견과류 쌈장", "nation": "한식", "kind": "양념·소스", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 된장 6T", note="구수한 집된장", noteColor="pink"),
      L("고추장 2T", note="청정원", noteColor="pink"),
      L("→ 해찬들", color="pink"),
      L("2. 견과류 180g"),
      L("— 호두·잣·땅콩"),
      L("아몬드·호박씨 등", note="40g씩", noteColor="pink"),
      L("* 곁들임 — 생채소·누상")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 양념", [
      L("다진마늘 2T"),
      L("꿀 1½T"),
      L("매실액 1T"),
      L("마요네즈 3T"),
      L("청양고추다짐 1T", note="2~3개 (씨제거후)", noteColor="pink"),
      L("참기름 2T"),
      L("통깨 1T")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "견과류 : 살짝 굽되 수분을 날리고"),
      S("", "팬지에 1분 30초간 돌려", pu=PU("팬지에 1분 30초간 돌려")),
      S("", "곱게 다진다"),
      S("", "→ 된장·고추장·양념과 섞는다")
    ],
    "tips": []
  },
  "samples": samples("gyeongwa-ssamjang", [
    ("6858732", "견과류 넣고 쌈장만들기~", "탁주부"),
    ("6829928", "견과류 쌈장 만들기", "요리쿡조리쿡"),
    ("6857843", "고기랑 잘 어울리는 견과류 쌈장 만들기", "불량엄마소자매마미"),
    ("6891371", "견과류 넣고 청양고추 넣어 쌈장 만드는법", "요리쿡조리쿡")
  ]),
  "originalScan": "originals/gyeongwa-ssamjang.jpg"
}

D["GOGUMA_YEONGYANG_BAP"] = {
  "v": 1, "title": "고구마 들깨 영양밥", "nation": "한식", "kind": "밥·죽", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 쌀 2C"),
      L("찹쌀 ½C"),
      L("현미 ½C", note="물 3C, 소금", noteColor="ink"),
      L("2. 고구마 3개 (400g)"),
      L("콩 ½C"),
      L("통들깨 ½C"),
      L("소금 ½t")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": NOBOX
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "쌀·찹쌀·현미 : 씻어"),
      S("", "→ 1시간 불렸다가"),
      S("", "체에 받쳐 물기 제거한다"),
      S("2", "고구마 : 깍뚝썰기"),
      S("", "통들깨 : 쪄서 체에 받친다"),
      S("3", "밥솥에 쌀·고구마·콩·들깨"),
      S("", "물·소금을 넣고 밥을 짓는다", pu=PU("물·소금", "red"))
    ],
    "tips": []
  },
  "samples": samples("goguma-yeongyang-bap", [
    ("5269171", "고구마밥", "풀향기"),
    ("6838220", "아침에 먹어도 맛있는 고구마밥!", "가시장미"),
    ("7013178", "쿠쿠 전기밥솥 고구마밥과 양념장 만들기 (유아식 고구마밥)", "요리는가슴이시킨다"),
    ("7016539", "고구마밥 고구마 냄비밥 만들기", "요리하는쮸네")
  ]),
  "originalScan": "originals/goguma-yeongyang-bap.jpg"
}

D["GOCHU_DOENJANG_MUCHIM"] = {
  "v": 1, "title": "고추 된장무침", "nation": "한식", "kind": "밑반찬", "by": "헵번", "leaf": True,
  "ingredients": {
    "label": "재료",
    "items": [
      L("1. 아삭이 고추 6~7개", pu=PU("6~7개"), note="매 풋고추 8개", noteColor="pink")
    ],
    "group": {"label": "", "color": "pink", "lineColor": "purple"},
    "box": box("* 양념", [
      L("된장 1½T"),
      L("매실고추장 1t"),
      L("참기름 1t"),
      L("통깨")
    ])
  },
  "steps": {
    "label": "만들기",
    "items": [
      S("1", "아삭이 : 1.5cm~2cm"),
      S("", "두께로 썬다"),
      S("2", "미리 무치지 말고"),
      S("", "양념만 따로 해서"),
      S("", "→ 고추에 무쳐 먹는다")
    ],
    "tips": []
  },
  "samples": samples("gochu-doenjang-muchim", [
    ("6922487", "고추된장무침ㅣ마요네즈로 담백함을 살린!ㅣ밑반찬 [by.집밥한그릇]", "집밥한그릇"),
    ("6852788", "5분이면 뚝딱~! 아삭이 고추된장무침,밑반찬레시피", "꽃청춘이주부"),
    ("6847707", "집밥백선생 오이고추된장무침", "DAS"),
    ("2026588", "고추된장무침", "으나")
  ]),
  "originalScan": "originals/gochu-doenjang-muchim.jpg"
}

order = ["GAMJA_CHAE_JEON","GAMJA_TANG","GANG_DOENJANG","GAESEONG_JANGTTEOK","DUREUP_SAEWOO_SALAD","GYEONGWA_SSAMJANG","GOGUMA_YEONGYANG_BAP","GOCHU_DOENJANG_MUCHIM"]
titles = {"GAMJA_CHAE_JEON":"감자채전","GAMJA_TANG":"감자탕","GANG_DOENJANG":"강된장","GAESEONG_JANGTTEOK":"개성장떡","DUREUP_SAEWOO_SALAD":"겨자 들깨 드레싱 두릅 새우 샐러드","GYEONGWA_SSAMJANG":"견과류 쌈장","GOGUMA_YEONGYANG_BAP":"고구마 들깨 영양밥","GOCHU_DOENJANG_MUCHIM":"고추 된장무침"}

parts = []
for k in order:
    parts.append("  /* ---------- 시드: 〈%s〉 (2026-12-09 카일 님이 보낸 스캔) ---------- */\n  var %s = %s;\n" % (titles[k], k, json.dumps(D[k], ensure_ascii=False, indent=2)))
block = "\n".join(parts)
open("tmp/newdocs.js","w",encoding="utf-8").write(block)
print(block[:1200])
print("LEN", len(block))

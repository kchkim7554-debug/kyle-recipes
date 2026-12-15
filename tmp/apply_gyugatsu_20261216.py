# -*- coding: utf-8 -*-
"""2026-12-16 규가츠 판독 3곳(＋만들기 3번 약불에) Firebase 반영.
- 이전 본은 history 에 남기고 current 만 새 본으로 바꾼다 (applyProofread9 과 같은 동작).
"""
import json, time, urllib.request

BASE = "https://grandfirst-board-default-rtdb.asia-southeast1.firebasedatabase.app"
P = BASE + "/board/recipes_v1_kyle"


def req(method, path, data=None):
    body = None if data is None else json.dumps(data, ensure_ascii=False).encode()
    r = urllib.request.Request(P + path + ".json", data=body, method=method,
                               headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return resp.status, resp.read().decode()


def get(path):
    s, b = req("GET", path)
    return json.loads(b)


old = get("/recipes/gyugatsu/current")
doc = old["doc"]

# ① 재료 1 초록 메모
doc["ingredients"]["items"][0]["note"] = "한우 or) 미국산 살치살"
# ② 재료 1-a 묶음 라벨
doc["ingredients"]["group"]["label"] = "즉석에서 뿌린다"
# ③ 만들기 2번 메모
doc["steps"]["items"][4]["note"] = "— 미디엄레어"
# ④ 만들기 3번
doc["steps"]["items"][6]["text"] = "규가츠소스 재료를 약불에 끓여"
doc["steps"]["items"][6]["pu"] = {"text": "약불에 끓여", "color": "red"}

ts = int(time.time() * 1000)
print(req("PUT", "/recipes/gyugatsu/history/h%d" % ts,
          {"doc": old["doc"], "at": ts, "savedAt": ts, "action": "원본 대조 교정"})[0])
print(req("PUT", "/recipes/gyugatsu/current", {"doc": doc, "at": ts, "by": "헵번"})[0])
print(req("PUT", "/recipes/gyugatsu/updatedAt", ts)[0])
print(req("PUT", "/schema", 9)[0])
print("history key h%d" % ts)

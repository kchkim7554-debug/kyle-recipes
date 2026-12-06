#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""정호엄마 레시피 앱 아이콘 (PWA · 홈 화면 · 파비콘)

    python3 icons/gen_icons.py

카일 님의 다른 앱(도시락 관리·실내온도)과 같은 톤으로 맞춘다.
  · 배경: 짙은 청록 → 민트 그라데이션 (민트 바탕 테마)
  · 심볼: 흰 레시피 카드 + 분홍 밑줄 + 초록 나뭇잎 (원본 손글씨의 밑줄·나뭇잎 포인트)
  · 글씨: '레시피' 흰색 / '정호엄마' 민트
512 좌표로 그린 뒤 4배(2048)에서 LANCZOS 로 줄인다.
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
S = 2048
K = S / 512.0

TOP = (9, 46, 40)        # #092E28
MID = (13, 84, 70)       # #0D5446
BOTTOM = (18, 132, 106)  # #12846A
WHITE = (250, 252, 251)
MINT = (150, 253, 206)
PINK = (232, 96, 170)
GREEN = (86, 168, 116)
CREAM = (255, 253, 247)
INK = (24, 32, 38)

FONT_CANDIDATES = [
    "/workspace/fonts/NanumGothic-ExtraBold.ttf",
    "/workspace/fonts/NanumGothic-Bold.ttf",
    "/usr/share/fonts/opentype/pickle-hwp/NotoSansCJKkr-Regular.otf",
]


def font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            return ImageFont.truetype(p, int(round(size)))
    raise SystemExit("한글 폰트 없음: " + ", ".join(FONT_CANDIDATES))


def px(v):
    return int(round(v * K))


def background():
    img = Image.new("RGB", (S, S), TOP)
    d = ImageDraw.Draw(img)
    for y in range(S):
        t = y / (S - 1)
        if t < 0.5:
            u = t / 0.5
            c = [int(TOP[i] + (MID[i] - TOP[i]) * u) for i in range(3)]
        else:
            u = (t - 0.5) / 0.5
            c = [int(MID[i] + (BOTTOM[i] - MID[i]) * u) for i in range(3)]
        d.line([(0, y), (S, y)], fill=tuple(c))
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([px(-160), px(-200), px(350), px(310)], fill=(140, 235, 200, 46))
    return Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(px(70))))


def draw_card(d, with_text=True):
    """흰 레시피 카드 + 밑줄 + 나뭇잎."""
    cx = 256
    card_w, card_h = 236, 196
    if not with_text:
        card_w, card_h = 268, 224
    cy = 196 if with_text else 250
    x0, y0 = cx - card_w / 2, cy - card_h / 2
    x1, y1 = cx + card_w / 2, cy + card_h / 2

    # 그림자
    d.rounded_rectangle([px(x0 + 4), px(y0 + 12), px(x1 + 6), px(y1 + 14)],
                        radius=px(14), fill=(0, 0, 0, 70))

    d.rounded_rectangle([px(x0), px(y0), px(x1), px(y1)], radius=px(14), fill=CREAM + (255,))

    # 손글씨 줄 3개 + 분홍/초록 밑줄
    lx0, lx1 = x0 + 26, x1 - 26
    rows = [(y0 + 42, 0.72, PINK), (y0 + 84, 0.55, None), (y0 + 126, 0.82, GREEN)]
    for ry, ratio, ul in rows:
        d.rounded_rectangle([px(lx0), px(ry), px(lx0 + (lx1 - lx0) * ratio), px(ry + 13)],
                            radius=px(6), fill=(INK[0], INK[1], INK[2], 220))
        if ul:
            d.rounded_rectangle([px(lx0), px(ry + 22), px(lx0 + (lx1 - lx0) * ratio), px(ry + 27)],
                                radius=px(3), fill=ul + (255,))

    # 나뭇잎 가지 (카드 오른쪽 위)
    stem_a = (x1 - 6, y0 - 4)
    stem_b = (x1 - 44, y0 - 52)
    d.line([px(stem_a[0]), px(stem_a[1]), px(stem_b[0]), px(stem_b[1])], fill=(122, 106, 68, 255), width=px(3))
    import math
    for i in range(9):
        t = i / 8.0
        bx = stem_a[0] + (stem_b[0] - stem_a[0]) * t
        by = stem_a[1] + (stem_b[1] - stem_a[1]) * t
        for side in (-1, 1):
            ang = math.radians(-60 + side * 55)
            ex, ey = bx + 17 * math.cos(ang), by + 17 * math.sin(ang)
            d.ellipse([px(min(bx, ex) - 1), px(min(by, ey) - 1), px(max(bx, ex) + 1), px(max(by, ey) + 1)],
                      fill=(GREEN if i % 2 == 0 else (110, 150, 122)) + (255,))

    if not with_text:
        return

    d.text((px(256), px(344)), "레시피", font=font(96 * K), fill=WHITE + (255,), anchor="mm")
    d.text((px(256), px(420)), "정 호 엄 마", font=font(38 * K), fill=MINT + (255,), anchor="mm")


def icon(with_text=True, scale=1.0):
    base = background()
    tmp = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw_card(ImageDraw.Draw(tmp), with_text)
    if scale < 0.999:
        side = int(round(S * scale))
        small = tmp.resize((side, side), Image.LANCZOS)
        layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        off = (S - side) // 2
        layer.paste(small, (off, off), small)
        tmp = layer
    return Image.alpha_composite(base, tmp).convert("RGB")


def save(img, size, name):
    out = img.resize((size, size), Image.LANCZOS)
    p = os.path.join(HERE, name)
    out.save(p, "PNG", optimize=True)
    print("%-28s %dx%d %6.1f KB" % (name, size, size, os.path.getsize(p) / 1024))


def main():
    normal = icon(True, 1.0)
    maskable = icon(True, 0.74)
    symbol = icon(False, 1.0)
    save(normal, 512, "icon-512.png")
    save(normal, 192, "icon-192.png")
    save(maskable, 512, "icon-maskable-512.png")
    save(normal, 180, "apple-touch-icon-180.png")
    save(symbol, 32, "favicon-32.png")
    save(symbol, 16, "favicon-16.png")
    normal.resize((512, 512), Image.LANCZOS).save(os.path.join(HERE, "_preview.png"))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""앱의 제목 글꼴 '밥공기'를 획부터 그려 글꼴 파일로 만든다.

다른 글꼴 파일을 읽거나 본뜨지 않는다. 글자마다 아래의 자리와 획으로 새로 그린다.
제목에 새 글자가 필요하면 TITLES에 문구를 더하고 다시 만든 뒤, 출력된 unicode-range를
src/shared/ui/titleFont.css에 옮긴다. 만든 글자는 꼭 눈으로 확인한다.

    pip install fonttools brotli shapely
    python3 tools/title-font/build.py
"""
import math
import pathlib

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

TITLES = [
    '바른인증식당', '어디서 드시든,', '안심되는 밥상', '내 밥도장',
    '한 그릇', '3첩 밥상', '5첩 밥상', '7첩 밥상', '9첩 밥상', '아직 빈 밥상이에요',
]
OUT = pathlib.Path(__file__).resolve().parents[2] / 'src/shared/assets/fonts/bapgonggi-title.woff2'

CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'

# 1000칸 안의 기준. y는 아래로 갈수록 커진다
WEIGHT = 120           # 획 굵기
TOP, BOTTOM = 45, 950  # 위와 아래 기준선
STEM_RIGHT = 715       # 세로 모음의 오른쪽 끝
BAR = 870              # 가로 모음의 폭
SIDE = 47              # 글자 양옆의 빈칸
SPACE = 290
BASELINE = 880


def decompose(ch):
    n = ord(ch) - 0xAC00
    return CHO[n // 588], JUNG[n % 588 // 28], JONG[n % 28].strip()


# ── 획 ──

def bend(points, radius):
    """꺾이는 곳을 둥글게 한다"""
    if not radius or len(points) < 3:
        return points
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        before, after = math.dist(a, b), math.dist(b, c)
        d = min(radius, before / 2, after / 2)
        s = [b[j] + (a[j] - b[j]) * d / before for j in (0, 1)]
        e = [b[j] + (c[j] - b[j]) * d / after for j in (0, 1)]
        p = [s[j] + (b[j] - s[j]) * .56 for j in (0, 1)]
        q = [e[j] + (b[j] - e[j]) * .56 for j in (0, 1)]
        for i in range(15):
            t = i / 14
            out.append(tuple((1 - t) ** 3 * s[j] + 3 * (1 - t) ** 2 * t * p[j] + 3 * (1 - t) * t * t * q[j] + t ** 3 * e[j] for j in (0, 1)))
    return out + [points[-1]]


def curve(a, b, c):
    return [tuple((1 - t) ** 2 * a[j] + 2 * (1 - t) * t * b[j] + t * t * c[j] for j in (0, 1)) for t in (i / 24 for i in range(25))]


def arc(cx, cy, rx, ry, start, end):
    return [(cx + rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a))) for a in (start + (end - start) * i / 40 for i in range(41))]


def stroke(points, w, radius=62):
    return LineString(bend(points, radius)).buffer(w / 2, 24, cap_style=2, join_style=1 if radius else 2)


def ring(x0, y0, x1, y1, w):
    cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
    dot = Point(cx, cy).buffer(1, 48)
    return affinity.scale(dot, rx, ry).difference(affinity.scale(dot, rx - w, ry - w * .94))


def finish(parts):
    """획 끝은 같은 반지름으로 둥글게, 획이 만나는 안쪽은 살짝 부드럽게"""
    return unary_union(parts).buffer(-32, 24).buffer(32, 24).buffer(7, 16).buffer(-7, 16)


def spoon(x, y, w):
    """ㅏ의 짧은 획. 자루가 세로획에서 나와 천천히 넓어지며 숟가락 머리가 된다"""
    length, neck, bowl = 246, w * .30, w * .54
    top = []
    for i in range(81):
        t = i / 80
        if t < .66:
            k = max(0, (t - .20) / .46)
            half = neck + (bowl - neck) * k * k * (3 - 2 * k)
        else:
            half = bowl * math.sqrt(max(0, 1 - ((t - .66) / .34) ** 2))
        top.append((x + length * t, half))
    return Polygon([(px, y - h) for px, h in top] + [(px, y + h) for px, h in reversed(top)]).buffer(0)


# ── 자음 ──

def legs(x0, y0, x1, y1, w, top):
    """ㅅ의 두 다리. 발끝은 아래 선에 맞춰 반듯하게 자른다"""
    xm, h, foot = (x0 + x1) / 2, y1 - y0, w * .36 - 14
    left = stroke(curve((xm, top), (xm - 6, y0 + h * .56), (x0 + foot, y1 + 20)), w, 0)
    right = stroke(curve((xm - 4, y0 + h * .22), (xm + (x1 - x0) * .10, y0 + h * .66), (x1 - foot, y1 + 20)), w, 0)
    return unary_union([left, right]).intersection(box(x0 - 60, top, x1 + 60, y1))


def consonant(c, x0, y0, x1, y1, w, straight=False):
    h, height, xm = w / 2, y1 - y0, (x0 + x1) / 2
    if c == 'ㄱ':
        lean = 0 if straight else (x1 - x0) * .10
        return stroke([(x0, y0 + h), (x1 - h, y0 + h), (x1 - h - lean, y1 + (10 if lean else 0))], w).intersection(box(x0, y0, x1, y1))
    if c == 'ㄴ':
        return stroke([(x0 + h, y0), (x0 + h, y1 - h), (x1, y1 - h)], w)
    if c == 'ㄷ':
        return stroke([(x1, y0 + h), (x0 + h, y0 + h), (x0 + h, y1 - h), (x1, y1 - h)], w)
    if c == 'ㄹ':
        m = (y0 + y1) / 2
        return stroke([(x0, y0 + h), (x1 - h, y0 + h), (x1 - h, m), (x0 + h, m), (x0 + h, y1 - h), (x1, y1 - h)], w, 34)
    if c == 'ㅁ':
        return box(x0, y0, x1, y1).buffer(-60).buffer(60, 24).difference(box(x0 + w, y0 + w, x1 - w, y1 - w).buffer(-12).buffer(12))
    if c == 'ㅂ':  # 바닥이 밥공기처럼 둥글다
        m = y0 + height * (.44 if height > 560 else .40 if height > 400 else .33)
        bowl = stroke([(x0 + h, y0), (x0 + h, y1 - h), (x1 - h, y1 - h), (x1 - h, y0)], w, min((x1 - x0 - w) * .40, height * .42))
        return unary_union([bowl, box(x0 + h, m - w * .45, x1 - h, m + w * .45)])
    if c == 'ㅅ':
        return legs(x0, y0, x1, y1, w, y0)
    if c in 'ㅈㅊ':
        parts = []
        if c == 'ㅊ':
            parts.append(box(xm - w * .95, y0, xm + w * .95, y0 + w * .86))
            y0 += w * .86 + 26
        return unary_union([*parts, box(x0 + 12, y0, x1 - 12, y0 + w), legs(x0, y0 + w * .35, x1, y1, w, y0 + h)])
    if c == 'ㅇ':
        return ring(x0, y0, x1, y1, w)
    if c == 'ㅎ':
        t = w * .84
        bar = y0 + t + 24
        return unary_union([box(xm - w * .95, y0, xm + w * .95, y0 + t), box(x0, bar, x1, bar + t), ring(x0 + 50, bar + t + 22, x1 - 50, y1, w * .86)])
    raise KeyError(f'아직 그리지 않은 자음: {c}')


# ── 글자의 자리 ──

def beside(c, v, final):
    """세로 모음(ㅏ ㅓ ㅣ ㅐ ㅔ): 자음 오른쪽에 세로획"""
    end = 560 if final else BOTTOM
    top, bottom = (75, 525) if final else (195, 745) if c == 'ㅇ' else (135, 805)
    w = WEIGHT * (.94 if final else 1)
    if c in 'ㅊㅎ':
        top, w = TOP - 5, w * .88
    stem, right = WEIGHT * (.97 if final else 1), STEM_RIGHT
    y = (TOP + end) / 2 - (8 if final else 0)
    if v in 'ㅐㅔ':
        stem, right = stem * .90, right + (45 if v == 'ㅐ' else 95)
        inner = right - stem * 2 - 72
        parts = [box(right - stem, TOP, right, end), box(inner, TOP + 30, inner + stem, end - 22)]
        edge = inner - (62 if v == 'ㅐ' else 130)
        reach = (inner, right - 10) if v == 'ㅐ' else (edge + 30, inner + 10)
        parts.append(box(reach[0], y - stem * .45, reach[1], y + stem * .45))
    else:
        parts = [box(right - stem, TOP, right, end)]
        if v == 'ㅏ':
            parts.append(spoon(right - 24, y, WEIGHT * .97))
            edge = right - stem - 78
        elif v == 'ㅣ':
            edge = right - stem - 98
        elif v == 'ㅓ':
            edge = right - stem - (108 if c in 'ㅅㅊ' else 170)
            y += 30 if c == 'ㅊ' else 0
            parts.append(box(edge + {'ㅇ': 38, 'ㅅ': -78}.get(c, -18), y - w * .47, right - 20, y + w * .47))
        else:
            raise KeyError(f'아직 그리지 않은 모음: {v}')
    parts.append(consonant(c, 0, top, edge, bottom, w))
    if final:
        x0, x1 = 115, right
        if final == 'ㅇ':
            x0, x1 = (x0 + x1) / 2 - 230, (x0 + x1) / 2 + 240
        parts.append(consonant(final, x0, 612, x1, BOTTOM, WEIGHT * .88, True))
    return parts


def below(c, v, final):
    """가로 모음(ㅡ ㅗ ㅛ): 자음 아래에 가로획"""
    m = BAR / 2
    if final:
        if v != 'ㅡ':
            raise KeyError(f'받침이 있는 {v}는 아직 그리지 않았다')
        top, bottom, w = (28, 392, WEIGHT * .84) if c == 'ㄹ' else (50, 385, WEIGHT * .92)
        half = 250 if c == 'ㅇ' else 295
        reach = 245 if final == 'ㅇ' else half
        return [box(0, 488 - WEIGHT * .46, BAR, 488 + WEIGHT * .46), consonant(c, m - half, top, m + half, bottom, w),
                consonant(final, m - reach, 596, m + reach, BOTTOM, WEIGHT * .92, True)]
    half = 280 if c == 'ㅇ' else 295
    top, bottom, y = (105, 625, 805) if v == 'ㅡ' else (75, 505, 835)
    short = {'ㅡ': [], 'ㅗ': [m], 'ㅛ': [m - 135, m + 135]}[v]
    return [box(0, y - WEIGHT / 2, BAR, y + WEIGHT / 2), consonant(c, m - half, top, m + half, bottom, WEIGHT),
            *(box(x - WEIGHT * .48, bottom + 34, x + WEIGHT * .48, y) for x in short)]


def around(c):
    """ㅚ: 아래와 오른쪽을 함께 쓴다"""
    w = WEIGHT * .96
    return [box(STEM_RIGHT - WEIGHT + 45, TOP, STEM_RIGHT + 45, BOTTOM), consonant(c, 45, 95, 515, 490, w),
            box(0, 775, 570, 775 + WEIGHT * .94), box(280 - WEIGHT * .47, 524, 280 + WEIGHT * .47, 800)]


def symbol(ch):
    w, h = WEIGHT, WEIGHT / 2
    if ch == ',':
        return [Polygon([(40, 785), (40 + w * 1.05, 785), (40 + w * 1.05, 880), (75, 985), (0, 985), (40, 880)])]
    if ch == '3':
        return [stroke(arc(225, 292, 180, 192 - h + 40, -155, 90), w, 0), stroke(arc(225, 652, 205, 178, -90, 155), w, 0)]
    if ch == '5':
        return [stroke([(440, 100 + h), (78, 100 + h), (66, 452)], w, 26), stroke(arc(225, 605, 215, 225, -122, 152), w, 0)]
    if ch == '7':
        return [stroke([(0, 100 + h), (450, 100 + h), (190, 905)], w, 26).intersection(box(0, 0, 600, 890))]
    if ch == '9':
        return [ring(0, 100, 490, 610, w), stroke(curve((490 - h, 350), (450, 700), (185, 905)), w, 0).intersection(box(0, 300, 600, 890))]
    raise KeyError(f'아직 그리지 않은 기호: {ch}')


def draw(ch):
    if not '가' <= ch <= '힣':
        return finish(symbol(ch))
    c, v, final = decompose(ch)
    return finish(around(c) if v == 'ㅚ' and not final else below(c, v, final) if v in 'ㅡㅗㅛ' else beside(c, v, final))


# ── 글꼴 파일 ──

def glyph(shape):
    pen = TTGlyphPen(None)
    for part in getattr(shape, 'geoms', [shape]):
        part = part.simplify(.5)
        for i, line in enumerate([part.exterior, *part.interiors]):
            points = [(round(x), round(BASELINE - y)) for x, y in line.coords[:-1]]
            if line.is_ccw != (i == 0):
                points.reverse()
            pen.moveTo(points[0])
            for p in points[1:]:
                pen.lineTo(p)
            pen.closePath()
    return pen.glyph()


def main():
    chars = sorted(set(''.join(TITLES)) - {' '})
    glyphs, advance = {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}, {'.notdef': 500, 'space': SPACE}
    cmap = {32: 'space'}
    for ch in chars:
        shape = draw(ch)
        left, _, right, _ = shape.bounds
        name = f'uni{ord(ch):04X}'
        cmap[ord(ch)] = name
        glyphs[name] = glyph(affinity.translate(shape, SIDE - left))
        # 숟가락은 가늘어서 오른쪽이 비어 보인다. 다음 글자를 조금 당긴다
        advance[name] = round(right - left + 2 * SIDE) - (34 if '가' <= ch and decompose(ch)[1] == 'ㅏ' else 0)
    font = FontBuilder(1000, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap(cmap)
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({n: (advance[n], getattr(g, 'xMin', 0)) for n, g in glyphs.items()})
    font.setupHorizontalHeader(ascent=930, descent=-270)
    font.setupNameTable({'familyName': 'Bapgonggi Title', 'styleName': 'Bold'})
    font.setupOS2(usWeightClass=700, sTypoAscender=930, sTypoDescender=-270, usWinAscent=1000, usWinDescent=300)
    font.setupPost()
    font.font['head'].created = font.font['head'].modified = 3881433600  # 같은 그림이면 같은 파일이 나오게
    font.font.recalcTimestamp = False
    font.font.flavor = 'woff2'
    OUT.parent.mkdir(parents=True, exist_ok=True)
    font.save(OUT)
    print(f'{len(chars)}자, {OUT.stat().st_size:,}바이트')
    print('unicode-range: ' + ', '.join(f'U+{c:X}' for c in sorted(cmap)) + ';')


if __name__ == '__main__':
    main()

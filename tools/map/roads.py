"""받은 자료를 앱 안 길찾기가 읽는 길 파일로 만든다: python3 roads.py <작업 폴더> <출력 파일.bin>

먼저 download.py로 자료를 받아 둔다. 읽는 쪽은 src/domains/route/lib/graph.js.
파일 모양(gzip): 머리 길이(4바이트) + 머리 JSON + 숫자 배열들. 배열의 순서와 종류는 아래 ARRAYS
좌표는 UNIT도 단위의 정수로 적는다(약 0.5m).
"""
import gzip
import json
import re
import struct
import sys

import numpy as np
import pyarrow.parquet as pq
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely import wkb

UNIT = 5e-6
CAR_FORWARD, CAR_BACK, FOOT, ROUNDABOUT, LINK = 1, 2, 4, 8, 16
MIN_PART = 40  # 이보다 작게 끊긴 길에서는 출발하거나 도착하지 않는다

# 종류: [번호, 자동차의 보통 빠르기(km/h, 신호와 굽은 길까지 생각한 값), 걸을 수 있는지]
KINDS = {
    "motorway": (1, 85, False), "trunk": (2, 65, True), "primary": (3, 48, True), "secondary": (4, 48, True),
    "tertiary": (5, 40, True), "unclassified": (6, 28, True), "residential": (7, 20, True), "living_street": (8, 12, True),
    "service": (9, 12, True), "track": (10, 9, True), "unknown": (7, 15, True), "pedestrian": (11, 0, True),
    "footway": (12, 0, True), "path": (13, 0, True), "steps": (14, 0, True), "cycleway": (12, 0, True), "bridleway": (13, 0, True),
}
CAR_MODES, FOOT_MODES = {"motor_vehicle", "car", "vehicle"}, {"foot"}

work, out = sys.argv[1:3]


def korean(name):
    name = re.sub(r"\s*[(（].*?[)）]", "", name or "").strip()
    return name if re.search("[가-힣]", name) else None


def covers(rule, start, end):
    """규칙이 길의 이 부분에 걸리는지"""
    low, high = rule["between"] or (0, 1)
    return low <= (start + end) / 2 <= high


def allowed(rules, modes, heading, default):
    """이 방향으로 지나가도 되는지. 뒤에 적힌 규칙이 앞의 것을 덮는다"""
    result = default
    for rule in rules:
        when = rule["when"] or {}
        if when.get("mode") and not modes & set(when["mode"]):
            continue
        if when.get("during") or when.get("vehicle"):
            continue  # 정해진 시간이나 큰 차에만 걸리는 규칙
        if when.get("heading") and (when["heading"] != heading or modes is FOOT_MODES and not when.get("mode")):
            continue  # 일방통행은 걷는 사람에게 걸리지 않는다
        only = (when.get("using") or []) + (when.get("recognized") or [])
        if only and not (rule["access_type"] == "allowed" and "as_customer" in only):
            continue  # 주민이나 허가받은 사람만
        result = rule["access_type"] != "denied"
    return result


nodes, names = {}, {None: 0}
node_at = []
edges = []
shape = []
ends = {}  # (길 번호, 연결점, 그 연결점으로 들어오는지, 방향) → 방향까지 정한 변 번호


def node(connector, point):
    if connector not in nodes:
        nodes[connector] = len(nodes)
        node_at.append(point)
    return nodes[connector]


to_unit = lambda value: round(value / UNIT)
segments = [s for s in pq.read_table(f"{work}/segment.parquet").to_pylist() if s["subtype"] == "road" and s["class"] in KINDS]

for segment in segments:
    kind, usual, walk = KINDS[segment["class"]]
    if any("is_abandoned" in flag["values"] for flag in segment["road_flags"] or []):
        continue
    line = wkb.loads(segment["geometry"])
    flags = [f for f in segment["road_flags"] or [] if "is_link" in f["values"]]
    rules = segment["access_restrictions"] or []
    name = korean((segment["names"] or {}).get("primary"))
    name_id = names.setdefault(name, len(names))
    stops = sorted(segment["connectors"], key=lambda c: c["at"])
    # 한 바퀴 도는 짧은 일방통행 길은 회전교차로다
    round_trip = line.is_ring and line.length * 1e5 < 400 and any((r["when"] or {}).get("heading") == "backward" for r in rules)
    coords = [(to_unit(x), to_unit(y)) for x, y, *_ in line.coords]
    # 꼭짓점마다 길의 어디쯤(0~1)인지. 연결점의 at도 같은 비율이다
    steps = np.hypot(np.diff([c[0] for c in line.coords]) * np.cos(np.radians(line.coords[0][1])), np.diff([c[1] for c in line.coords]))
    along = np.concatenate([[0], np.cumsum(steps)]) / max(steps.sum(), 1e-12)

    def point_at(at):
        i = min(max(int(np.searchsorted(along, at)), 1), len(along) - 1)
        span = along[i] - along[i - 1]
        t = min(max((at - along[i - 1]) / span, 0), 1) if span else 0
        (x0, y0), (x1, y1) = coords[i - 1], coords[i]
        return round(x0 + (x1 - x0) * t), round(y0 + (y1 - y0) * t)

    for a, b in zip(stops, stops[1:]):
        if a["at"] == b["at"]:
            continue
        start, end = node(a["connector_id"], point_at(a["at"])), node(b["connector_id"], point_at(b["at"]))
        here = [r for r in rules if covers(r, a["at"], b["at"])]
        limit = next((s["max_speed"]["value"] for s in segment["speed_limits"] or [] if s["max_speed"] and not s["when"] and covers(s, a["at"], b["at"])), None)
        speed = min(round(limit * .75), usual * 1.4) if limit and usual else usual
        bits = 0
        if usual:
            bits |= CAR_FORWARD * allowed(here, CAR_MODES, "forward", True) | CAR_BACK * allowed(here, CAR_MODES, "backward", True)
        bits |= FOOT * allowed(here, FOOT_MODES, "forward", walk)
        bits |= ROUNDABOUT * round_trip | LINK * any(covers(f, a["at"], b["at"]) for f in flags)
        if not bits & 7:
            continue
        inside = [c for c, at in zip(coords, along) if a["at"] + 1e-9 < at < b["at"] - 1e-9]
        # 좌표를 정수로 줄이면 같은 점이 겹친다. 겹친 점은 길의 방향을 알 수 없게 하므로 뺀다
        before, after = node_at[start], node_at[end]
        inside = [p for i, p in enumerate(inside) if p != (inside[i - 1] if i else before) and p != after]
        number = len(edges)
        edges.append((start, end, kind, bits, int(speed), name_id, len(inside)))
        shape.append((node_at[start], inside))
        ends[segment["id"], a["connector_id"], False, "forward"] = number * 2
        ends[segment["id"], b["connector_id"], True, "forward"] = number * 2
        ends[segment["id"], b["connector_id"], False, "backward"] = number * 2 + 1
        ends[segment["id"], a["connector_id"], True, "backward"] = number * 2 + 1

# 돌면 안 되는 곳: 들어온 변 → 나가는 변
banned = set()
for segment in segments:
    for rule in segment["prohibited_transitions"] or []:
        when = rule["when"] or {}
        if len(rule["sequence"]) != 1 or when.get("during") or when.get("vehicle") or when.get("using") or when.get("recognized"):
            continue
        if when.get("mode") and not CAR_MODES & set(when["mode"]):
            continue
        [step] = rule["sequence"]
        for heading in [when["heading"]] if when.get("heading") else ["forward", "backward"]:
            come = ends.get((segment["id"], step["connector_id"], True, heading))
            go = ends.get((step["segment_id"], step["connector_id"], False, rule["final_heading"]))
            if come is not None and go is not None:
                banned.add((come, go))

E = np.array(edges, dtype=np.int64)
count = len(node_at)


def parts(car):
    """서로 오갈 수 있는 길의 묶음 번호. 섬은 따로 묶이고, 작게 끊긴 길은 0"""
    if car:
        ahead, back = E[E[:, 3] & CAR_FORWARD > 0], E[E[:, 3] & CAR_BACK > 0]
        a, b = np.concatenate([ahead[:, 0], back[:, 1]]), np.concatenate([ahead[:, 1], back[:, 0]])
    else:
        walk = E[E[:, 3] & FOOT > 0]
        a, b = walk[:, 0], walk[:, 1]
    _, label = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(count, count)), directed=car, connection="strong")
    size = np.bincount(label)
    order = [i for i in np.argsort(-size) if size[i] >= MIN_PART][:255]
    number = np.zeros(len(size), dtype=np.uint8)
    number[order] = np.arange(1, len(order) + 1)
    print("자동차" if car else "걷기", "묶음", [int(size[i]) for i in order])
    return number[label]


points = np.array(node_at, dtype=np.int32)
deltas = []
for (x, y), inside in shape:
    for px, py in inside:
        deltas += [px - x, py - y]
        x, y = px, py

# 갈림길과 도착지에서 알아볼 수 있는 곳 (건물, 학교, 병원, 관공서)
SIGHTS = []
seen = set()
def sight(name, geometry, rank):
    point = geometry.representative_point()
    at = (to_unit(point.x), to_unit(point.y))
    key = (name, at[0] // 300, at[1] // 300)
    if key not in seen:
        seen.add(key)
        SIGHTS.append((name, at, rank))
for b in pq.read_table(f"{work}/building.parquet", columns=["names", "geometry", "subtype", "class"]).to_pylist():
    name = korean((b["names"] or {}).get("primary"))
    if name and len(name) <= 20:
        sight(name, wkb.loads(b["geometry"]), 1 if b["subtype"] in ("education", "medical", "civic", "religious") else 2)
for use in pq.read_table(f"{work}/land_use.parquet", columns=["names", "geometry", "subtype"]).to_pylist():
    name = korean((use["names"] or {}).get("primary"))
    if name and len(name) <= 20 and use["subtype"] in ("education", "medical"):
        shape_ = wkb.loads(use["geometry"])
        if shape_.area < 1e-5:  # 넓은 대학은 가운데가 길에서 멀다
            sight(name, shape_, 1)

ban = np.array(sorted(banned), dtype=np.uint32).reshape(-1, 2)
ARRAYS = {
    "nodeX": points[:, 0].astype("<i4"), "nodeY": points[:, 1].astype("<i4"),
    "from": E[:, 0].astype("<u4"), "to": E[:, 1].astype("<u4"),
    "ban": ban.ravel().astype("<u4"),
    "sightX": np.array([s[1][0] for s in SIGHTS], "<i4"), "sightY": np.array([s[1][1] for s in SIGHTS], "<i4"),
    "name": E[:, 5].astype("<u2"), "bends": E[:, 6].astype("<u2"), "shape": np.array(deltas, "<i2"),
    "kind": E[:, 2].astype("u1"), "bits": E[:, 3].astype("u1"), "speed": E[:, 4].astype("u1"),
    "carPart": parts(True), "footPart": parts(False),
    "sightRank": np.array([s[2] for s in SIGHTS], "u1"),
}
head = json.dumps({
    "unit": UNIT, "names": [n for n in names if n], "sights": [s[0] for s in SIGHTS],
    "arrays": [[key, value.dtype.str[1:], len(value)] for key, value in ARRAYS.items()],
}, ensure_ascii=False, separators=(",", ":")).encode()
head += b" " * (-(len(head) + 4) % 4)  # 배열이 4바이트 자리에서 시작하게 한다
body = struct.pack("<I", len(head)) + head + b"".join(v.tobytes() for v in ARRAYS.values())
with open(out, "wb") as f:
    f.write(gzip.compress(body, 9, mtime=0))
print(len(edges), "길", count, "연결점", len(banned), "회전 금지", len(SIGHTS), "눈에 띄는 곳", len(gzip.compress(body, 9)) // 1024, "KB")

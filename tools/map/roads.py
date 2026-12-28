"""받은 자료를 앱 안 길찾기가 읽는 길 파일로 만든다: python3 roads.py <출력 폴더> <작업 폴더> [작업 폴더 …]

먼저 download.py로 자료를 받아 둔다. 읽는 쪽은 src/domains/route/lib/{tiles,graph}.js.
출력: <단계>-<경도 칸>-<위도 칸>.bin(모든 길), main-<경도 칸>-<위도 칸>.bin(1도 칸의 큰길), index.json(있는 칸)
칸은 0.2도(0단계)로 나누고, 길이 많은 도시는 0.1도(1단계), 0.05도(2단계)로 더 나눈다.
파일 모양(gzip): 머리 길이(4바이트) + 머리 JSON + 숫자 배열들. 배열의 이름과 종류는 머리에 적는다.
연결점과 변의 번호는 전국에서 하나뿐이라 여러 칸을 이어 붙일 수 있다. 변은 시작하는 연결점이 있는 칸에 담는다.
좌표는 UNIT도 단위의 정수로 적는다(약 0.5m).
"""
import gzip
import hashlib
import json
import os
import re
import struct
import sys
from multiprocessing import Pool

import numpy as np
import pyarrow.parquet as pq
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from shapely import wkb

UNIT = 5e-6
CELL = 40_000  # 0단계 칸의 크기 (0.2도). 한 단계 내려가면 반으로 준다
MOST = 14_000  # 한 칸에 길이 이보다 많으면 더 나눈다 (파일로 300KB쯤)
WIDE = 200_000  # 큰길 칸의 크기 (1도)
# 자료에 함께 들어 있는 다른 나라의 길. 휴전선은 [경도, 위도]를 이은 선으로 어림한다
BORDER = [(125.0, 37.85), (126.6, 37.85), (126.7, 37.96), (127.1, 38.28), (128.0, 38.32), (128.37, 38.61)]
CAR_FORWARD, CAR_BACK, FOOT, ROUNDABOUT, LINK = 1, 2, 4, 8, 16
MIN_PART = 40  # 이보다 작게 끊긴 길은 담지 않는다
MAIN_KIND = 5  # 이 등급까지를 큰길 파일에도 담는다

# 종류: [번호, 자동차의 보통 빠르기(km/h, 신호와 굽은 길까지 생각한 값), 걸을 수 있는지]
KINDS = {
    "motorway": (1, 92, False), "trunk": (2, 65, True), "primary": (3, 48, True), "secondary": (4, 48, True),
    "tertiary": (5, 40, True), "unclassified": (6, 28, True), "residential": (7, 20, True), "living_street": (8, 12, True),
    "service": (9, 12, True), "track": (10, 9, True), "unknown": (7, 15, True), "pedestrian": (11, 0, True),
    "footway": (12, 0, True), "path": (13, 0, True), "steps": (14, 0, True), "cycleway": (12, 0, True), "bridleway": (13, 0, True),
}
CAR_MODES, FOOT_MODES = {"motor_vehicle", "car", "vehicle"}, {"foot"}
COLUMNS = ["id", "subtype", "class", "geometry", "names", "connectors", "road_flags", "access_restrictions", "speed_limits", "prohibited_transitions"]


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


to_unit = lambda value: round(value / UNIT)
short = lambda text: int.from_bytes(hashlib.blake2b(text.encode(), digest_size=8).digest(), "little")


def read_batch(batch):
    """길 묶음 하나를 변으로 자른다. (변 숫자들, 변 이름들, 굽은 점들, 회전 금지)"""
    edges, names, bends, bans = [], [], [], []
    for segment in batch.to_pylist():
        if segment["subtype"] != "road" or segment["class"] not in KINDS:
            continue
        kind, usual, walk = KINDS[segment["class"]]
        me = short(segment["id"])
        for rule in segment["prohibited_transitions"] or []:
            when = rule["when"] or {}
            if len(rule["sequence"]) != 1 or when.get("during") or when.get("vehicle") or when.get("using") or when.get("recognized"):
                continue
            if when.get("mode") and not CAR_MODES & set(when["mode"]):
                continue
            [step] = rule["sequence"]
            for heading in [when["heading"]] if when.get("heading") else ["forward", "backward"]:
                bans.append((me, short(step["connector_id"]), heading == "forward", short(step["segment_id"]), rule["final_heading"] == "forward"))
        if any("is_abandoned" in flag["values"] for flag in segment["road_flags"] or []):
            continue
        line = wkb.loads(segment["geometry"])
        flags = [f for f in segment["road_flags"] or [] if "is_link" in f["values"]]
        rules = segment["access_restrictions"] or []
        name = korean((segment["names"] or {}).get("primary"))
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
            here = [r for r in rules if covers(r, a["at"], b["at"])]
            limit = next((s["max_speed"]["value"] for s in segment["speed_limits"] or [] if s["max_speed"] and not s["when"] and covers(s, a["at"], b["at"])), None)
            # 신호가 없는 고속도로는 제한 속도에 가깝게, 다른 길은 신호와 굽은 길 때문에 더 느리게 간다
            speed = min(round(limit * (.92 if kind == 1 else .75)), usual * 1.4) if limit and usual else usual
            bits = 0
            if usual:
                bits |= CAR_FORWARD * allowed(here, CAR_MODES, "forward", True) | CAR_BACK * allowed(here, CAR_MODES, "backward", True)
            bits |= FOOT * allowed(here, FOOT_MODES, "forward", walk)
            bits |= ROUNDABOUT * round_trip | LINK * any(covers(f, a["at"], b["at"]) for f in flags)
            if not bits & 7:
                continue
            start, end = point_at(a["at"]), point_at(b["at"])
            inside = [c for c, at in zip(coords, along) if a["at"] + 1e-9 < at < b["at"] - 1e-9]
            # 좌표를 정수로 줄이면 같은 점이 겹친다. 겹친 점은 길의 방향을 알 수 없게 하므로 뺀다
            inside = [p for i, p in enumerate(inside) if p != (inside[i - 1] if i else start) and p != end]
            edges.append((me, short(a["connector_id"]), short(b["connector_id"]), *start, *end, kind, bits, int(speed), len(inside)))
            names.append(name)
            bends += inside
    return (np.array([e[:3] for e in edges], np.uint64).reshape(-1, 3), np.array([e[3:] for e in edges], np.int32).reshape(-1, 8), names,
            np.array(bends, np.int32).reshape(-1, 2), np.array(bans, np.uint64).reshape(-1, 5))


def batches(works):
    """모든 지역의 길을 묶음으로. 두 지역에 걸친 길은 한 번만"""
    seen = set()
    for work in works:
        for batch in pq.ParquetFile(f"{work}/segment.parquet").iter_batches(20_000, columns=COLUMNS):
            fresh = [i for i, id_ in enumerate(batch.column("id").to_pylist()) if id_ not in seen and not seen.add(id_)]
            yield batch.take(np.array(fresh)) if len(fresh) < batch.num_rows else batch


def read_sights(works):
    """갈림길과 도착지에서 알아볼 수 있는 곳 (건물, 학교, 병원, 관공서) [이름, x, y, 등급]"""
    seen, sights = set(), []

    def add(name, geometry, rank):
        point = geometry.representative_point()
        x, y = to_unit(point.x), to_unit(point.y)
        key = (name, x // 300, y // 300)
        if key not in seen:
            seen.add(key)
            sights.append((name, x, y, rank))

    for work in works:
        for batch in pq.ParquetFile(f"{work}/building.parquet").iter_batches(50_000, columns=["names", "geometry", "subtype"]):
            for b in batch.filter(batch.column("names").is_valid()).to_pylist():
                name = korean(b["names"].get("primary"))
                if name and len(name) <= 20:
                    add(name, wkb.loads(b["geometry"]), 1 if b["subtype"] in ("education", "medical", "civic", "religious") else 2)
        for batch in pq.ParquetFile(f"{work}/land_use.parquet").iter_batches(50_000, columns=["names", "geometry", "subtype"]):
            for use in batch.filter(batch.column("names").is_valid()).to_pylist():
                name = korean(use["names"].get("primary"))
                if name and len(name) <= 20 and use["subtype"] in ("education", "medical"):
                    shape = wkb.loads(use["geometry"])
                    if shape.area < 1e-5:  # 넓은 대학은 가운데가 길에서 멀다
                        add(name, shape, 1)
    return sights


def parts(E, count, car):
    """서로 오갈 수 있는 길의 묶음 번호. 섬은 따로 묶이고, 작게 끊긴 길은 0"""
    if car:
        ahead, back = E[E[:, 3] & CAR_FORWARD > 0], E[E[:, 3] & CAR_BACK > 0]
        a, b = np.concatenate([ahead[:, 0], back[:, 1]]), np.concatenate([ahead[:, 1], back[:, 0]])
    else:
        walk = E[E[:, 3] & FOOT > 0]
        a, b = walk[:, 0], walk[:, 1]
    _, label = connected_components(coo_matrix((np.ones(len(a), np.int8), (a, b)), shape=(count, count)), directed=car, connection="strong")
    size = np.bincount(label)
    order = np.argsort(-size, kind="stable")
    order = order[size[order] >= MIN_PART]
    number = np.zeros(len(size), np.int64)
    number[order] = np.arange(1, len(order) + 1)
    return number[label]


def abroad(x, y):
    """북한, 대마도와 이키섬"""
    return (x > 125) & (y > np.interp(x, *zip(*BORDER))) | (x > 129) & (x < 130) & (y < 34.8)


def smallest(values, signed=False):
    """값이 모두 들어가는 가장 작은 정수 배열"""
    values = np.asarray(values, np.int64)
    for kind in ("i1", "<i2", "<i4") if signed else ("u1", "<u2", "<u4"):
        info = np.iinfo(kind)
        if not len(values) or info.min <= values.min() and values.max() <= info.max:
            return values.astype(kind)
    raise ValueError("너무 큰 값")


def main():
    out, *works = sys.argv[1:]
    keys, rows, names, bends, bans = [], [], [], [], []
    with Pool() as pool:
        for k, r, n, b, x in pool.imap(read_batch, batches(works), chunksize=1):
            keys.append(k); rows.append(r); names += n; bends.append(b); bans.append(x)
    keys, rows, bends, bans = map(np.concatenate, (keys, rows, bends, bans))
    print(len(rows), "변을 읽음", flush=True)

    # 연결점 하나로 모으고 끊긴 길을 뺀다
    ids, first, ends = np.unique(np.concatenate([keys[:, 1], keys[:, 2]]), return_index=True, return_inverse=True)
    points = np.concatenate([rows[:, 0:2], rows[:, 2:4]])[first]
    E = np.column_stack([ends[:len(rows)], ends[len(rows):], rows[:, 4], rows[:, 5], rows[:, 6], rows[:, 7]]).astype(np.int64)
    bend_at = np.concatenate([[0], np.cumsum(E[:, 5])])
    part = np.column_stack([parts(E, len(ids), True), parts(E, len(ids), False)])
    for i, way in enumerate(("자동차", "걷기")):
        big = np.bincount(part[:, i])[1:]
        print(way, "묶음", len(big), [(int(n), *(np.median(points[part[:, i] == p + 1], 0) * UNIT).round(2).tolist()) for p, n in enumerate(big[:12])], flush=True)
        middle = np.array([np.median(points[ids_], 0) * UNIT if len(ids_) else (0, 0) for ids_ in np.split(np.argsort(part[:, i], kind="stable"), np.cumsum(np.bincount(part[:, i]))[:-1])])
        out_ = abroad(middle[:, 0], middle[:, 1])
        print("  다른 나라로 보고 뺀 묶음", int(out_[1:].sum()), flush=True)
        part[out_[part[:, i]], i] = 0
    whole = lambda i, bits: (E[:, 3] & bits > 0) & (part[E[:, 0], i] == part[E[:, 1], i]) & (part[E[:, 0], i] > 0)
    keep = whole(0, 3) | whole(1, FOOT)

    # 칸 순서로 번호를 다시 매긴다
    used = np.unique(E[keep][:, :2])
    cell = points // (CELL >> 2)
    order = used[np.lexsort((points[used, 1], points[used, 0], cell[used, 1], cell[used, 0]))]
    number = np.full(len(ids), -1)
    number[order] = np.arange(len(order))
    points, part = points[order], part[order]
    E[:, 0], E[:, 1] = number[E[:, 0]], number[E[:, 1]]
    chosen = np.flatnonzero(keep)
    chosen = chosen[np.argsort(E[chosen, 0], kind="stable")]

    # 돌면 안 되는 곳: 들어온 변 → 나가는 변. 변 번호 * 2 + (거꾸로 가면 1)
    involved = set(bans[:, 0].tolist()) | set(bans[:, 3].tolist())
    come, go = {}, {}
    for e, (me, a, b) in enumerate(keys[chosen].tolist()):
        if me in involved:
            come[me, b, 1], come[me, a, 0] = e * 2, e * 2 + 1
            go[me, a, 1], go[me, b, 0] = e * 2, e * 2 + 1
    pairs = {(come.get((s, c, h)), go.get((t, c, f))) for s, c, h, t, f in bans.tolist()}
    pairs = np.array(sorted(p for p in pairs if None not in p), np.int64).reshape(-1, 2)

    names = np.array(names, object)[chosen]
    E, starts = E[chosen], bend_at[chosen]
    os.makedirs(out, exist_ok=True)
    total = [0, 0]

    def write(file, mine, sights):
        """변 번호 mine을 파일 하나로"""
        near, local = np.unique(E[mine, :2], return_inverse=True)
        local = local.reshape(-1, 2)
        words = {None: 0}
        name = [words.setdefault(n, len(words)) for n in names[mine]]
        shape = []
        for e in mine:
            line = np.vstack([points[E[e, 0]], bends[starts[e]:starts[e] + E[e, 5]]])
            shape.append(np.diff(line, axis=0).ravel())
        low = np.searchsorted(pairs[:, 0], mine * 2)
        high = np.searchsorted(pairs[:, 0], mine * 2 + 2)
        ban = pairs[np.concatenate([np.arange(a, b) for a, b in zip(low, high)] or [[]]).astype(int)]
        # 차례로 커지는 번호와 좌표는 앞 값과의 차이로 적으면 작아진다
        step = lambda values: np.diff(values, prepend=0)
        arrays = {
            "nodeId": smallest(step(near)), "nodeX": smallest(step(points[near, 0]), True), "nodeY": smallest(step(points[near, 1]), True),
            "carPart": smallest(part[near, 0]), "footPart": smallest(part[near, 1]),
            "edgeId": smallest(step(mine)), "from": smallest(local[:, 0]), "to": smallest(local[:, 1]), "ban": smallest(ban.ravel()),
            "name": smallest(name), "bends": smallest(E[mine, 5]), "shape": smallest(np.concatenate(shape), True),
            "kind": smallest(E[mine, 2]), "bits": smallest(E[mine, 3]), "speed": smallest(E[mine, 4]),
            "sightX": smallest([s[1] for s in sights], True), "sightY": smallest([s[2] for s in sights], True), "sightRank": smallest([s[3] for s in sights]),
        }
        arrays = dict(sorted(arrays.items(), key=lambda a: -a[1].itemsize))  # 큰 숫자부터 두어 제자리에서 읽게 한다
        head = json.dumps({"unit": UNIT, "names": [n for n in words if n], "sights": [s[0] for s in sights],
                           "arrays": [[k, v.dtype.str[1:], len(v)] for k, v in arrays.items()]}, ensure_ascii=False, separators=(",", ":")).encode()
        head += b" " * (-(len(head) + 4) % 4)
        packed = gzip.compress(struct.pack("<I", len(head)) + head + b"".join(v.tobytes() for v in arrays.values()), 9, mtime=0)
        with open(f"{out}/{file}.bin", "wb") as f:
            f.write(packed)
        total[0] += 1; total[1] += len(packed)
        return len(packed)

    sights = read_sights(works)
    spots = np.array([s[1:3] for s in sights])
    index = {"tiles": [], "main": []}

    def groups(at, size):
        """같은 칸에 있는 것끼리 [칸, 순번들]"""
        at = at // size
        order = np.lexsort((at[:, 1], at[:, 0]))
        cuts = np.flatnonzero(np.any(np.diff(at[order], axis=0), axis=1)) + 1
        return [(*at[group[0]].tolist(), np.sort(group)) for group in np.split(order, cuts)]

    def tiles(mine, level):
        for x, y, group in groups(points[E[mine, 0]], CELL >> level):
            if len(group) > MOST and level < 2:
                yield from tiles(mine[group], level + 1)
            else:
                yield level, x, y, mine[group]

    biggest = 0
    for level, x, y, mine in tiles(np.arange(len(E)), 0):
        here = np.flatnonzero(np.all(spots // (CELL >> level) == (x, y), axis=1))
        biggest = max(biggest, write(f"{level}-{x}-{y}", mine, [sights[i] for i in here]))
        index["tiles"].append(f"{level}-{x}-{y}")
    print("모든 길", total[0], "파일", total[1] >> 20, "MB, 가장 큰 파일", biggest >> 10, "KB", flush=True)
    big = np.flatnonzero(E[:, 2] <= MAIN_KIND)
    for x, y, group in groups(points[E[big, 0]], WIDE):
        print("큰길", x, y, len(group), write(f"main-{x}-{y}", big[group], []) >> 10, "KB")
        index["main"].append(f"main-{x}-{y}")
    with open(f"{out}/index.json", "w") as f:
        json.dump(index, f, separators=(",", ":"))
    print(len(E), "길", len(points), "연결점", len(pairs), "회전 금지", total[0], "파일", total[1] >> 20, "MB")


if __name__ == "__main__":
    main()

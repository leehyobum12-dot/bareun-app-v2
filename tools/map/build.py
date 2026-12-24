"""받은 자료를 앱이 읽는 지도 파일로 만든다: python3 build.py <작업 폴더> <출력 폴더>

tippecanoe(https://github.com/felt/tippecanoe)가 있어야 한다.
층(layer)과 k 값은 src/domains/restaurant/map/style.js가 그대로 쓴다.
"""
import collections
import glob
import json
import os
import re
import sqlite3
import struct
import subprocess
import sys

import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import box, mapping
from shapely.ops import linemerge, unary_union

work, out = sys.argv[1:3]
with open(f"{work}/box.json") as f:
    BOX = box(*json.load(f))
layers = collections.defaultdict(list)


def rows(kind):
    for row in pq.read_table(f"{work}/{kind}.parquet").to_pylist():
        yield row, wkb.loads(row["geometry"]), row["subtype"], row["class"], korean_name(row)


def korean_name(row):
    """괄호 속 외국어를 뗀 한글 이름. 한글이 없으면 None"""
    name = (row.get("names") or {}).get("primary") or ""
    name = re.sub(r"\s*[(（].*?[)）]", "", name).strip()
    return name if re.search("[가-힣]", name) else None


def add(layer, geometry, minzoom, **props):
    layers[layer].append({
        "type": "Feature",
        "geometry": mapping(geometry),
        "properties": {k: v for k, v in props.items() if v is not None},
        "tippecanoe": {"minzoom": minzoom},
    })


def km2(geometry):
    return geometry.area * 111 * 111 * 0.83


def is_area(geometry):
    return geometry.geom_type.endswith("Polygon")


def zoom_for(area):
    """작은 것은 가까이서만 보인다"""
    return 8 if area > 3 else 10 if area > 0.5 else 12 if area > 0.05 else 13


LAND_GREEN = {"forest": "wood", "shrub": "wood", "grass": "grass", "sand": "sand", "wetland": "grass"}
TOP_PEAKS = ("한라산", "성산일출봉", "산방산", "금정산", "장산", "황령산", "팔공산", "비슬산", "앞산", "가지산", "신불산")
lands = []

for row, shape, subtype, kind, name in rows("land"):
    if is_area(shape):
        if subtype == "land":
            lands.append(shape)
        if subtype in LAND_GREEN:
            add("green", shape, zoom_for(km2(shape)), k=LAND_GREEN[subtype])
        if name and kind in ("beach", "island", "islet"):
            big = km2(shape) > 0.3
            add("poi", shape.representative_point(), 10 if big else 12, name=name, k="beach" if kind == "beach" else "island", r=1)
    elif name and kind in ("peak", "volcano"):
        minzoom = 9 if name == "한라산" else 11 if (row.get("elevation") or 0) > 500 else 12
        add("poi", shape, minzoom, name=name, k="peak", r=0 if name in TOP_PEAKS else 2)
    elif name and kind == "beach":
        add("poi", shape, 11, name=name, k="beach", r=1)

# 원본은 육지를 격자로 잘라 둔다. 이어 붙여 상자만큼 자르고, 잘린 땅은 바닷가 선을 따로 두어 잘린 자리에 선이 보이지 않게 한다
land = unary_union(lands)
for shape in getattr(land, "geoms", [land]):
    part = shape.intersection(BOX)
    if part.is_empty:
        continue
    cut = not BOX.contains(shape)
    add("land", part, 5, cut=1 if cut else None)
    if cut:
        coast = shape.boundary.intersection(BOX)
        if not coast.is_empty:
            add("land", coast, 5)
add("cover", BOX, 5)

for row, shape, subtype, kind, name in rows("water"):
    if subtype == "ocean" or kind in ("cape", "bay", "swimming_pool"):
        continue
    if is_area(shape):
        add("water", shape, zoom_for(km2(shape) * 3))
    elif "Line" in shape.geom_type:
        add("river", shape, 11 if subtype == "river" else 13)
    if name and kind == "waterfall":
        add("poi", shape.representative_point(), 12, name=name, k="sight", r=1)

USE_GREEN = {
    "park": "park", "protected": "park", "golf": "park", "education": "edu", "medical": "med",
    "horticulture": "grass", "managed": "grass", "cemetery": "grass", "recreation": "pitch",
    "residential": "res", "developed": "biz", "entertainment": "biz", "agriculture": "farm",
}
USE_POI = {
    "park": "park", "protected": "park", "education": "school", "medical": "hospital",
    "entertainment": "sight", "golf": "golf",
}
GOLF_DETAIL = ("bunker", "tee", "rough", "water_hazard")

for row, shape, subtype, kind, name in rows("land_use"):
    if is_area(shape) and subtype in USE_GREEN and kind not in GOLF_DETAIL and km2(shape) < 400:
        add("green", shape, zoom_for(km2(shape)), k="farm" if kind == "orchard" else USE_GREEN[subtype])
    if name and subtype in USE_POI and (subtype != "golf" or kind == "golf_course"):
        major = kind in ("national_park", "university", "theme_park", "hospital") or km2(shape) > 0.3
        add("poi", shape.representative_point(), 11 if km2(shape) > 1 else 13, name=name, k=USE_POI[subtype], r=1 if major else 3)

for row, shape, subtype, kind, name in rows("infrastructure"):
    if kind in ("runway", "taxiway", "apron"):
        add("aero", shape, 10, k=kind)
    elif subtype == "airport" and is_area(shape):
        add("green", shape, 9, k="aero")
    if kind in ("pier", "breakwater", "bridge") and is_area(shape):
        add("land", shape, 12)
    if not name:
        continue
    if kind == "bus_stop":
        add("poi", shape.representative_point(), 14, name=name, k="bus", r=5)
    elif kind in ("international_airport", "airport", "regional_airport"):
        add("poi", shape.representative_point(), 9, name=name, k="airport", r=0)
    elif kind in ("viewpoint", "ferry_terminal"):
        add("poi", shape.representative_point(), 13, name=name, k="sight", r=3)

# 1 고속·국도 … 5 진입로, 6 걷는 길. 값은 [등급, 보이기 시작하는 확대 단계]
ROAD = {
    "motorway": (1, 7), "trunk": (1, 7), "primary": (1, 7), "secondary": (2, 8), "tertiary": (3, 10),
    "unclassified": (4, 12), "residential": (4, 12), "living_street": (4, 12), "service": (5, 13),
    "pedestrian": (6, 14), "track": (6, 14), "path": (6, 14), "footway": (6, 14), "cycleway": (6, 14), "steps": (6, 14),
}
roads = collections.defaultdict(list)
for row, shape, subtype, kind, name in rows("segment"):
    if subtype == "water":
        add("ferry", shape, 8)
    elif subtype == "road" and kind in ROAD:
        ref = next((r["ref"] for r in row["routes"] or [] if r.get("ref") and (r.get("network") or "").startswith("KR")), None)
        roads[(*ROAD[kind], name if ROAD[kind][0] < 6 else None, ref)].append(shape)

# 같은 길의 조각을 이어야 길 이름이 길을 따라 한 번씩만 나온다
for (rank, minzoom, name, ref), parts in roads.items():
    line = linemerge(parts) if len(parts) > 1 else parts[0]
    for part in getattr(line, "geoms", [line]):
        add("road", part, minzoom, k=rank, name=name, ref=ref)

BUILDING_POI = {"education": "school", "medical": "hospital", "civic": "civic"}
for row, shape, subtype, kind, name in rows("building"):
    add("bld", shape, 13 if km2(shape) > 0.002 else 14)
    if name:
        poi = BUILDING_POI.get(subtype, "bld")
        add("poi", shape.representative_point(), 14, name=name, k=poi, r=4 if poi == "bld" else 3)

METRO = ("KR-11", "KR-26", "KR-27", "KR-28", "KR-29", "KR-30", "KR-31")  # 구·군을 한 단계 작게 적는 특별시와 광역시
divisions = [x for x in rows("division") if x[4] and x[2] != "region"]
names = {name for *_, name in divisions}
seen = set()
for row, shape, subtype, kind, name in divisions:
    if re.search(r"\d동$", name) and re.sub(r"\d+동$", "동", name) in names:
        continue  # 장림1동: 장림동이 있으면 겹쳐 보인다
    if subtype == "county" and row["region"] in METRO:
        k, minzoom = "emd", 9
    elif subtype == "county" or kind == "city":
        k, minzoom = "si", 7
    elif re.search("[읍면]$", name):
        k, minzoom = "emd", 9
    elif name.endswith("동"):
        k, minzoom = "dong", 11
    else:
        k, minzoom = "ri", 12 if name.endswith("리") else 13
    if (name, k) not in seen:
        seen.add((name, k))
        add("place", shape, minzoom, name=name, k=k)

args = []
for layer, features in layers.items():
    path = f"{work}/{layer}.geojsonl"
    with open(path, "w") as f:
        f.writelines(json.dumps(x, ensure_ascii=False) + "\n" for x in features)
    args += ["-L", f"{layer}:{path}"]
    print(layer, len(features))
tiles = f"{work}/map.mbtiles"
subprocess.run(["tippecanoe", "-q", "-f", "-o", tiles, "-Z7", "-z14", "-r1", "--no-tile-size-limit", "--no-feature-limit",
                "--clip-bounding-box=" + ",".join(map(str, BOX.bounds)),
                "--simplification=4", "--no-simplification-of-shared-nodes", *args], check=True)

# 요청 수를 줄이려고 타일을 묶는다: 7~8단계는 base 하나, 9~11단계는 9단계 타일 하나의 범위마다 하나(9-x-y),
# 12단계부터는 12단계 타일 하나의 범위마다 하나(x-y).
# 파일 모양: 목록 길이(4바이트) + 목록 {"z/x/y": [시작, 길이]} + gzip으로 압축된 타일들
bundles = collections.defaultdict(list)


def bundle_name(z, x, y):
    if z < 9:
        return "base"
    return f"9-{x >> z - 9}-{y >> z - 9}" if z < 12 else f"{x >> z - 12}-{y >> z - 12}"


query = "select zoom_level, tile_column, tile_row, tile_data from tiles order by 1, 2, 3"
for z, x, row, data in sqlite3.connect(tiles).execute(query):
    y = (1 << z) - 1 - row
    bundles[bundle_name(z, x, y)].append((f"{z}/{x}/{y}", data))

os.makedirs(out, exist_ok=True)
for old in glob.glob(f"{out}/*.bin") + glob.glob(f"{out}/index.json"):
    os.remove(old)
for name, items in bundles.items():
    index, start = {}, 0
    for key, data in items:
        index[key] = [start, len(data)]
        start += len(data)
    head = json.dumps(index, separators=(",", ":")).encode()
    with open(f"{out}/{name}.bin", "wb") as f:
        f.write(struct.pack("<I", len(head)) + head + b"".join(data for _, data in items))
with open(f"{out}/index.json", "w") as f:
    json.dump(sorted(bundles), f)
print(len(bundles), "files", sum(os.path.getsize(p) for p in glob.glob(f"{out}/*")) // 1024, "KB")

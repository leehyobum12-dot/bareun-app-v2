"""길찾기의 출발지를 이름으로 찾는 장소 파일을 만든다: python3 places.py <판 번호> <작업 폴더> <출력 폴더>

역, 공항, 터미널, 동네, 학교, 병원, 관공서, 관광지, 숙소, 아파트와 이름 있는 건물을 Overture Maps에서 받는다.
앱이 파일을 통째로 받아 기기 안에서 찾으므로 손님이 적은 글자는 밖으로 나가지 않는다. 읽는 쪽은 src/domains/route/lib/places.js.
출력: main.bin(등급 0~2, 먼저 받는다), more.bin(등급 3~4). 파일 모양은 roads.py와 같다.
"""
import collections
import gzip
import json
import os
import re
import struct
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import shapely
from shapely import STRtree

UNIT = 1e-5  # 좌표 한 칸(도, 약 1m)
WEST, SOUTH, EAST, NORTH = 124.4, 32.9, 131.95, 38.7
SAME = 400  # 이름이 같고 이 안에 있으면 한 곳으로 본다 (UNIT, 약 400m)
SAME_STATION = 1000  # 환승역은 노선마다 따로 들어 있고 서로 떨어져 있다
MAIN = 2  # 이 등급까지 main.bin에 담는다
SURE = 0.7  # 장소 자료(places)는 있는지 확실한 정도가 이보다 높은 것만 쓴다

STATION, AREA, KNOWN, PLACE, BUILDING = range(5)  # 등급. 작을수록 먼저 보인다

INFRASTRUCTURE = {
    "railway_station": STATION, "subway_station": STATION, "bus_station": STATION, "ferry_terminal": KNOWN,
    "airport": STATION, "international_airport": STATION, "regional_airport": STATION, "viewpoint": PLACE,
}
LAND_USE = {
    "university": KNOWN, "college": KNOWN, "hospital": KNOWN, "theme_park": KNOWN, "zoo": KNOWN, "national_park": KNOWN, "stadium": KNOWN,
    "school": PLACE, "park": PLACE, "golf_course": PLACE, "camp_site": PLACE, "clinic": PLACE, "resort": PLACE, "commercial": PLACE, "retail": PLACE, "industrial": PLACE,
    "residential": PLACE, "religious": PLACE,
}
BUILDINGS = {
    "train_station": STATION, "university": BUILDING, "hospital": KNOWN, "stadium": KNOWN, "hotel": PLACE, "school": BUILDING, "public": PLACE, "library": PLACE,
    "post_office": PLACE, "government": PLACE, "townhall": PLACE, "museum": KNOWN, "apartments": PLACE, "residential": PLACE, "retail": PLACE, "office": PLACE, "commercial": PLACE,
}
LAND = dict.fromkeys(("peak", "volcano", "beach", "island", "islet"), PLACE)
# 손님이 적은 이름이 섞여 있어(엉뚱한 곳의 '에버랜드') 위 자료보다 뒤에 둔다
PLACES = {
    "airport": BUILDING, "train_station": BUILDING,
    **dict.fromkeys(("department_store", "shopping_mall", "museum", "stadium_arena", "amusement_park", "zoo", "aquarium", "college_university", "beach", "national_park", "hotel", "resort", "condominium", "hospital", "government_office", "police_station", "courthouse", "library", "historic_site", "monument", "theatre_venue",
                     "movie_theater", "cultural_center", "superstore", "warehouse_club_store", "market", "farmers_market", "elementary_school", "middle_school", "high_school", "park",
                     "embassy", "waterfall", "castle", "garden", "hot_springs", "buddhist_place_of_worship", "mountain", "island", "golf_course", "campground", "public_plaza"), PLACE),
}


def wanted(kind):
    """받을 것만 고르는 조건과 칸"""
    box = lambda side: ds.field("bbox", side)
    inside = (box("xmin") < EAST) & (box("xmax") > WEST) & (box("ymin") < NORTH) & (box("ymax") > SOUTH) & ds.field("names").is_valid()
    if kind == "place":
        return inside & ds.field("basic_category").isin(list(PLACES)) & (ds.field("confidence") >= SURE), ["names", "geometry", "basic_category", "confidence", "operating_status"]
    if kind == "division":
        return inside & (ds.field("country") == "KR") & (ds.field("subtype") != "country"), ["names", "geometry", "subtype", "class"]
    if kind == "division_area":
        return inside & (ds.field("country") == "KR") & ds.field("subtype").isin(["region", "county"]) & (ds.field("class") == "land"), ["names", "geometry", "subtype", "region"]
    if kind == "infrastructure":
        return inside & ds.field("class").isin(list(INFRASTRUCTURE)), ["names", "geometry", "subtype", "class"]
    if kind == "land":
        return inside & ds.field("class").isin(list(LAND)), ["names", "geometry", "subtype", "class"]
    if kind == "land_use":
        return inside & ds.field("class").isin(list(LAND_USE)), ["names", "geometry", "subtype", "class"]
    return inside & (ds.field("subtype") != "military"), ["names", "geometry", "subtype", "class"]


THEMES = {"place": "places", "division": "divisions", "division_area": "divisions", "infrastructure": "base", "land_use": "base", "land": "base", "building": "buildings"}


def download(release, work, kind):
    file = f"{work}/{kind}-named.parquet"
    if not os.path.exists(file):
        s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"), tls_ca_file_path=os.environ.get("SSL_CERT_FILE", ""))
        source = f"overturemaps-us-west-2/release/{release}/theme={THEMES[kind]}/type={kind}"
        keep, columns = wanted(kind)
        table = ds.dataset(source, filesystem=s3, format="parquet").to_table(filter=keep, columns=columns)
        pq.write_table(table, file + ".part")
        os.replace(file + ".part", file)
    return pq.read_table(file)


def tidy(name):
    """괄호 속 설명과 동 번호를 뺀 이름. 한글이 두 글자는 있어야 쓴다"""
    name = re.sub(r"\s*[(（\[].*?[)）\]]", " ", name or "")
    name = re.sub(r"\s*(제?\d+(-\d+)?|[가-하A-Za-z])\s?동$", "", name.strip())
    name = re.sub(r"\s+", " ", name).strip(" ,.;-")
    return name if len(re.findall("[가-힣]", name)) >= 2 and len(name) <= 24 else None


def english(names):
    word = next((v for k, v in names["common"] or [] if k == "en"), None)
    return word if word and len(word) <= 40 and re.fullmatch(r"[\x20-\x7e]+", word) else ""


def read(kind, table):
    """[이름, 영어 이름, 등급, 점] 들"""
    if not table.num_rows:
        return
    if kind == "place":
        table = table.filter(pc.or_kleene(pc.is_null(table["operating_status"]), pc.equal(table["operating_status"], "open")))
    points = shapely.point_on_surface(shapely.from_wkb(table["geometry"].to_numpy(zero_copy_only=False)))
    kinds = table["basic_category" if kind == "place" else "class"].to_pylist()
    subtypes = [None] * len(kinds) if kind == "place" else table["subtype"].to_pylist()
    for names, group, subtype, point in zip(table["names"].to_pylist(), kinds, subtypes, points):
        name = names["primary"] or ""
        name = tidy(name) if kind != "division" else (name if re.search("[가-힣]", name) else None)
        if not name and group in ("railway_station", "subway_station") and re.search("^[가-힣]", names["primary"] or ""):
            name = names["primary"]  # '산', '봉' 같은 한 글자 역
        if not name:
            continue
        rank = {"infrastructure": INFRASTRUCTURE, "land_use": LAND_USE, "land": LAND, "place": PLACES}.get(kind, {}).get(group, BUILDING)
        if kind == "division":
            rank = AREA if subtype in ("region", "county", "neighborhood", "macrohood") or group in ("city", "town", "village") or group is None else PLACE
        if kind == "building":
            rank = BUILDINGS.get(group, PLACE if subtype in ("medical", "civic", "entertainment", "religious") else BUILDING)
        if (group in ("railway_station", "subway_station") or (kind == "building" and group == "train_station")) and not re.search("(역|역사|정류장)$", name):
            if kind == "building":
                continue
            name += "역"
        yield name, english(names) if rank <= KNOWN else "", rank, point


def smallest(values, signed=False):
    values = np.asarray(values, np.int64)
    for size in (1, 2, 4):
        kind = np.dtype(f"<{'i' if signed else 'u'}{size}")
        if not len(values) or (values.min() >= np.iinfo(kind).min and values.max() <= np.iinfo(kind).max):
            return values.astype(kind)
    raise ValueError("숫자가 너무 크다")


def write(file, places, areas):
    """이름은 줄바꿈으로 이은 글 하나로 담는다. 가까운 곳끼리 모아 좌표의 차이를 작게 한다"""
    places = sorted(places, key=lambda p: (p[2], p[5], p[0]))
    step = lambda values: np.diff(np.array(values, np.int64), prepend=0)
    arrays = {"x": smallest(step([p[3] for p in places]), True), "y": smallest(step([p[4] for p in places]), True),
              "rank": smallest([p[2] for p in places]), "area": smallest([p[5] for p in places])}
    arrays = dict(sorted(arrays.items(), key=lambda a: -a[1].itemsize))
    head = json.dumps({"unit": UNIT, "names": "\n".join(p[0] for p in places), "english": "\n".join(p[1] for p in places), "areas": areas,
                       "arrays": [[k, v.dtype.str[1:], len(v)] for k, v in arrays.items()]}, ensure_ascii=False, separators=(",", ":")).encode()
    head += b" " * (-(len(head) + 4) % 4)
    packed = gzip.compress(struct.pack("<I", len(head)) + head + b"".join(v.tobytes() for v in arrays.values()), 9, mtime=0)
    with open(file, "wb") as f:
        f.write(packed)
    print(os.path.basename(file), len(places), "곳", len(packed) >> 10, "KB", dict(sorted(collections.Counter(p[2] for p in places).items())), flush=True)


def main():
    release, work, out = sys.argv[1:4]
    os.makedirs(work, exist_ok=True)
    os.makedirs(out, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        tables = dict(zip(THEMES, pool.map(lambda kind: download(release, work, kind), THEMES)))

    # 어느 시·군·구에 있는지. 이 안에 들지 않는 곳(바다, 다른 나라)은 뺀다
    borders = tables["division_area"].to_pylist()
    regions = {b["region"]: b["names"]["primary"] for b in borders if b["subtype"] == "region"}
    shapes = shapely.from_wkb([b["geometry"] for b in borders])
    counties = [i for i, b in enumerate(borders) if b["subtype"] == "county"]
    lone = [i for i, b in enumerate(borders) if b["subtype"] == "region" and not any(borders[c]["region"] == b["region"] for c in counties)]  # 세종은 시·군·구가 없다
    chosen = counties + lone
    areas = [" ".join(dict.fromkeys((regions.get(borders[i]["region"], ""), borders[i]["names"]["primary"]))).strip() for i in chosen]
    tree = STRtree(shapes[chosen])

    found = [place for kind in THEMES if kind != "division_area" for place in read(kind, tables[kind])]
    points = np.array([p[3] for p in found])
    inside, area = tree.query(points, predicate="within")
    where = np.full(len(found), -1)
    where[inside] = area
    at = np.round(shapely.get_coordinates(points) / UNIT).astype(int)

    kept = collections.defaultdict(list)  # 이름 → 남긴 곳
    for i in sorted(range(len(found)), key=lambda i: found[i][2]):
        name, word, rank, _ = found[i]
        if where[i] < 0:
            continue
        key = name.replace(" ", "")
        near = SAME_STATION if rank == STATION else SAME
        twin = next((k for k in kept[key] if abs(k[3] - at[i, 0]) < near and abs(k[4] - at[i, 1]) < near), None)
        if twin:
            twin[1] = twin[1] or word
        else:
            kept[key].append([name, word, rank, int(at[i, 0]), int(at[i, 1]), int(where[i])])
    places = [p for same in kept.values() for p in same]
    write(f"{out}/main.bin", [p for p in places if p[2] <= MAIN], areas)
    write(f"{out}/more.bin", [p for p in places if p[2] > MAIN], areas)


if __name__ == "__main__":
    main()

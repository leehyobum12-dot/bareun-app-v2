"""전국 화면의 시·도 바탕을 만든다: python3 korea.py <Natural Earth 파일> <나올 파일>

자료: Natural Earth 1:10m Admin 1 (퍼블릭 도메인, 출처 표시 의무 없음)
https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_1_states_provinces.geojson
"""
import json
import sys

from shapely.geometry import MultiPolygon, mapping, shape
from shapely.ops import unary_union

source, target = sys.argv[1:3]
TOLERANCE = .006      # 약 600m. 전국이 한 화면에 보일 때 쓰는 그림이라 이보다 자세할 필요가 없다
SMALLEST = .0004      # 약 4제곱킬로미터보다 작은 섬은 뺀다
MERGED = {"Gwangju": "South Jeolla"}  # 전남광주통합특별시


def rounded(value):
    return [rounded(v) for v in value] if isinstance(value, (list, tuple)) else round(value, 3)


groups = {}
for feature in json.load(open(source))["features"]:
    info = feature["properties"]
    if info["iso_a2"] == "KR":
        groups.setdefault(MERGED.get(info["name"], info["name"]), []).append(shape(feature["geometry"]))

features = []
for name, shapes in sorted(groups.items()):
    area = unary_union([s.buffer(.0005) for s in shapes]).simplify(TOLERANCE)
    parts = [p for p in getattr(area, "geoms", [area]) if p.area > SMALLEST]
    # 광주가 있던 자리의 빈틈을 지운다
    parts = [type(p)(p.exterior, [r for r in p.interiors if MultiPolygon([type(p)(r)]).area > SMALLEST]) for p in parts]
    geometry = mapping(MultiPolygon(parts))
    features.append({"type": "Feature", "properties": {"jeju": name == "Jeju"},
                     "geometry": {"type": "MultiPolygon", "coordinates": rounded(geometry["coordinates"])}})
    print(name, [round(v, 2) for v in area.representative_point().coords[0]])

json.dump({"type": "FeatureCollection", "features": features}, open(target, "w"), separators=(",", ":"))

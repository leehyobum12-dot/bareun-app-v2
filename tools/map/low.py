"""모든 지역의 7~8단계를 합쳐 멀리서 보는 지도를 만든다: python3 low.py <출력 폴더> <지역 폴더>...

7~8단계 한 칸에는 여러 지역이 함께 들어 있어 지역마다 따로 둘 수 없다. 지역을 넣거나 바꾸면 다시 만든다.
tippecanoe에 들어 있는 tile-join이 있어야 한다.
"""
import collections
import glob
import json
import os
import sqlite3
import struct
import subprocess
import sys
import tempfile

out, *areas = sys.argv[1:]
LAYERS = ("green", "poi", "land", "cover", "river", "water", "aero", "ferry", "road", "bld", "place")
META = {
    "name": "low", "format": "pbf", "minzoom": "7", "maxzoom": "8", "type": "overlay", "version": "2",
    "bounds": "124,33,132,39", "center": "127.5,36,7",
    "json": json.dumps({"vector_layers": [{"id": name, "fields": {}} for name in LAYERS]}),
}


def read(path):
    with open(path, "rb") as f:
        data = f.read()
    start = 4 + struct.unpack("<I", data[:4])[0]
    for key, (at, size) in json.loads(data[4:start]).items():
        z, x, y = map(int, key.split("/"))
        if z < 9:
            yield z, x, y, data[start + at:start + at + size]


def write_mbtiles(path, tiles):
    db = sqlite3.connect(path)
    db.execute("create table metadata (name text, value text)")
    db.execute("create table tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob)")
    db.execute("create unique index tile_index on tiles (zoom_level, tile_column, tile_row)")
    db.executemany("insert into metadata values (?, ?)", META.items())
    db.executemany("insert into tiles values (?, ?, ?, ?)", ((z, x, (1 << z) - 1 - y, data) for z, x, y, data in tiles))
    db.commit()
    db.close()


with tempfile.TemporaryDirectory() as work:
    parts = []
    for path in sorted(p for area in areas for p in glob.glob(f"{area}/base.bin") + glob.glob(f"{area}/low-*.bin")):
        parts.append(f"{work}/{len(parts)}.mbtiles")
        write_mbtiles(parts[-1], read(path))
    joined = f"{work}/joined.mbtiles"
    subprocess.run(["tile-join", "-q", "-f", "--no-tile-size-limit", "-o", joined, *parts], check=True)
    bundles = collections.defaultdict(list)
    for z, x, row, data in sqlite3.connect(joined).execute(
        "select zoom_level, tile_column, tile_row, tile_data from tiles order by 1, 2, 3"
    ):
        y = (1 << z) - 1 - row
        bundles[f"7-{x >> z - 7}-{y >> z - 7}"].append((f"{z}/{x}/{y}", data))

os.makedirs(out, exist_ok=True)
for old in glob.glob(f"{out}/*"):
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
print({name: os.path.getsize(f"{out}/{name}.bin") // 1024 for name in bundles}, "KB")

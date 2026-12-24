"""Overture Maps에서 한 지역의 지도 자료를 받는다: python3 download.py <판 번호> <지역> <작업 폴더>

판 번호는 https://docs.overturemaps.org/release-calendar/ 에서 확인한다 (예: 2026-12-16.0).
"""
import json
import os
import sys

import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq

# 서, 남, 동, 북. 바꾸면 src/domains/restaurant/map/areas.js도 함께 바꾼다
BOXES = {
    "jeju": (126.08, 33.08, 127.0, 34.02),  # 추자도까지
    "sudogwon": (124.46, 36.61, 127.96, 38.26),  # 서울, 인천(백령도까지), 경기. 9단계 칸 433~437, 197~199
    "yeongnam": (128.32, 34.85, 129.5, 36.3),  # 부산, 대구, 울산. 7단계에서 같은 칸이라 한 상자로 만든다
}
THEMES = [
    ("transportation", "segment"),
    ("base", "water"),
    ("base", "land"),
    ("base", "land_use"),
    ("base", "infrastructure"),
    ("divisions", "division"),
    ("buildings", "building"),
]

release, region, work = sys.argv[1:4]
# 9단계 칸의 끝까지 담기게 조금 넓게 받는다
WEST, SOUTH, EAST, NORTH = (side + more for side, more in zip(BOXES[region], (-0.03, -0.03, 0.03, 0.03)))
os.makedirs(work, exist_ok=True)
with open(f"{work}/box.json", "w") as f:
    json.dump(BOXES[region], f)
s3 = fs.S3FileSystem(
    anonymous=True,
    region="us-west-2",
    proxy_options=os.environ.get("HTTPS_PROXY"),
    tls_ca_file_path=os.environ.get("SSL_CERT_FILE", ""),
)
bbox = lambda side: ds.field("bbox", side)
inside = (bbox("xmin") < EAST) & (bbox("xmax") > WEST) & (bbox("ymin") < NORTH) & (bbox("ymax") > SOUTH)

for theme, kind in THEMES:
    source = f"overturemaps-us-west-2/release/{release}/theme={theme}/type={kind}"
    table = ds.dataset(source, filesystem=s3, format="parquet").to_table(filter=inside)
    pq.write_table(table, f"{work}/{kind}.parquet")
    print(kind, table.num_rows, flush=True)

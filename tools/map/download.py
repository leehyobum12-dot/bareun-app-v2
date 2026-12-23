"""Overture Maps에서 제주 지도 자료를 받는다: python3 download.py <판 번호> <작업 폴더>

판 번호는 https://docs.overturemaps.org/release-calendar/ 에서 확인한다 (예: 2026-12-16.0).
"""
import os
import sys

import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq

WEST, SOUTH, EAST, NORTH = 126.08, 33.08, 127.0, 34.02  # 추자도까지
THEMES = [
    ("transportation", "segment"),
    ("base", "water"),
    ("base", "land"),
    ("base", "land_use"),
    ("base", "infrastructure"),
    ("divisions", "division"),
    ("buildings", "building"),
]

release, work = sys.argv[1:3]
os.makedirs(work, exist_ok=True)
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

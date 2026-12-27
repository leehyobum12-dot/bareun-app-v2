# 지도 자료 갱신

홈 지도의 길, 건물, 이름은 `public/assets/map/`에 있는 파일에서 나옵니다. 자료는 [Overture Maps](https://overturemaps.org)(대부분 OpenStreetMap, ODbL)이고 매달 새 판이 나옵니다.

```bash
pip install pyarrow shapely numpy scipy
# tippecanoe 2.79 이상 설치: https://github.com/felt/tippecanoe#installation
python3 tools/map/download.py 2026-12-16.0 jeju /tmp/map
python3 tools/map/build.py /tmp/map public/assets/map/jeju-20261227
python3 tools/map/low.py public/assets/map/low-20261226 public/assets/map/{jeju,sudogwon,seonam,yeongnam,gangwon,cheorwon}-*
```

1. 폴더 이름은 `지역-판 날짜`입니다. `low`만 만든 날짜를 씁니다. 이 폴더의 파일은 브라우저가 1년 동안 다시 받지 않으므로, 같은 이름으로 덮어쓰면 옛 지도가 계속 보입니다.
2. `src/domains/restaurant/map/areas.js`의 폴더 이름(지역과 `LOW`)을 새 폴더로 바꾸고 옛 폴더를 지웁니다.
3. 지도 출처 표시(OpenStreetMap, Overture Maps Foundation)는 지우지 않습니다.

길찾기에 쓰는 길 자료는 모든 지역을 한꺼번에 이어 만듭니다. 지역마다 따로 만들면 경계에서 길이 끊깁니다. 네 코어, 메모리 16GB에서 3분쯤 걸립니다.

```bash
for r in jeju sudogwon seonam yeongnam gangwon cheorwon; do python3 tools/map/download.py 2026-12-16.0 $r /tmp/kr/$r; done
python3 tools/map/roads.py public/assets/route/korea-20261216 /tmp/kr/*
```

새로 만들면 폴더 이름의 날짜를 바꾸고 `src/domains/route/lib/areas.js`의 `ROADS`도 바꾼 뒤 옛 폴더를 지웁니다.

길찾기에서 출발지를 이름으로 찾는 장소 파일은 따로 만듭니다. 1~2분 걸리고, 새로 만들면 `areas.js`의 `PLACES`를 바꾼 뒤 옛 폴더를 지웁니다.

```bash
python3 tools/map/places.py 2026-12-16.0 /tmp/places public/assets/find/korea-20261216
```

- **tippecanoe 판**: apt로 받는 2.49는 오류 없이 건물 대부분을 빠뜨렸습니다(건물 105,467개 가운데 511개만 남음). 만든 뒤 지도를 확대해 건물이 그대로 있는지 확인합니다.
- **건물 높이**: 높이나 층수가 있는 건물에만 `h`(m)를 넣습니다. 제주는 95,163개 가운데 1,734개뿐이라, 모르는 건물은 앱이 5m로 낮게 그립니다(`style.js`의 `LOW_BUILDING`).
- **길 파일**: 일방통행, 회전 금지, 길 종류별 보통 빠르기를 담습니다. 지금 막히는 길은 알 수 없습니다. 0.2도 칸으로 나누고 길이 많은 도시는 0.05도까지 더 나눠, 앱은 출발지와 가게 주변 칸만 받습니다. 먼 길은 사이를 1도 칸의 큰길 파일(`main-`)로 잇습니다(`src/domains/route/lib/tiles.js`).

지역을 넓힐 때는 `download.py`의 `BOXES`에 범위를 넣고 위와 같이 만든 뒤, `areas.js`에 같은 범위와 시·도 이름을 넣습니다. `low.py`는 모든 지역 폴더를 적어 새 이름으로 다시 만듭니다.

- 멀리서 보는 7~8단계는 한 칸에 여러 지역이 들어 있어 `low-날짜` 폴더에 모두 합쳐 둡니다. 9단계부터는 지역 폴더에서 읽습니다.
- 범위는 9단계 칸(약 60km)에 맞춥니다. 한 칸이 두 지역에 들어가면 나중 지역이 보이지 않으므로 `node --test src/domains/restaurant/map/areas.test.js`로 확인합니다.

전국 화면의 시·도 그림(`korea-1.json`)은 [Natural Earth](https://www.naturalearthdata.com)(퍼블릭 도메인)를 줄인 것이고 `korea.py`로 만듭니다. 바꿀 때는 파일 이름의 번호를 올리고 `style.js`의 주소도 바꿉니다.

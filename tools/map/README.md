# 지도 자료 갱신

홈 지도의 길, 건물, 이름은 `public/assets/map/`에 있는 파일에서 나옵니다. 자료는 [Overture Maps](https://overturemaps.org)(대부분 OpenStreetMap, ODbL)이고 매달 새 판이 나옵니다.

```bash
pip install pyarrow shapely
# tippecanoe 설치: https://github.com/felt/tippecanoe#installation
python3 tools/map/download.py 2026-12-16.0 /tmp/map
python3 tools/map/build.py /tmp/map public/assets/map/jeju-20261216
```

1. 폴더 이름의 날짜를 새 판으로 바꿉니다. 이 폴더의 파일은 브라우저가 1년 동안 다시 받지 않으므로, 같은 이름으로 덮어쓰면 옛 지도가 계속 보입니다.
2. `src/domains/restaurant/map/tiles.js`의 `MAP_DATA`를 새 폴더로 바꾸고 옛 폴더를 지웁니다.
3. 지도 출처 표시(OpenStreetMap, Overture Maps Foundation)는 지우지 않습니다.

지역을 넓힐 때는 `download.py`의 범위와 `style.js`의 `bounds`를 함께 바꿉니다.

전국 화면의 시·도 그림(`korea-1.json`)은 [Natural Earth](https://www.naturalearthdata.com)(퍼블릭 도메인)를 줄인 것이고 `korea.py`로 만듭니다. 바꿀 때는 파일 이름의 번호를 올리고 `style.js`의 주소도 바꿉니다.

# 지도 자료 갱신

홈 지도의 길, 건물, 이름은 `public/assets/map/`에 있는 파일에서 나옵니다. 자료는 [Overture Maps](https://overturemaps.org)(대부분 OpenStreetMap, ODbL)이고 매달 새 판이 나옵니다.

```bash
pip install pyarrow shapely
# tippecanoe 설치: https://github.com/felt/tippecanoe#installation
python3 tools/map/download.py 2026-12-16.0 jeju /tmp/map
python3 tools/map/build.py /tmp/map public/assets/map/jeju-20261216
python3 tools/map/low.py public/assets/map/low-20261225 public/assets/map/jeju-* public/assets/map/yeongnam-* public/assets/map/sudogwon-*
```

1. 폴더 이름은 `지역-판 날짜`입니다. `low`만 만든 날짜를 씁니다. 이 폴더의 파일은 브라우저가 1년 동안 다시 받지 않으므로, 같은 이름으로 덮어쓰면 옛 지도가 계속 보입니다.
2. `src/domains/restaurant/map/areas.js`의 폴더 이름(지역과 `LOW`)을 새 폴더로 바꾸고 옛 폴더를 지웁니다.
3. 지도 출처 표시(OpenStreetMap, Overture Maps Foundation)는 지우지 않습니다.

지역을 넓힐 때는 `download.py`의 `BOXES`에 범위를 넣고 위와 같이 만든 뒤, `areas.js`에 같은 범위와 시·도 이름을 넣습니다. `low.py`는 모든 지역 폴더를 적어 새 이름으로 다시 만듭니다.

- 멀리서 보는 7~8단계는 한 칸에 여러 지역이 들어 있어 `low-날짜` 폴더에 모두 합쳐 둡니다. 9단계부터는 지역 폴더에서 읽습니다.
- 범위는 9단계 칸(약 60km)에 맞춥니다. 한 칸이 두 지역에 들어가면 나중 지역이 보이지 않으므로 `node --test src/domains/restaurant/map/areas.test.js`로 확인합니다.
- 제주와 영남은 예전 방식으로 만들어 모양이 조금 다릅니다(7~11단계가 `base`에 있음). 앱은 둘 다 읽습니다.

전국 화면의 시·도 그림(`korea-1.json`)은 [Natural Earth](https://www.naturalearthdata.com)(퍼블릭 도메인)를 줄인 것이고 `korea.py`로 만듭니다. 바꿀 때는 파일 이름의 번호를 올리고 `style.js`의 주소도 바꿉니다.

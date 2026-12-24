// domains/restaurant/map/areas.js — 자세한 지도가 있는 지역. 새 지역을 넣는 방법은 tools/map/README.md
// 7~8단계 한 칸에는 여러 지역이 함께 들어 있어 모든 지역을 합친 LOW에 따로 있다(tools/map/low.py).
// 9단계부터는 한 칸이 한 지역에만 있어야 한다(areas.test.js)
// box: [서, 남, 동, 북] — tools/map/download.py의 BOXES와 같아야 한다

export const LOW = 'low-20261225';

export const AREAS = [
  { folder: 'jeju-20261216', provinces: ['제주특별자치도'], box: [126.08, 33.08, 127, 34.02] },
  { folder: 'sudogwon-20261216', provinces: ['서울특별시', '인천광역시', '경기도'], box: [124.46, 36.61, 127.96, 38.26] },
  { folder: 'yeongnam-20261216', provinces: ['부산광역시', '대구광역시', '울산광역시'], box: [128.32, 34.85, 129.5, 36.3] },
];

/** 모든 지역을 담는 범위. 지도는 이 밖의 자료를 찾지 않는다 */
export const ALL_AREAS = [Math.min, Math.min, Math.max, Math.max].map((pick, i) => pick(...AREAS.map((a) => a.box[i])));

const tileX = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
const tileY = (lat, z) => {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
};

/** 이 칸(타일, 9단계부터)이 들어 있는 지역 */
export const areaOfTile = (z, x, y) => AREAS.find(({ box: [west, south, east, north] }) =>
  x >= tileX(west, z) && x <= tileX(east, z) && y >= tileY(north, z) && y <= tileY(south, z));

export const areaOfProvince = (province) => AREAS.find((a) => a.provinces.includes(province));

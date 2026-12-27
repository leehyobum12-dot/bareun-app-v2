// domains/route/lib/areas.js — 앱 안에서 길을 찾을 수 있는 지역. 길 파일은 tools/map/roads.py로 만든다
// 이 밖의 식당은 지금처럼 카카오맵을 연다. 파일은 1년 동안 다시 받지 않으므로 고치면 이름의 날짜를 바꾼다
export const ROUTE_AREAS = [
  { file: 'jeju-20261216', box: [126.05, 33.05, 127.05, 34.05] }, // [서, 남, 동, 북]
];

/** [경도, 위도]가 들어 있는 지역. 없으면 undefined */
export const routeAreaAt = ([lng, lat]) => ROUTE_AREAS.find(({ box: [west, south, east, north] }) =>
  lng >= west && lng <= east && lat >= south && lat <= north);

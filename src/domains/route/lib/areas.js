// domains/route/lib/areas.js — 앱 안에서 길을 찾을 수 있는 곳. 길 자료는 tools/map/roads.py로 만든다
// 파일은 1년 동안 다시 받지 않으므로 고치면 폴더 이름의 날짜를 바꾼다
export const ROADS = 'korea-20261216';
export const PLACES = 'korea-20261216'; // 출발지를 찾는 장소 이름. tools/map/places.py로 만든다

const [WEST, SOUTH, EAST, NORTH] = [124.5, 33, 131.95, 38.65];

/** [경도, 위도]가 우리나라 안인지. 이 밖에서는 카카오맵을 연다 */
export const inRouteArea = ([lng, lat]) => lng >= WEST && lng <= EAST && lat >= SOUTH && lat <= NORTH;

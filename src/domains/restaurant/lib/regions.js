// domains/restaurant/lib/regions.js — 시·도와 시·군·구: 이름, 고르기, 내 위치와 가까운 지역 찾기
//
// 지역 목록은 DB의 store_regions가 준다: { province, sigungu, count, south, north, west, east }
// (식당 수와 식당이 있는 범위). 위치로 지역을 고르는 일은 모두 이 기기에서 한다.
import { distanceMeters } from '../../../core/utils/distance.js';
import { districtOf } from '../../../shared/constants/region.js';

/** 시·도의 줄인 이름과 전국 화면에서 이름표를 놓을 자리. 적힌 순서대로 보여 준다 */
export const PROVINCES = {
  서울특별시: { short: '서울', at: [37.75, 127] },
  부산광역시: { short: '부산', at: [35.08, 129.2] },
  대구광역시: { short: '대구', at: [35.87, 128.4] },
  인천광역시: { short: '인천', at: [37.38, 126] },
  대전광역시: { short: '대전', at: [36.15, 127.5] },
  울산광역시: { short: '울산', at: [35.62, 129.65] },
  세종특별자치시: { short: '세종', at: [36.65, 127.05] },
  경기도: { short: '경기', at: [37.2, 127.2] },
  강원특별자치도: { short: '강원', at: [37.75, 128.4] },
  충청북도: { short: '충북', at: [36.83, 128.05] },
  충청남도: { short: '충남', at: [36.45, 126.1] },
  전북특별자치도: { short: '전북', at: [35.65, 126.9] },
  전남광주통합특별시: { short: '전남광주', at: [34.9, 126.75] },
  경상북도: { short: '경북', at: [36.5, 129] },
  경상남도: { short: '경남', at: [35.3, 128] },
  제주특별자치도: { short: '제주', at: [33.38, 126.55] },
};
const ORDER = Object.keys(PROVINCES);

/** 한 번에 볼 수 있는 시·도의 식당 수. 넘으면 시·군·구를 고르게 한다 */
export const PROVINCE_AT_ONCE = 2000;

export const shortProvince = (province) => PROVINCES[province]?.short ?? province;

/** 짧은 지역 이름 조각: ['부산', '해운대구'], ['서귀포시'], ['세종'], sigungu가 없으면 ['부산'] */
export function regionParts({ province, sigungu }) {
  if (!sigungu || sigungu === province) return [shortProvince(province)];
  // '중구', '고성군'처럼 여러 곳에 있는 이름에만 시·도를 붙인다. 시 이름은 겹치지 않는다
  return /^[^\s]+시(\s|$)/.test(sigungu) ? [sigungu] : [shortProvince(province), sigungu];
}

/** 식당이 있는 지역 이름 조각. 다녀온 기록처럼 시·도 없이 온 식당은 시 이름만 */
export const areaParts = (store) => (store.province && store.sigungu ? regionParts(store) : [districtOf(store)]);

/** 시·도별로 묶는다: [{ province, count, sigungu: [지역, …] }] */
export function groupByProvince(regions) {
  const groups = new Map();
  for (const r of regions) {
    if (!groups.has(r.province)) groups.set(r.province, { province: r.province, count: 0, sigungu: [] });
    const group = groups.get(r.province);
    group.count += r.count;
    group.sigungu.push(r);
  }
  const rank = (g) => (ORDER.indexOf(g.province) + 1) || ORDER.length + 1;
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

// 시·군·구 이름은 아니지만 사람들이 흔히 부르는 곳
const WELL_KNOWN = [
  { names: ['명동', 'myeongdong'], province: '서울', sigungu: '중구' },
  { names: ['홍대', 'hongdae'], province: '서울', sigungu: '마포구' },
  { names: ['이태원', 'itaewon'], province: '서울', sigungu: '용산구' },
  { names: ['인사동', 'insadong'], province: '서울', sigungu: '종로구' },
  { names: ['서면', 'seomyeon'], province: '부산', sigungu: '부산진구' },
];

/** 영어는 대소문자, 띄어쓰기, 붙임표를 가리지 않는다 */
const plain = (text) => text.toLowerCase().replace(/[-'’.]/g, '');

/**
 * 지역 이름으로 찾는다. '부산 해운대', '해운대구', '수원'을 모두 받는다.
 * label(region)은 화면 언어로 적은 이름이라, 그 말로도 찾는다
 */
export function findRegions(regions, text, label = () => '') {
  const words = plain(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return regions.filter((r) => {
    const short = shortProvince(r.province);
    const known = WELL_KNOWN.filter((k) => k.province === short && k.sigungu === r.sigungu).flatMap((k) => k.names);
    const name = plain(`${r.province} ${short} ${r.sigungu} ${label(r)} ${known.join(' ')}`);
    return words.every((w) => name.includes(w));
  });
}

/* ── 위치로 지역 고르기 ── */

const hasBox = (r) => r.south !== null && r.west !== null;
/** 지역의 식당이 있는 범위에서 떨어진 거리(m). 범위 안이면 0 */
function metersFromBox(r, [lat, lng]) {
  return distanceMeters([lat, lng], [Math.min(Math.max(lat, r.south), r.north), Math.min(Math.max(lng, r.west), r.east)]);
}
const metersFromMiddle = (r, spot) => distanceMeters(spot, [(r.south + r.north) / 2, (r.west + r.east) / 2]);

/** 이 자리의 시·군·구. 범위가 겹치면 가운데가 가까운 곳. within(m) 안에 없으면 null */
export function regionAt(regions, spot, within = 0) {
  let best = null;
  for (const r of regions) {
    if (!hasBox(r)) continue;
    const away = metersFromBox(r, spot);
    if (away > within) continue;
    const middle = metersFromMiddle(r, spot);
    if (!best || away < best.away || (away === best.away && middle < best.middle)) best = { r, away, middle };
  }
  return best?.r ?? null;
}

/** 두 범위 사이의 거리(m) */
function metersBetween(a, b) {
  const lat = Math.max(0, a.south - b.north, b.south - a.north);
  const lng = Math.max(0, a.west - b.east, b.west - a.east);
  const middle = (Math.max(a.south, b.south) + Math.min(a.north, b.north)) / 2;
  return distanceMeters([middle - lat / 2, 0], [middle + lat / 2, lng]);
}

/**
 * 이 자리에서 반경 안의 식당을 빠짐없이 찾으려면 받아야 하는 시·군·구.
 *
 * 원에 닿는 지역만 고르면 요청한 지역의 짝으로 위치가 시·군·구보다 좁게 드러난다.
 * 그래서 지금 있는 시·군·구 하나만 정하고, 그 지역과 가까운 이웃은 늘 모두 받는다.
 */
export function regionsAround(regions, spot, radius) {
  const home = regionAt(regions, spot, radius);
  if (!home) return [];
  // 식당이 있는 범위 밖에 서 있으면 그만큼 이웃까지 더 멀 수 있다
  const reach = metersFromBox(home, spot) > 0 ? radius * 2 : radius;
  return regions.filter((r) => hasBox(r) && metersBetween(home, r) <= reach).map(keyOnly);
}

const keyOnly = ({ province, sigungu }) => ({ province, sigungu });
const sameRegion = (a, b) => a.province === b.province && (!a.sigungu || a.sigungu === b.sigungu);
/** 이미 받은 지역(list)에 region이 들어 있는지. list의 sigungu가 없으면 시·도 전체 */
export const covers = (list, region) => list.some((r) => sameRegion(r, region));

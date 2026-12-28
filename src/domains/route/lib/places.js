// domains/route/lib/places.js — 출발할 곳을 이름으로 찾는다. 자료는 tools/map/places.py가 만든다
import { metersBetween } from './graph.js';

export const PLACE_FILES = ['main', 'more']; // main: 역, 동네, 큰 시설. more: 학교, 아파트, 그 밖의 건물
const MOST = 8;
const SUFFIX = /(역|동|구|시|군|읍|면|리)$/; // '강남'이라고 적으면 강남역과 강남구부터 보인다

/** 띄어쓰기와 흔히 줄여 부르는 말을 맞춘다: 제주국제공항 → 제주공항, 서울특별시청 → 서울시청 */
export const plain = (text) => text.toLowerCase().replace(/[\s,.·()'-]/g, '').replace(/국제(?=공항)/, '').replace(/(특별자치|특별|광역)(?=[시도])/, '');

/** 받은 파일(unpack한 것)을 찾기 좋은 모양으로 편다 */
export function readPlaces(data) {
  const names = data.names.split('\n');
  const english = data.english.split('\n');
  let x = 0;
  let y = 0;
  const areas = data.areas.map((area) => [area, plain(area)]);
  return names.map((name, i) => {
    x += data.x[i];
    y += data.y[i];
    const [area, areaKey] = areas[data.area[i]];
    return { name, english: english[i], area, rank: data.rank[i], at: [x * data.unit, y * data.unit], key: plain(name), englishKey: plain(english[i]), areaKey };
  });
}

/** 이름이 얼마나 잘 맞는지. 작을수록 잘 맞고, 맞지 않으면 null */
function match(place, whole, words) {
  const { key, englishKey, areaKey } = place;
  if (key === whole || englishKey === whole) return 0;
  if (key.startsWith(whole) && key.replace(SUFFIX, '') === whole) return 1;
  if (key.startsWith(whole) || englishKey.startsWith(whole)) return 2;
  if (key.includes(whole) || (whole.length > 2 && englishKey.includes(whole))) return 3;
  // '강남 은마아파트'처럼 지역을 앞에 붙인 말. 적어도 한 낱말은 이름에 있어야 한다
  if (words.length > 1 && words.some((w) => key.includes(w)) && words.every((w) => key.includes(w) || areaKey.includes(w))) return words.some((w) => key === w) ? 1 : 4;
  return null;
}

/** 이름이 맞는 곳들. 비슷하게 맞으면 역과 큰 시설, 가게(near)에서 가까운 곳부터 */
export function findPlaces(places, text, near) {
  const whole = plain(text);
  if (!whole) return [];
  const words = text.trim().split(/\s+/).map(plain).filter(Boolean);
  const found = [];
  for (const place of places) {
    const fit = match(place, whole, words);
    if (fit !== null) found.push({ place, fit, far: metersBetween(place.at, near) });
  }
  found.sort((a, b) => a.fit - b.fit || a.place.rank - b.place.rank || a.far - b.far);
  const seen = new Set();
  const list = [];
  for (const { place: { name, english, area, at } } of found) {
    const same = `${plain(name)} ${area}`; // 같은 이름이 한 지역에 여럿이면 앞의 것만
    if (seen.has(same)) continue;
    seen.add(same);
    list.push({ name, english, area, at });
    if (list.length === MOST) break;
  }
  return list;
}

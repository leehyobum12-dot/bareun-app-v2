// domains/restaurant/lib/map.js — 지도 마커
import L from 'leaflet';
import { DISH_SRC, dishKind } from '@/shared/utils/dish';

/* 음식 그림 + 이름표. 가게 이름은 외부 데이터라 HTML 문자열이 아니라 textContent로 넣는다 */
function dishElement(kind, label) {
  const el = document.createElement('span');
  el.className = 'dish-pin';
  const img = document.createElement('img');
  img.src = DISH_SRC[kind];
  img.alt = '';
  const text = document.createElement('b');
  text.textContent = label;
  el.append(img, text);
  return el;
}

/** 식당 하나 */
export const storeIcon = (store) => L.divIcon({
  html: dishElement(dishKind(store), store.store_name),
  className: 'dish-marker',
  iconSize: [48, 48],
});

/** 식당 묶음: 첫 식당의 그림과 식당 수 */
export const clusterIcon = (cluster) => {
  const kind = cluster.getAllChildMarkers()[0]?.options.dishKind ?? 'rice';
  return L.divIcon({
    html: dishElement(kind, `${cluster.getChildCount().toLocaleString('ko-KR')}곳`),
    className: 'marker-cluster dish-marker dish-marker--group',
    iconSize: [60, 60],
  });
};

/** 내 위치 */
export const userIcon = L.divIcon({ html: '<i></i>', className: 'me-marker', iconSize: [28, 28] });

// domains/restaurant/map/images.js — 지도에 올리는 그림: 음식 핀, 장소 아이콘, 도로 번호판
import { DISH_SRC } from '@/shared/utils/dish';
import { COLOR } from './style';

const BRAND = '#C8430C'; // tokens.css의 --brand-600 (캔버스는 CSS 변수를 읽지 못한다)
const PIN_SHADOW = 'rgba(40, 25, 10, .35)';

// 24×24 칸에 그린 흰 선 그림
const POI = {
  bus: { d: 'M8.5 5h7A2.5 2.5 0 0 1 18 7.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 14.5v-7A2.5 2.5 0 0 1 8.5 5zM6 12h12M9 17v2M15 17v2', color: COLOR.sign },
  bld: { d: 'M7 5h10v14H7zM10 9h4M10 13h4', color: COLOR.inkSoft },
  civic: { d: 'M5 19h14M6 10h12l-6-5zM8 10v9M12 10v9M16 10v9', color: COLOR.inkSoft },
  school: { d: 'M4 10l8-4 8 4-8 4zM8 12.5V16c2 2 6 2 8 0v-3.5', color: COLOR.inkSoft },
  hospital: { d: 'M12 6v12M6 12h12', color: COLOR.hospital },
  sight: { d: 'm12 5 2.1 4.4 4.9.6-3.6 3.3 1 4.7-4.4-2.4L7.6 18l1-4.7L5 10l4.9-.6z', color: COLOR.inkGreen },
  golf: { d: 'M9 19V5l8 3.5L9 12', color: COLOR.inkGreen },
  park: { d: 'M12 19v-5M12 4l5 7h-3l3.5 4h-11L10 11H7z', color: COLOR.inkGreen },
  peak: { d: 'm4 18 6-10 3.5 5.5 2-2.5 4.5 7z', color: COLOR.inkGreen },
  beach: { d: 'M4 15c2-2 4-2 5.3 0s4 2 5.4 0 3.3-2 5.3 0M4 10c2-2 4-2 5.3 0s4 2 5.4 0 3.3-2 5.3 0', color: COLOR.inkWater },
  airport: { d: 'M12 4v16M4 14l8-5 8 5M9 20l3-2 3 2', color: COLOR.sign },
};

function draw(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  paint(c);
  return c.getImageData(0, 0, width, height);
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('지도 그림을 불러오지 못했습니다.'));
  img.src = src;
});

function poiIcon({ d, color }) {
  return draw(48, 48, (c) => {
    c.beginPath();
    c.arc(24, 24, 22, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#fff';
    c.stroke();
    c.translate(24, 24);
    c.scale(1.44, 1.44);
    c.translate(-12, -12);
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke(new Path2D(d));
  });
}

/** 음식 핀. 고른 식당은 더 크고 주황 테두리와 뾰족한 끝이 있다. dish가 없으면 빈 핀 */
function pin(dish, selected) {
  const size = selected ? 116 : 84;
  const pad = 10;
  const box = size + pad * 2;
  const mid = box / 2;
  const r = size / 2;
  return draw(box, box + (selected ? 12 : 0), (c) => {
    c.shadowColor = PIN_SHADOW;
    c.shadowBlur = 9;
    c.shadowOffsetY = 3;
    c.fillStyle = selected ? BRAND : '#fff';
    c.beginPath();
    c.arc(mid, mid, r, 0, Math.PI * 2);
    if (selected) {
      c.moveTo(mid - 16, mid + r - 6);
      c.lineTo(mid, mid + r + 13);
      c.lineTo(mid + 16, mid + r - 6);
    }
    c.fill();
    if (!dish) return;
    c.shadowColor = 'transparent';
    const inner = r - (selected ? 8 : 3);
    c.beginPath();
    c.arc(mid, mid, inner, 0, Math.PI * 2);
    c.clip();
    const half = inner * 1.08; // 그림 가장자리의 여백을 잘라 낸다
    c.drawImage(dish, mid - half, mid - half, half * 2, half * 2);
  });
}

const roadSign = () => draw(40, 32, (c) => {
  c.fillStyle = COLOR.sign;
  c.beginPath();
  c.arc(10, 10, 10, Math.PI, Math.PI * 1.5);
  c.arc(30, 10, 10, Math.PI * 1.5, 0);
  c.arc(30, 22, 10, 0, Math.PI * .5);
  c.arc(10, 22, 10, Math.PI * .5, Math.PI);
  c.fill();
});

/** 지도를 만들자마자 부른다. 음식 그림을 못 받아도 식당 자리는 빈 핀으로 보인다 */
export async function addImages(map, isGone) {
  map.addImage('road-sign', roadSign(), { pixelRatio: 2, stretchX: [[12, 28]], stretchY: [[12, 20]], content: [8, 4, 32, 28] });
  for (const [kind, icon] of Object.entries(POI)) map.addImage(`poi-${kind}`, poiIcon(icon), { pixelRatio: 1.35 });

  await Promise.all(Object.entries(DISH_SRC).map(async ([kind, src]) => {
    const dish = await loadImage(src).catch(() => null);
    if (isGone()) return;
    map.addImage(`dish-${kind}`, pin(dish, false), { pixelRatio: 2 });
    map.addImage(`dish-${kind}-on`, pin(dish, true), { pixelRatio: 2 });
  }));
}

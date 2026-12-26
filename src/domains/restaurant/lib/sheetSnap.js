// domains/restaurant/lib/sheetSnap.js — 끌던 목록 판을 놓았을 때 멈출 자리

const FLICK = 0.4; // 이보다 빠르게 튕기면 거리와 상관없이 그 방향으로 (px/ms)
const SLIP = 60;   // 튕기다 자리를 이만큼 지나쳐도 그 자리에 멈춘다 (px)

/**
 * from: 끌기 시작한 자리의 이름. y: 놓은 자리(맨 위가 0). speed: 놓을 때 빠르기(아래가 +, px/ms)
 * stops: 멈출 수 있는 자리 { 이름: y }
 * 튕기면 그 방향의 다음 자리, 아니면 가장 가까운 자리의 이름을 돌려준다
 */
export function snapTo(from, y, speed, stops) {
  const all = Object.keys(stops).sort((a, b) => stops[a] - stops[b]);
  const slip = (name) => (name === from ? 0 : SLIP);
  if (speed > FLICK) return all.find((name) => stops[name] + slip(name) > y) ?? all.at(-1);
  if (speed < -FLICK) return all.reverse().find((name) => stops[name] - slip(name) < y) ?? all.at(-1);
  return all.reduce((best, name) => (Math.abs(stops[name] - y) < Math.abs(stops[best] - y) ? name : best));
}

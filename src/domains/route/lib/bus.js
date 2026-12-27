// domains/route/lib/bus.js — 받은 버스 자료를 화면에 보일 모양으로 묶는다
import { metersBetween } from './graph.js';

const SAME_STOP = 15; // 두 도시의 자료에 함께 있는 정류장은 이만큼(m) 안에 같은 이름으로 온다

/** 같은 정류장을 하나로. 먼저 온(가까운) 것을 남긴다 */
export const uniqueStops = (stops) => stops.filter((stop, i) => !stops.slice(0, i).some((kept) =>
  kept.name === stop.name && metersBetween([kept.lng, kept.lat], [stop.lng, stop.lat]) < SAME_STOP));

/** 노선마다 한 줄로: 먼저 오는 버스와 그다음 버스(next, 초) */
export function byRoute(arrivals) {
  const lines = new Map();
  for (const bus of arrivals) {
    const line = lines.get(bus.route);
    if (!line) lines.set(bus.route, { ...bus, next: null });
    else line.next ??= bus.seconds;
  }
  return [...lines.values()];
}

/** 지도에서 버스를 부드럽게 옮길 자리. 새로 나온 버스는 바로 놓는다. share는 0~1 */
export function between(before, after, share) {
  const old = new Map(before.map((bus) => [bus.id, bus]));
  return after.map((bus) => {
    const from = old.get(bus.id);
    return from ? { ...bus, lat: from.lat + (bus.lat - from.lat) * share, lng: from.lng + (bus.lng - from.lng) * share } : bus;
  });
}

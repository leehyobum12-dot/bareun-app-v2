// src/core/utils/distance.js — 거리는 이 기기에서 잰다. 앱 설정이 필요 없어 규칙 시험에서도 바로 쓴다
const rad = (deg) => (deg * Math.PI) / 180;

/** 두 좌표 [위도, 경도] 사이의 직선 거리(m) */
export function distanceMeters([lat1, lng1], [lat2, lng2]) {
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

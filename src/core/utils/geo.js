// src/core/utils/geo.js
//
// 회원의 거리는 DB(PostGIS ST_Distance)가 계산한다.
// distanceMeters는 좌표를 서버로 보내지 않는 비회원의 '내 위치'에만 쓴다.

import { AppError } from '@/core/lib/api';

const rad = (deg) => (deg * Math.PI) / 180;

/** 두 좌표 [위도, 경도] 사이의 직선 거리(m) */
export function distanceMeters([lat1, lng1], [lat2, lng2]) {
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

/**
 * 현재 위치 가져오기
 *
 * @returns {Promise<[number, number]>} [위도, 경도]
 * @throws {AppError} 위치 권한 거부 또는 지원 안 됨
 */
export function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new AppError('이 기기에서는 위치 정보를 사용할 수 없습니다.'));
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve([pos.coords.latitude, pos.coords.longitude]),
      err => reject(new AppError(err.code === 1 // PERMISSION_DENIED
        ? '위치 권한을 허용해 주세요. 설정에서 변경할 수 있습니다.'
        : '현재 위치를 찾지 못했습니다. 잠시 후 다시 시도해 주세요.')),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  });
}
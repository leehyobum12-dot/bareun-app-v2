// src/core/utils/geo.js
//
// 현재 위치는 서버로 보내지 않고 기기 안에서만 쓴다. 거리는 distance.js가 잰다.

import { AppError } from '@/core/lib/api';
import { tr } from '@/core/i18n';

export { distanceMeters } from './distance';

/** 위치 권한을 이미 허용했는지. 알 수 없는 브라우저면 다시 묻게 false */
export const alreadyAllowed = async () => {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
};

/**
 * 현재 위치 가져오기
 *
 * @param {{ precise?: boolean }} options precise: 길찾기처럼 어느 길 위에 있는지까지 알아야 할 때
 * @returns {Promise<[number, number]>} [위도, 경도]
 * @throws {AppError} 위치 권한 거부 또는 지원 안 됨
 */
export function getCurrentPosition({ precise = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new AppError(tr('이 기기에서는 위치 정보를 사용할 수 없습니다.')));
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve([pos.coords.latitude, pos.coords.longitude]),
      err => reject(new AppError(err.code === 1 // PERMISSION_DENIED
        ? tr('위치 권한을 허용해 주세요. 설정에서 변경할 수 있습니다.')
        : tr('현재 위치를 찾지 못했습니다. 잠시 후 다시 시도해 주세요.'))),
      { enableHighAccuracy: precise, timeout: 8000 }
    );
  });
}
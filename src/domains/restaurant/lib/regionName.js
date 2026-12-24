// domains/restaurant/lib/regionName.js — 화면에 적는 지역 이름
import { placeName, tr } from '@/core/i18n';
import { regionParts, shortProvince } from './regions';

/** '부산 해운대구', '서귀포시'. sigungu가 없으면 '제주 전체' */
export const regionName = (region) =>
  (region.sigungu ? placeName(...regionParts(region)) : tr('{place} 전체', { place: placeName(shortProvince(region.province)) }));

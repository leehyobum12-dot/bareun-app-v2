// domains/restaurant/lib/bizType.js — 업종 칩 ↔ DB 업종 매칭
import { BIZ_TYPE } from '@/shared/constants/tag';

export const ETC_BIZ = '기타';

/** '기타'를 뺀 업종 칩 이름 */
export const NAMED_BIZ_TYPES = BIZ_TYPE.filter((t) => t !== '전체' && t !== ETC_BIZ);

/*
 * DB 업종은 '한식 (국밥/탕/면)', '일반음식점', '패스트푸드/치킨'처럼 칩 이름과 다르다.
 * 이름이 들어 있으면 그 업종으로, 어느 칩에도 들지 않으면 '기타'로 본다.
 */
export function matchesBizType(bizType, selected) {
  if (!selected) return true;
  const value = bizType ?? '';
  if (selected === ETC_BIZ) return !NAMED_BIZ_TYPES.some((t) => value.includes(t));
  return value.includes(selected);
}

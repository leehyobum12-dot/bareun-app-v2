// domains/restaurant/lib/avoidTags.js — 질환↔영양소 매칭 (OCP)
// 새 질환은 여기에 한 줄만 추가하세요. Home.jsx는 절대 수정하지 않습니다.
// ★ 기존 버그 수정: '순환기/대사성'처럼 식당에 존재하지 않는 태그를 밀어넣던 문제를
//   실제 AVOID_TAG_OPTIONS 값으로 바로잡았습니다.
const DISEASE_TO_AVOID = {
  '고혈압': ['고나트륨'], '당뇨': ['단순당'], '고지혈증': ['고지방'],
  '비만': ['단순당', '고지방'], '만성콩팥병': ['고나트륨'],
  '위염': ['자극적'], '통풍': ['자극적'], '대장질환': ['가공육'],
};

export function buildAvoidTags(healthProfile) {
  const tags = new Set();
  (healthProfile?.diseases ?? []).forEach(d => (DISEASE_TO_AVOID[d] ?? []).forEach(t => tags.add(t)));
  return tags.size ? [...tags] : null;
}

/** 매핑이 없어 건강 필터에 반영되지 않는 질환 목록 (조용히 무시하지 않기 위함) */
export function unmappedDiseases(healthProfile) {
  return (healthProfile?.diseases ?? []).filter(d => !DISEASE_TO_AVOID[d]);
}

/*
 * 회피 태그 정보가 확인된 식당인지 판별한다.
 * 현재는 null/undefined/빈 배열을 모두 "정보 없음"으로 취급한다.
 * 향후 SQL에서 NULL=미확인, '{}'=확인 완료(해당 태그 없음)로 구분될 예정이며,
 * 그때는 빈 배열을 정보 있음으로 바꿔야 한다.
 */
export function hasAvoidTagInfo(restaurant) {
  return Array.isArray(restaurant?.avoid_tags) && restaurant.avoid_tags.length > 0;
}

/*
 * 정보가 확인된 식당을 먼저, 정보 없는 식당을 뒤로 보내는 안정 정렬.
 * 같은 그룹 안에서는 기존 순서를 유지한다.
 */
export function sortKnownAvoidTagsFirst(restaurants) {
  return [...restaurants].sort((a, b) =>
    Number(hasAvoidTagInfo(b)) - Number(hasAvoidTagInfo(a)));
}
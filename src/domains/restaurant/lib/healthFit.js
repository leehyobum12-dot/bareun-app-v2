// domains/restaurant/lib/healthFit.js — 상세 화면의 '내 건강 조건' 한 줄 판정
import { sodiumLevel } from '@/shared/utils/sodium';
import { hasAvoidTagInfo, unmappedDiseases } from './avoidTags';
import { tr } from '@/core/i18n';

/**
 * 링크로 바로 들어온 상세는 목록 필터를 거치지 않으므로, 피할 항목과 겹치는지 여기서 다시 본다.
 * 초록(good)은 내 질환 모두에 기준이 있고 겹치는 항목이 없을 때만 쓴다.
 * @returns {{ tone: 'good'|'warn'|'none', text: string }}
 */
export function healthFit(restaurant, avoidTags, diseases = []) {
  if (!avoidTags?.length) {
    return { tone: 'none', text: diseases.length ? tr('기준 준비 중') : tr('설정 안 함') };
  }
  const tags = hasAvoidTagInfo(restaurant) ? restaurant.avoid_tags : [];
  const hits = tags.filter((t) => avoidTags.includes(t));
  // 태그가 빠져 있어도 나트륨 수치가 높으면 고혈압·콩팥병에는 주의로 본다
  if (avoidTags.includes('고나트륨') && !hits.includes('고나트륨') && sodiumLevel(restaurant.est_sodium_mg)?.cls === 'na-danger') {
    hits.push('고나트륨');
  }
  if (hits.length) return { tone: 'warn', text: tr('{hits} 주의', { hits: hits.map((h) => tr(h)).join('·') }) };
  if (!tags.length) return { tone: 'none', text: tr('정보 확인 중') };
  if (unmappedDiseases({ diseases }).length) return { tone: 'none', text: tr('일부만 확인') };
  return { tone: 'good', text: tr('피할 항목 없음') };
}

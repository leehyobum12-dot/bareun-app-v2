// shared/ui/SodiumBadge.jsx — 나트륨 구간 표시
// "안전" 같은 단정적 표현 대신 구간 표현을 쓰고,
// 실측이 아닌 값에는 추정 표기를 붙인다.
// 하루 권고량(2,000mg) 대비 비율을 함께 보여줘 수치의 비중을 알 수 있게 한다.
// 비율까지 한 줄로 쓰면 카드 폭을 넘쳐, 등급·수치와 비율을 두 줄로 나눈다.
import { sodiumLevel, sodiumDailyPercent } from '@/shared/utils/sodium';
import { locale, tr } from '@/core/i18n';

export default function SodiumBadge({ sodium, isMeasurable = true, compact = false }) {
  const lv = sodiumLevel(sodium);
  if (!lv) {
    if (compact) return null; // 목록 카드에서는 아는 정보만 보여 주고, '정보 없음'은 상세에서 알린다
    return <span className="na-badge na-unknown"><span className="dot" />{tr('나트륨 정보 없음')}</span>;
  }
  const prefix = isMeasurable ? '' : tr('추정 ');
  const amount = Number(sodium).toLocaleString(locale());
  if (compact) {
    return <span className={`na-badge ${lv.cls}`}><span className="dot" />{tr('나트륨 {label} {prefix}{amount}mg', { label: tr(lv.label), prefix, amount })}</span>;
  }
  const percent = sodiumDailyPercent(sodium);
  return (
    <span className={`na-badge na-badge-two-line ${lv.cls}`} title={tr('나트륨 {prefix}{amount}mg ({label} 구간 · 하루 권고량의 약 {percent}%)', { prefix, amount, label: tr(lv.label), percent })}>
      <span className="na-badge-main"><span className="dot" />{tr('나트륨 {label}', { label: tr(lv.label) })} <b>{prefix}{amount}mg</b></span>
      <span className="na-badge-percent">{tr('하루 권고량의 약 {percent}%', { percent })}</span>
    </span>
  );
}

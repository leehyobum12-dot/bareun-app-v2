// shared/ui/SodiumBadge.jsx — 나트륨 구간 표시
// "안전" 같은 단정적 표현 대신 구간 표현을 쓰고,
// 실측이 아닌 값에는 추정 표기를 붙인다.
import { sodiumLevel } from '@/shared/utils/sodium';

export default function SodiumBadge({ sodium, isMeasurable = true }) {
  const lv = sodiumLevel(sodium);
  if (!lv) {
    return <span className="na-badge na-unknown"><span className="dot" />나트륨 정보 없음</span>;
  }
  const prefix = isMeasurable ? '' : '추정 ';
  return (
    <span className={`na-badge ${lv.cls}`} title={`나트륨 ${prefix}${Number(sodium).toLocaleString('ko-KR')}mg (${lv.label} 구간)`}>
      <span className="dot" />나트륨 {lv.label} <b>{prefix}{Number(sodium).toLocaleString('ko-KR')}mg</b>
    </span>
  );
}

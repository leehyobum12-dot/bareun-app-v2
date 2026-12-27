// domains/restaurant/components/KindTag.jsx — '개인 식당' 이름표. 체인점은 눈에 덜 띄게 글자만 적는다
import Icon from '@/shared/ui/Icon';
import { tr } from '@/core/i18n';
import { STORE_KINDS } from '../constants';

/** 개인 식당인지 체인점인지 모르면 아무것도 그리지 않는다 */
export default function KindTag({ store }) {
  const kind = STORE_KINDS.find((k) => k.value === store.store_kind);
  if (!kind) return null;
  return <span className={`kind-tag kind-${kind.value}`}>{kind.value === 'solo' && <Icon name={kind.icon} size={14} />}{tr(kind.label)}</span>;
}

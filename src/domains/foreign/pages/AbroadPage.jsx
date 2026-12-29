// 해외 한식당 (/abroad): 휴대폰은 홈의 '여행 전'에서, PC는 이 화면에서 본다
import PickFrame from '@/domains/picks/components/PickFrame'
import { tr } from '@/core/i18n'
import Abroad from '../components/Abroad'

export default function AbroadPage() {
  return <PickFrame title={tr('해외 한식당')}><Abroad /></PickFrame>
}

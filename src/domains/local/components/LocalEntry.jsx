// 홈 목록에 놓는 동네 손맛 입구. 불러오지 못하면 자리를 차지하지 않는다
import { Link } from 'react-router-dom'
import Dish from '@/shared/ui/Dish'
import Icon from '@/shared/ui/Icon'
import { useAppState } from '@/shared/hooks/useAppState'
import { useLocalList } from '../hooks/useLocal'
import './local.css'
import { tr } from '@/core/i18n'

export default function LocalEntry() {
  const { data } = useLocalList()
  const closed = useAppState().off.local !== undefined
  if (!data || (!data.length && closed)) return null
  return (
    <Link to="/local" className="lc-entry">
      <Dish kind="noodle" />
      <span>
        <strong>{tr('동네 손맛')}</strong>
        <b>{data.length ? tr('손님 추천과 백년가게 {data}곳', { data: data.length }) : tr('숨은 동네 식당을 추천해 주세요')}</b>
        <small>{tr('인증 식당과 따로 모았어요')}</small>
      </span>
      <Icon name="chevron-right" size={22} />
    </Link>
  )
}

// 고른 음식의 식당을 홈 목록에서 본다
import { useNavigate } from 'react-router-dom'
import { useFilterStore } from '@/domains/restaurant/stores/filterStore'
import { foodOf } from '../lib/menu'

export function useSeeStores() {
  const navigate = useNavigate()
  return (dish) => {
    const { reset, setPicks, setViewMode } = useFilterStore.getState()
    reset() // 예전에 고른 조건이 남아 있으면 식당이 없다고 나올 수 있다
    setPicks('food', [foodOf(dish).name])
    setViewMode('list')
    navigate('/', { state: { browse: true, fromApp: true } }) // browse: 휴대폰에서 음식을 다시 묻지 않는다
  }
}

// 뽑기와 투표 화면이 받는 식당. 고른 시·군·구를 통째로 받고, 어느 식당인지는 요청에 넣지 않고 이 기기에서 찾는다
import { NO_FILTERS, cardsQuery } from '@/domains/restaurant/lib/storeQueries'

/** regions: 받을 지역들. 아직 모르면 undefined */
export const poolQuery = (regions, avoidTags = null) => ({ ...cardsQuery({ ...NO_FILTERS, regions, avoidTags }), enabled: Boolean(regions) })

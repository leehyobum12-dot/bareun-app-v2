// 뽑기와 투표 화면이 받는 식당. 어느 식당인지, 어디를 고르는지는 요청에 넣지 않고 이 기기에서 찾는다
import { NO_FILTERS, cardsQuery } from '@/domains/restaurant/lib/storeQueries'

// 고를 수 있는 지역(drawStore의 AREAS)이 제주뿐이라 제주 전체를 받는다. 다른 지역의 식당을 넣으면 함께 바꾼다
const REGIONS = [{ province: '제주특별자치도', sigungu: null }]

export const poolQuery = (avoidTags = null) => cardsQuery({ ...NO_FILTERS, regions: REGIONS, avoidTags })

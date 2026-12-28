// 소식의 종류와 신고 이유. DB의 add_store_post, report_store_news와 같은 값
import { dayText } from '@/shared/utils/day'

export const POST_KINDS = { menu: '오늘의 메뉴', food: '재료 이야기', closed: '쉬는 날', story: '가게 이야기' }
export const REPORT_REASONS = [
  ['photo', '사람이 허락 없이 찍힌 사진이에요'],
  ['false', '사실과 달라요'],
  ['ad', '병이 낫는다거나 술을 권하는 말이 있어요'],
  ['etc', '다른 문제가 있어요'],
]
export const MAX_PHOTOS = 3
export const MAX_BODY = 500
export const postDay = (at) => dayText(new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }))

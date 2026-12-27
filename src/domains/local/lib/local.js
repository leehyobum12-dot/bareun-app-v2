// domains/local/lib/local.js: 동네 손맛에서 쓰는 이름과 계산. 관리자 화면도 함께 쓴다

import { dayWithYear as dayText } from '../../../shared/utils/day.js'
import { tr } from '../../../core/i18n/index.js'

/** 좋았던 점. 열쇠말은 supabase/sql/local_picks.sql의 send_local_pick과 같아야 한다 */
export const TAGS = {
  handmade: '직접 만들어요',
  one_menu: '한 가지 메뉴에 집중해요',
  steady: '늘 맛이 같아요',
  fresh: '재료가 신선해요',
  generous: '양이 넉넉해요',
}
export const NEED = 3 // 소개 후보가 되는 추천 수
export const MIN_LINE = 5
export const MAX_LINE = 40

export { dayText }

export const placeOf = ({ si, emd }) => [si, emd].filter(Boolean).join(' ')

/** 추천한 식당이 지금 어디까지 왔는지. step은 [보냄, 영업 확인, 3명 추천, 소개]에서 끝난 수 */
export function progressOf({ state, picks, heritage }, countsFrom) {
  if (state === 'closed') return { name: tr('소개하지 못했어요'), text: tr('추천하신 뒤에 문을 닫았거나 옮긴 것으로 나와요. 아직 영업 중이라면 알려 주세요.'), ask: true }
  if (state === 'certified') return { name: tr('인증 식당이에요'), tone: 'good', text: tr('정부나 지자체가 지정한 식당이라 인증 식당 목록에서 소개하고 있어요.') }
  if (state === 'hidden') return { name: tr('소개하지 않아요'), text: tr('확인한 뒤 소개하지 않기로 했어요. 궁금한 점은 문의해 주세요.'), ask: true }
  if (state === 'shown') return { name: tr('소개 중'), tone: 'good', step: 4, text: picks > 1 ? tr('손님 {picks}명이 함께 추천했어요. 알려 주셔서 고맙습니다.', { picks }) : tr('동네 손맛에서 소개하고 있어요. 알려 주셔서 고맙습니다.') }
  const enough = heritage || picks >= NEED
  const wait = countsFrom ? tr(' 회원님의 추천은 가입한 지 7일이 되는 {countsFrom}부터 세어요.', { countsFrom: dayText(countsFrom) }) : ''
  if (enough) return { name: tr('확인하는 중'), tone: 'wait', step: 3, text: tr('추천이 충분히 모였어요. 행정처분 기록을 조회하고 있어요.{wait}', { wait }) }
  return { name: tr('추천 모으는 중'), tone: 'wait', step: 2, text: tr('지금 {picks}명이 추천했어요. {v2}명이 더 추천하면 행정처분 기록을 조회해요.{wait}', { picks, v2: NEED - picks, wait }) }
}

/** 관리자에게 알릴 광고 의심. 추천한 회원들의 가입일이나 추천한 날이 한날에 몰렸는지 본다 */
export function suspicionsOf(picks) {
  const most = (key) => {
    const count = {}
    for (const p of picks) if (p[key]) count[p[key]] = (count[p[key]] ?? 0) + 1
    return Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? [null, 0]
  }
  const [joined, sameJoin] = most('joined')
  const [on, sameDay] = most('on')
  return [
    sameJoin >= 2 && tr('추천한 {picks}명 가운데 {sameJoin}명이 같은 날({joined}) 가입했어요.', { picks: picks.length, sameJoin, joined: dayText(joined) }),
    sameDay >= NEED && tr('{sameDay}명이 같은 날({on}) 추천했어요.', { sameDay, on: dayText(on) }),
  ].filter(Boolean)
}

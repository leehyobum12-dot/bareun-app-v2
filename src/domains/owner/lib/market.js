// 가게 물건 거래에서 함께 쓰는 이름과 셈
export const KINDS = { sell: '팔아요', want: '구해요', give: '나눔' }
export const CATEGORIES = { cold: '냉장·냉동', fire: '화구', cook: '조리기구', table: '작업대·싱크', seat: '테이블·의자', dish: '그릇·집기', etc: '그 밖' }
export const REASONS = { fraud: '사기 같아요', banned: '팔면 안 되는 물건이에요', rights: '내 물건이나 내 사진이에요', privacy: '개인정보가 보여요', other: '그 밖' }

/** 올리기 전에 하나씩 확인할 것 */
export const checksOf = ({ kind, electric, gas }) => kind === 'want'
  ? ['가게에서 쓰려고 구해요', '팔면 안 되는 물건을 구하는 글이 아니에요']
  : [
      '가게에서 쓰던 물건이고, 사업자등록이 살아 있어요',
      '빌렸거나(렌탈·리스) 할부가 남은 물건이 아니에요',
      gas && '가스 기구에 검사 합격 표시가 있고, 개조하지 않았어요',
      electric && '전기 제품에 인증 표시가 있고, 개조하지 않았어요',
      '손님이나 직원의 정보는 모두 지웠어요',
      '사진은 직접 찍었고, 팔면 안 되는 물건이 아니에요',
      kind === 'sell' && '세금계산서와 부가세는 제가 챙겨요',
    ].filter(Boolean)

export const priceText = ({ kind, price }) => kind === 'give' ? '무료' : price ? `${price.toLocaleString('ko-KR')}원` : '가격 협의'

/** 아직 못 올리는 까닭. 올릴 수 있으면 null. owner_market.sql의 save_market_post와 같은 기준이다 */
export function missing(post) {
  const { kind, category, title, price, state, faults, electric, gas, mark, photos } = post
  if (!category) return '물건 종류를 골라 주세요.'
  if (title.length < 2) return '물건 이름을 적어 주세요.'
  if (kind === 'sell' && !price) return '가격을 적어 주세요.'
  if (price && (!Number.isInteger(price) || price < 100 || price > 100_000_000)) return '가격은 100원에서 1억원까지 숫자로 적어 주세요.'
  if (state.length < 2) return kind === 'want' ? '어떤 물건이 필요한지 적어 주세요.' : '산 뒤에 어떻게 썼는지, 지금 상태를 적어 주세요.'
  if (kind === 'want') return null
  if (!faults) return '고장 난 곳을 적어 주세요. 없으면 없다고 적어 주세요.'
  if (category === 'fire' && !gas && !electric) return '화구는 가스인지 전기인지 골라 주세요.'
  if ((gas || electric) && !mark) return '제품에 붙은 인증·검사 표시의 번호를 적어 주세요.'
  if ((gas || electric) && !photos) return '인증·검사 표시가 보이는 사진을 올려 주세요.'
  return null
}

/** 고른 종류와 지역에 맞는 글 */
export const pickPosts = (posts, { kind, category, city }) =>
  posts.filter((p) => p.kind === kind && (!category || p.category === category) && (!city || p.place.split(' ')[0] === city))

export const citiesOf = (posts) => [...new Set(posts.map((p) => p.place.split(' ')[0]))].sort()

/** 이 연락에서 내가 파는 쪽인지. '구해요'에는 답하는 사장님이 판다 */
export const amSeller = (ask) => Boolean(ask.offer) === ask.sent

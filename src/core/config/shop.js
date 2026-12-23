// 회원 화면에 보여 주는 쿠팡 상품. 모든 회원에게 같은 상품을 같은 순서로 보여 준다.
//
// 지키는 원칙
// - 건강 정보나 식당 조건에 따라 상품을 고르지 않는다. 건강 정보는 식당을 거르는 데만 쓰기로 동의받았다.
// - "당뇨에 좋은"처럼 질환이나 효능을 적지 않는다. 건강보조제와 다이어트 상품은 넣지 않는다.
// - 쿠팡 배너 코드와 쿠팡 주소의 사진은 쓰지 않는다. 화면을 보기만 해도 이용자 정보가 전달된다.
//
// 상품 모양: { id: 'spoon', name: '계량스푼 세트', note: '간장과 소금을 재서 넣어요', url: 'https://link.coupang.com/a/…', image: '/shop/spoon.webp' }
// image는 직접 찍었거나 써도 되는 사진만 public/shop에 넣는다. 없으면 그림 아이콘이 나온다.
import { SPONSOR_PREVIEW } from './env'

/** 회원에게 상품을 보여 주기 시작하는 날(2027-01-15 형식). 처리방침에는 바로 나온다 */
export const SHOP_START = import.meta.env.VITE_SHOP_START ?? ''

const PRODUCTS = []

// 미리보기(?sponsor-test=1)에서만 보이는 예시
const SAMPLES = [
  { id: 's1', name: '계량스푼 세트 (예시)', note: '양념을 재서 넣을 때' },
  { id: 's2', name: '국물 염도계 (예시)', note: '국물 간을 숫자로 볼 때' },
  { id: 's3', name: '유리 반찬통 (예시)', note: '먹을 만큼 덜어 둘 때' },
]

// 사장님 화면의 '시세와 상품'에 보여 주는 가게 소모품. 모든 사장님에게 같은 상품을 보여 주고, 발주 기록으로 고르지 않는다.
// 다른 곳의 가격을 모두 알 수 없으므로 '최저가', '가장 싼'이라고 적지 않는다. 가격은 수시로 바뀌므로 적지 않는다
const OWNER_PRODUCTS = []
const OWNER_SAMPLES = [
  { id: 'o1', name: '위생장갑 (예시)', note: '주방에서 자주 쓰는 소모품' },
  { id: 'o2', name: '포장 용기 (예시)', note: '뚜껑이 함께 있는 묶음' },
  { id: 'o3', name: '키친타월 (예시)', note: '업소용 큰 묶음' },
]

export const SHOP_ENABLED = PRODUCTS.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(SHOP_START)
export const SHOP_PRODUCTS = SPONSOR_PREVIEW && !SHOP_ENABLED ? SAMPLES : PRODUCTS
export const OWNER_SHOP_PRODUCTS = SPONSOR_PREVIEW && !OWNER_PRODUCTS.length ? OWNER_SAMPLES : OWNER_PRODUCTS

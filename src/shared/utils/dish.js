// shared/utils/dish.js — 식당에 어울리는 음식 그림 고르기
// 실제 메뉴 사진이 아니라 업종·대표 메뉴 이름으로 고른 그림이다. 그림은 모두 직접 그린 SVG.
import cafe from '@/shared/assets/dishes/cafe.svg'
import chicken from '@/shared/assets/dishes/chicken.svg'
import fish from '@/shared/assets/dishes/fish.svg'
import jajang from '@/shared/assets/dishes/jajang.svg'
import meat from '@/shared/assets/dishes/meat.svg'
import noodle from '@/shared/assets/dishes/noodle.svg'
import pasta from '@/shared/assets/dishes/pasta.svg'
import porridge from '@/shared/assets/dishes/porridge.svg'
import rice from '@/shared/assets/dishes/rice.svg'
import salad from '@/shared/assets/dishes/salad.svg'
import snack from '@/shared/assets/dishes/snack.svg'
import soup from '@/shared/assets/dishes/soup.svg'
import sushi from '@/shared/assets/dishes/sushi.svg'

export const DISH_SRC = { cafe, chicken, fish, jajang, meat, noodle, pasta, porridge, rice, salad, snack, soup, sushi }

// 위에서부터 먼저 맞는 것을 쓴다 ('회덮밥'은 밥, '갈비탕'은 국)
const MENU_RULES = [
  ['salad', /샐러드|포케/],
  ['chicken', /치킨|통닭|닭강정/],
  ['jajang', /짜장|자장|짬뽕|탕수육/],
  ['pasta', /파스타|스파게티|피자|리조또/],
  ['snack', /떡볶이|김밥|순대(?!국)/],
  ['noodle', /국수|냉면|칼국수|우동|라멘|소바|막국수|밀면|라면|칼제비/],
  ['porridge', /죽(?!순)/],
  ['rice', /덮밥|비빔밥|볶음밥|보리밥|쌈밥|돌솥/],
  ['soup', /국밥|해장국|찌개|전골|뚝배기|곰탕|설렁탕|[가-힣]탕|국$|육개장|순두부|수제비|청국장|백숙/],
  ['sushi', /초밥|스시|사시미/],
  ['fish', /갈치|옥돔|고등어|생선|(?<!장)조림|물회|(?<!육)회$|횟|장어/],
  ['meat', /구이|갈비|삼겹|흑돼지|불고기|스테이크|돈까스|돈가스|고기|족발|보쌈|목살|오겹|갈매기살|등심|막창|차돌박이|주물럭|두루치기|제육|수육|육회/],
  ['cafe', /커피|라떼|케이크|빵|디저트|아메리카노/],
]
const BIZ_RULES = [
  ['cafe', /카페|디저트|제과|커피/],
  ['sushi', /일식|초밥|횟집/],
  ['jajang', /중식|중국/],
  ['pasta', /양식|피자/],
  ['snack', /분식/],
  ['chicken', /치킨|패스트푸드/],
  ['meat', /구이|고기/],
  ['soup', /국밥|탕/],
]

const match = (rules, text) => rules.find(([, re]) => re.test(text))?.[0]

/** 메뉴 하나에 맞는 그림 이름. 맞는 그림이 없으면 undefined */
export const menuKind = (menu) => match(MENU_RULES, menu)

/** 식당의 음식 그림 이름. 알 수 없으면 밥상 기본 그림(rice) */
export function dishKind(store) {
  // 대표 메뉴는 여러 개일 수 있어 첫 메뉴를 기준으로 한다
  const menu = String(store?.main_menu ?? '').split(/[,/·]/)[0].trim()
  return menuKind(menu) ?? match(BIZ_RULES, store?.biz_type ?? '') ?? 'rice'
}

// 한국소비자원 "생필품 가격 정보"(참가격)의 답을 품목별 1kg · 1L · 1개 평균 가격으로 바꾼다
import { reasonOf } from '../market-prices/logic.js'

const MIN_STORES = 5            // 이보다 적은 매장에서만 파는 상품은 평균으로 쓰지 않는다
const STORE_TYPES = ['LM', 'SM'] // 대형마트와 슈퍼. 편의점과 백화점은 가격대가 달라 뺀다
const BASE = { G: ['1kg', 1000], ML: ['1L', 1000], EA: ['1개', 1] }

/**
 * 식당에서 자주 사는 공산품. names는 사장님이 적을 만한 이름, group은 소비자원의 소분류, only는 평균에 넣을 상품 이름.
 * 국산과 수입, 등급에 따라 값이 크게 다른 품목(고춧가루, 쌀, 달걀)은 엉뚱한 비교가 되므로 넣지 않는다.
 * 파는 매장이 적어 평균을 낼 수 없는 품목(강력분, 빵가루)도 뺐다. 2026-12-18 조사 기준
 */
export const ITEMS = [
  { names: ['식용유', '콩기름', '대두유', '콩식용유'], group: '030204005', only: /콩기름|식용유/ },
  { names: ['카놀라유'], group: '030204005', only: /카놀라유/ },
  { names: ['포도씨유'], group: '030204005', only: /포도씨유/ },
  { names: ['참기름'], group: '030204004', only: /참기름/ },
  { names: ['설탕', '백설탕', '하얀설탕', '흰설탕'], group: '030204007', only: /하얀설탕/ },
  { names: ['황설탕', '갈색설탕'], group: '030204007', only: /갈색설탕/ },
  { names: ['흑설탕'], group: '030204007', only: /(백설|큐원) 흑설탕/ },
  { names: ['꽃소금'], group: '030204006', only: /꽃소금/ },
  { names: ['맛소금'], group: '030204006', only: /맛소금/ },
  { names: ['사과식초', '식초'], group: '030204001', only: /사과식초/ },
  { names: ['현미식초'], group: '030204001', only: /현미식초/ },
  { names: ['진간장', '간장'], group: '030204011', only: /진간장/ },
  { names: ['양조간장'], group: '030204011', only: /양조간장/ },
  { names: ['고추장'], group: '030204009', only: /고추장\(1kg\)/ },
  { names: ['된장'], group: '030204010', only: /된장/ },
  { names: ['쌈장'], group: '030204016', only: /쌈장/ },
  { names: ['마요네즈'], group: '030204012', only: /마요네즈/ },
  { names: ['케첩', '케찹', '토마토케첩', '토마토케찹'], group: '030204013', only: /케찹|케첩/ },
  { names: ['물엿'], group: '030204021', only: /물엿/ },
  { names: ['올리고당', '요리올리고당'], group: '030204021', only: /올리고당/ },
  { names: ['까나리액젓'], group: '030204022', only: /까나리액젓/ },
  { names: ['멸치액젓'], group: '030204024', only: /멸치액젓/ },
  { names: ['다시다', '쇠고기다시다', '소고기다시다'], group: '030204008', only: /다시다/ },
  { names: ['꿀', '벌꿀'], group: '030204002', only: /벌꿀/ },
  { names: ['밀가루', '중력분', '중력밀가루'], group: '030201007', only: /중력/ },
  { names: ['박력분', '박력밀가루'], group: '030201007', only: /박력/ },
  { names: ['부침가루'], group: '030201012', only: /부침가루/ },
  { names: ['소면', '국수소면'], group: '030201009', only: /소면/ },
  { names: ['당면'], group: '030201015', only: /당면/ },
  { names: ['스파게티', '스파게티면', '파스타면'], group: '030201028', only: /스파게티|파스타/ },
  { names: ['우유', '흰우유'], group: '030203005', only: /흰우유|매일우유 오리지널|맛있는우유|후레쉬|대니쉬우유/ },
  { names: ['콜라', '코카콜라', '펩시', '펩시콜라'], group: '030206005', only: /콜라/ },
  { names: ['부탄가스', '휴대용가스', '휴대용부탄가스'], group: '030302015', only: /부탄가스/ },
  { names: ['고무장갑'], group: '030302008', only: /고무장갑/ },
  { names: ['주방세제'], group: '030302006', only: /트리오/ },
  { names: ['락스'], group: '030302013', only: /락스/ },
]

const plainText = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim()

/** XML에서 줄마다 정해 둔 칸만 꺼낸다. 제공처의 답은 줄 안에 다른 줄이 들어 있지 않다 */
export function readRows(xml, columns) {
  const code = xml.match(/<resultCode>\s*(\w+)\s*</)?.[1]
  if (code !== '00') throw new Error(`소비자원 API 오류 ${reasonOf(xml)}`)
  const [first] = columns
  const rows = xml.split(/<\/(?:item|iros[\w.]*)>/).filter((part) => part.includes(`<${first}>`))
    .map((part) => Object.fromEntries(columns.map((name) => [name, plainText(part.match(new RegExp(`<${name}>([^<]*)<`))?.[1] ?? '')])))
  // 칸 이름이 바뀌면 엉뚱한 값을 넣지 않고 멈춘다
  if (!rows.length && !/<result\s*\/>|<result>\s*<\/result>/.test(xml)) throw new Error(`소비자원 API에 ${first} 칸이 없습니다`)
  return rows
}

/** 조사 날짜는 금요일이고 두 주에 한 번쯤 있다. 최근 금요일부터 거꾸로 (YYYYMMDD) */
export function fridays(now, count) {
  const kst = new Date(now + 9 * 3600_000)
  const back = (kst.getUTCDay() + 2) % 7
  return Array.from({ length: count }, (_, i) => new Date(kst.getTime() - (back + i * 7) * 86400_000).toISOString().slice(0, 10).replaceAll('-', ''))
}

/** 품목마다 평균에 넣을 상품 */
export function pickGoods(products) {
  return ITEMS.map((item) => ({
    ...item,
    goods: products.filter((p) => p.goodSmlclsCode === item.group && item.only.test(p.goodName)
      && BASE[p.goodTotalDivCode] && Number(p.goodTotalCnt) > 0),
  }))
}

export const isMart = (store) => STORE_TYPES.includes(store.entpTypeCode)

/** 상품마다 매장 평균을 내고, 그 상품들을 같은 비중으로 평균한다. 많이 깔린 상품 하나가 품목 가격을 정하지 않게 한다 */
export function toRetail(items, pricesByGood, marts, day) {
  const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length
  return items.flatMap(({ names, goods }) => {
    const used = goods.flatMap((good) => {
      const [per, base] = BASE[good.goodTotalDivCode]
      // 하나를 더 주는 행사는 실제 가격을 알 수 없어 뺀다
      const prices = (pricesByGood.get(good.goodId) ?? [])
        .filter((p) => marts.has(p.entpId) && p.plusoneYn !== 'Y' && Number(p.goodPrice) > 0).map((p) => Number(p.goodPrice))
      return prices.length >= MIN_STORES ? [{ per, name: good.goodName, price: mean(prices) * base / Number(good.goodTotalCnt) }] : []
    })
    const same = used.filter((g) => g.per === used[0].per)
    return same.length ? [{ item: names[0], names, day, per: same[0].per, price: Math.round(mean(same.map((g) => g.price)) / 10) * 10, goods: same.map((g) => g.name) }] : []
  })
}
